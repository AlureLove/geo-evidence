import { gunzip } from "node:zlib";
import { promisify } from "node:util";
import {
  AuditRequestError,
  RedirectLimitError,
  ResponseSizeLimitError,
  UsageError,
} from "./types.js";
import type { HttpFetchResult, RedirectHop } from "./types.js";
import { TOOL_NAME, TOOL_VERSION } from "./version.js";

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const decompress = promisify(gunzip);

export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_PROBE_TIMEOUT_MS = 5_000;
export const DEFAULT_MAX_HTML_BYTES = 5 * 1024 * 1024;
export const DEFAULT_MAX_PROBE_BYTES = 2 * 1024 * 1024;
export const DEFAULT_SITEMAP_CHILDREN = 0;
export const MAX_SITEMAP_CHILDREN = 10;
// Combined byte budget for all child sitemap fetches of one origin, as a multiple of the per-sitemap limit.
export const SITEMAP_CHILDREN_COMBINED_BYTES_FACTOR = 4;
export const DEFAULT_MAX_REDIRECTS = 10;
export const DEFAULT_PROBE_MAX_REDIRECTS = 5;

export interface FetchBoundedOptions {
  sitemap?: boolean;
  timeoutMs: number;
  maxBytes: number;
  maxRedirects: number;
  accept: string;
  userAgent?: string;
}

export function validateHttpUrl(raw: string): URL {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UsageError("URL is required.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UsageError(`Invalid URL: "${raw}". Provide an http:// or https:// URL.`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UsageError(
      `Unsupported URL protocol "${parsed.protocol}". Only http:// and https:// URLs are allowed.`
    );
  }

  if (!parsed.hostname) {
    throw new UsageError(`Invalid URL: "${raw}". Hostname is missing.`);
  }

  return parsed;
}

export function normalizeUrlForComparison(raw: string, baseUrl?: string): string | null {
  try {
    const parsed = baseUrl ? new URL(raw, baseUrl) : new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    parsed.hash = "";
    return parsed.href;
  } catch {
    return null;
  }
}

export function extractMediaType(contentType: string | null): string {
  if (!contentType) {
    return "";
  }
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "";
}

function formatErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    if (cause instanceof Error && cause.message && !err.message.includes(cause.message)) {
      return `${err.message}: ${cause.message}`;
    }
    return err.message;
  }
  return String(err);
}

export async function fetchBounded(
  inputUrl: string,
  options: FetchBoundedOptions
): Promise<HttpFetchResult> {
  const startTime = Date.now();
  const deadline = startTime + options.timeoutMs;
  const userAgent = options.userAgent ?? `${TOOL_NAME}/${TOOL_VERSION}`;
  const redirectChain: RedirectHop[] = [];

  let currentUrl = inputUrl;

  for (let hop = 0; hop <= options.maxRedirects; hop++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      throw new AuditRequestError(`Request timed out after ${options.timeoutMs}ms.`);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, remainingMs);

    try {
      let response: Response;
      try {
        response = await fetch(currentUrl, {
          method: "GET",
          redirect: "manual",
          signal: controller.signal,
          headers: {
            "user-agent": userAgent,
            accept: options.accept,
          },
        });
      } catch (err) {
        if (controller.signal.aborted) {
          throw new AuditRequestError(`Request timed out after ${options.timeoutMs}ms.`);
        }
        throw new AuditRequestError(`Request failed for ${currentUrl}: ${formatErrorMessage(err)}`);
      }

      if (REDIRECT_STATUSES.has(response.status)) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => {});

        if (location) {
          if (hop >= options.maxRedirects) {
            throw new RedirectLimitError(
              `Too many redirects (exceeded limit of ${options.maxRedirects}) starting from ${inputUrl}.`,
              {
                url: currentUrl,
                status: response.status,
                location,
                maxRedirects: options.maxRedirects,
              }
            );
          }

          let nextUrl: URL;
          try {
            nextUrl = new URL(location, currentUrl);
          } catch {
            throw new AuditRequestError(
              `Invalid redirect Location header "${location}" from ${currentUrl}.`
            );
          }

          if (nextUrl.protocol !== "http:" && nextUrl.protocol !== "https:") {
            throw new AuditRequestError(
              `Redirect target "${nextUrl.href}" uses unsupported protocol "${nextUrl.protocol}".`
            );
          }

          redirectChain.push({
            from: currentUrl,
            to: nextUrl.href,
            status: response.status,
          });
          currentUrl = nextUrl.href;
          continue;
        }
      }

      const sizeLimitContext = {
        url: currentUrl,
        status: response.status,
        contentType: response.headers.get("content-type"),
        limitBytes: options.maxBytes,
      };

      const contentLengthHeader = response.headers.get("content-length");
      if (contentLengthHeader) {
        const declaredLength = Number.parseInt(contentLengthHeader, 10);
        if (Number.isFinite(declaredLength) && declaredLength > options.maxBytes) {
          await response.body?.cancel().catch(() => {});
          throw new ResponseSizeLimitError(
            `Response body (${declaredLength} bytes) exceeds limit of ${options.maxBytes} bytes.`,
            { ...sizeLimitContext, declaredBytes: declaredLength, bytesRead: 0 }
          );
        }
      }

      const { text, bytesRead } = await readResponseTextBounded(
        response,
        sizeLimitContext,
        controller.signal,
        options.timeoutMs,
        options.sitemap
      );

      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });

      return {
        inputUrl,
        finalUrl: currentUrl,
        status: response.status,
        headers,
        contentType: headers["content-type"] ?? null,
        body: text,
        bytesRead,
        redirectChain,
        durationMs: Date.now() - startTime,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new RedirectLimitError(
    `Too many redirects (exceeded limit of ${options.maxRedirects}) starting from ${inputUrl}.`,
    { url: currentUrl, status: 0, location: null, maxRedirects: options.maxRedirects }
  );
}

async function readResponseTextBounded(
  response: Response,
  sizeLimitContext: {
    url: string;
    status: number;
    contentType: string | null;
    limitBytes: number;
  },
  signal: AbortSignal,
  timeoutMs: number,
  sitemap = false
): Promise<{ text: string; bytesRead: number }> {
  const maxBytes = sizeLimitContext.limitBytes;
  if (!response.body) {
    return { text: "", bytesRead: 0 };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytesRead = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      bytesRead += value.byteLength;
      if (bytesRead > maxBytes) {
        await reader.cancel().catch(() => {});
        // Typed so callers can tell a streaming oversize apart from a network or server failure.
        throw new ResponseSizeLimitError(
          `Response body exceeds limit of ${maxBytes} bytes.`,
          { ...sizeLimitContext, declaredBytes: null, bytesRead }
        );
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof AuditRequestError) {
      throw err;
    }
    if (signal.aborted) {
      throw new AuditRequestError(`Request timed out after ${timeoutMs}ms.`);
    }
    throw new AuditRequestError(`Failed while reading response body: ${formatErrorMessage(err)}`);
  } finally {
    reader.releaseLock();
  }

  const combined = Buffer.concat(chunks);
  // fetch already handles Content-Encoding. Decode only actual gzip files, never plain XML twice.
  if (sitemap && response.ok && combined[0] === 0x1f && combined[1] === 0x8b) {
    try {
      const xml = await decompress(combined, { maxOutputLength: maxBytes });
      return { text: xml.toString("utf8"), bytesRead: Math.max(bytesRead, xml.length) };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") {
        throw new ResponseSizeLimitError(
          `Decompressed sitemap exceeds limit of ${maxBytes} bytes.`,
          { ...sizeLimitContext, declaredBytes: null, bytesRead: maxBytes, duringDecompression: true }
        );
      }
      // Preserve the gzip signature for invalid-format classification by the sitemap analyzer.
    }
  }
  return {
    text: combined.toString("utf8"),
    bytesRead,
  };
}
