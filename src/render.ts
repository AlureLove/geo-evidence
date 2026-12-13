import type { Browser, LaunchOptions } from "playwright-core";
import { analyzeHtmlDocument, isMainResponseHtml } from "./analyzers/html.js";
import { compareChecks, type CheckChange } from "./diff.js";
import { DEFAULT_MAX_HTML_BYTES, validateHttpUrl } from "./fetcher.js";
import { AuditRequestError, UsageError } from "./types.js";

export const RENDER_SCHEMA_VERSION = "0.3.0" as const;

const DEFAULT_WAIT_MS = 1000;
const MIN_WAIT_MS = 0;
const MAX_WAIT_MS = 10_000;
const NAVIGATION_TIMEOUT_MS = 15_000;

export interface RenderOptions {
  waitMs?: number;
  browserPath?: string;
}

export interface RenderReport {
  schemaVersion: "0.3.0";
  inputUrl: string;
  initialUrl: string;
  finalUrl: string;
  waitMs: number;
  browserVersion: string;
  changes: CheckChange[];
  warnings: string[];
  auditedAt: string;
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

function validateWaitMs(waitMs: number | undefined): number {
  const resolved = waitMs ?? DEFAULT_WAIT_MS;
  if (
    typeof resolved !== "number" ||
    !Number.isInteger(resolved) ||
    resolved < MIN_WAIT_MS ||
    resolved > MAX_WAIT_MS
  ) {
    throw new UsageError(
      `Invalid waitMs "${String(resolved)}". Expected an integer between ${MIN_WAIT_MS} and ${MAX_WAIT_MS}.`
    );
  }
  return resolved;
}

function validateBrowserPath(browserPath: string | undefined): string | undefined {
  if (browserPath === undefined) {
    return undefined;
  }
  if (typeof browserPath !== "string" || browserPath.trim().length === 0) {
    throw new UsageError("Invalid browserPath. Expected a non-empty executable path.");
  }
  return browserPath.trim();
}

function buildBrowserLaunchError(
  err: unknown,
  browserPath: string | undefined
): AuditRequestError {
  const details = formatErrorMessage(err);
  if (browserPath) {
    return new AuditRequestError(
      `Failed to launch Chromium at "${browserPath}": ${details}. Verify the executable exists or pass a valid Chrome/Chromium binary with --browser-path.`
    );
  }
  return new AuditRequestError(
    `Failed to launch local Chrome: ${details}. Ensure Google Chrome is installed or specify a Chrome/Chromium executable with --browser-path.`
  );
}

function parseHttpUrlOrNull(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function renderUrl(
  url: string,
  options: RenderOptions = {}
): Promise<RenderReport> {
  const validated = validateHttpUrl(url);
  const inputUrl = validated.href;
  const waitMs = validateWaitMs(options.waitMs);
  const browserPath = validateBrowserPath(options.browserPath);

  const launchOptions: LaunchOptions = {
    headless: true,
    chromiumSandbox: true,
    ...(browserPath ? { executablePath: browserPath } : { channel: "chrome" }),
  };

  let browser: Browser | null = null;
  let primaryError: unknown = null;

  let initialUrl = "";
  let finalUrl = "";
  let initialHtml = "";
  let renderedHtml = "";
  let headers: Record<string, string> = {};
  let browserVersion = "";

  try {
    try {
      const { chromium } = await import("playwright-core");
      browser = await chromium.launch(launchOptions);
    } catch (err) {
      throw buildBrowserLaunchError(err, browserPath);
    }

    browserVersion = browser.version();
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(NAVIGATION_TIMEOUT_MS);
    page.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT_MS);

    let response: Awaited<ReturnType<typeof page.goto>>;
    try {
      response = await page.goto(inputUrl, {
        waitUntil: "domcontentloaded",
        timeout: NAVIGATION_TIMEOUT_MS,
      });
    } catch (err) {
      throw new AuditRequestError(
        `Browser navigation failed for ${inputUrl}: ${formatErrorMessage(err)}`
      );
    }

    if (!response) {
      throw new AuditRequestError(
        `Main page navigation produced no HTTP response for ${inputUrl}.`
      );
    }

    initialUrl = response.url();
    const status = response.status();
    if (status < 200 || status >= 300) {
      throw new AuditRequestError(
        `Main page request returned HTTP ${status} for ${initialUrl}.`
      );
    }

    const initialParsed = parseHttpUrlOrNull(initialUrl);
    if (!initialParsed) {
      throw new AuditRequestError(
        `Main page response URL "${initialUrl}" is not an http:// or https:// URL.`
      );
    }

    const rawHeaders = await response.allHeaders();
    headers = {};
    for (const [key, value] of Object.entries(rawHeaders)) {
      headers[key.toLowerCase()] = value;
    }

    const contentType = headers["content-type"] ?? null;
    const contentLengthHeader = headers["content-length"];
    if (contentLengthHeader) {
      const declaredLength = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredLength) && declaredLength > DEFAULT_MAX_HTML_BYTES) {
        throw new AuditRequestError(
          `Initial HTML response (${declaredLength} bytes) exceeds limit of ${DEFAULT_MAX_HTML_BYTES} bytes.`
        );
      }
    }

    // Read the main navigation raw response body immediately before waiting for client scripts so a subsequent client redirect does not evict the response buffer.
    try {
      initialHtml = await response.text();
    } catch (err) {
      throw new AuditRequestError(
        `Failed to read initial HTML response for ${initialUrl}: ${formatErrorMessage(err)}`
      );
    }

    const initialBytes = Buffer.byteLength(initialHtml, "utf8");
    if (initialBytes > DEFAULT_MAX_HTML_BYTES) {
      throw new AuditRequestError(
        `Initial HTML response (${initialBytes} bytes) exceeds limit of ${DEFAULT_MAX_HTML_BYTES} bytes.`
      );
    }

    if (!isMainResponseHtml(contentType, initialHtml)) {
      throw new AuditRequestError(
        `Main page response is not HTML (Content-Type: ${contentType ?? "missing"}) for ${initialUrl}.`
      );
    }

    if (waitMs > 0) {
      await page.waitForTimeout(waitMs);
    }

    try {
      renderedHtml = await page.content();
    } catch {
      // If client scripts trigger navigation near the end of the wait window, wait for the new document DOMContentLoaded and retry once.
      try {
        await page.waitForLoadState("domcontentloaded", {
          timeout: NAVIGATION_TIMEOUT_MS,
        });
        renderedHtml = await page.content();
      } catch (retryErr) {
        throw new AuditRequestError(
          `Failed to capture rendered DOM for ${inputUrl}: ${formatErrorMessage(retryErr)}`
        );
      }
    }

    finalUrl = page.url();
    const renderedBytes = Buffer.byteLength(renderedHtml, "utf8");
    if (renderedBytes > DEFAULT_MAX_HTML_BYTES) {
      throw new AuditRequestError(
        `Rendered DOM (${renderedBytes} bytes) exceeds limit of ${DEFAULT_MAX_HTML_BYTES} bytes.`
      );
    }
  } catch (err) {
    primaryError = err;
    throw err;
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (closeErr) {
        if (!primaryError) {
          throw closeErr;
        }
      }
    }
  }

  const initialParsed = new URL(initialUrl);
  const finalParsed = parseHttpUrlOrNull(finalUrl);
  const renderedAnalysisUrl = finalParsed ? finalParsed.href : initialUrl;
  const renderedAnalysisOrigin = finalParsed ? finalParsed.origin : initialParsed.origin;

  const initialChecks = analyzeHtmlDocument(
    initialHtml,
    initialUrl,
    initialParsed.origin,
    headers
  );
  const renderedChecks = analyzeHtmlDocument(
    renderedHtml,
    renderedAnalysisUrl,
    renderedAnalysisOrigin,
    headers
  );

  // Treat changes caused by client-side JS as neutral observed differences rather than quality improvements or regressions.
  const changes = compareChecks(initialChecks, renderedChecks, false);

  const warnings: string[] = [
    "Rendered DOM comparison is a local headless Chromium observation after DOMContentLoaded and the configured wait window; it is not real search engine or AI crawler evidence and does not request /robots.txt, /sitemap.xml, or /llms.txt.",
  ];

  if (initialUrl !== inputUrl) {
    warnings.push(`Initial navigation redirected from ${inputUrl} to ${initialUrl}.`);
  }

  if (finalUrl !== initialUrl) {
    warnings.push(
      `Document location changed during rendering from ${initialUrl} to ${finalUrl}; rendered checks reuse HTTP headers from the initial navigation response.`
    );
  }

  if (!finalParsed) {
    warnings.push(
      `Final document URL "${finalUrl}" is not an HTTP(S) URL; URL-relative rendered checks fell back to ${initialUrl}.`
    );
  }

  if (waitMs === 0) {
    warnings.push(
      "waitMs is 0; asynchronous scripts running after DOMContentLoaded may not have finished before the rendered DOM snapshot was captured."
    );
  }

  return {
    schemaVersion: RENDER_SCHEMA_VERSION,
    inputUrl,
    initialUrl,
    finalUrl,
    waitMs,
    browserVersion,
    changes,
    warnings,
    auditedAt: new Date().toISOString(),
  };
}
