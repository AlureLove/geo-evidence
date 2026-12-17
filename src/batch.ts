import {
  auditUrlWithProbeCache,
  OriginProbeCache,
  validateAuditOptions,
} from "./audit.js";
import { validateHttpUrl } from "./fetcher.js";
import { UsageError } from "./types.js";
import type { AuditOptions, AuditReport } from "./types.js";

export const BATCH_SCHEMA_VERSION = "0.3.0" as const;
export const DEFAULT_BATCH_CONCURRENCY = 3;
export const MIN_BATCH_CONCURRENCY = 1;
export const MAX_BATCH_CONCURRENCY = 8;

export interface BatchItemResult {
  line: number;
  url: string;
  report: AuditReport | null;
  error: string | null;
}

export interface BatchReport {
  schemaVersion: "0.3.0";
  total: number;
  succeeded: number;
  failed: number;
  results: BatchItemResult[];
}

type ParsedBatchEntry =
  | { kind: "valid"; line: number; url: string }
  | { kind: "invalid"; line: number; url: string; error: string };

function canonicalizeBatchUrl(raw: string): string {
  // Inline whitespace usually indicates multiple URLs or trailing comments entered by mistake, so reject it instead of letting WHATWG URL silently encode it as %20.
  if (/\s/.test(raw)) {
    throw new UsageError(`Invalid URL: "${raw}". URL must not contain whitespace.`);
  }

  const parsed = validateHttpUrl(raw);
  // Strip the fragment so different anchors on the same page deduplicate to one target while preserving query parameters.
  parsed.hash = "";
  return parsed.href;
}

function parseBatchInput(input: string): ParsedBatchEntry[] {
  // Strip only a leading UTF-8 BOM so it does not corrupt the first comment or URL.
  const withoutBom = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const rawLines = withoutBom.split(/\r\n|\n|\r/);

  const entries: ParsedBatchEntry[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < rawLines.length; i++) {
    const lineNumber = i + 1;
    const trimmed = (rawLines[i] ?? "").trim();

    if (trimmed.length === 0 || trimmed.startsWith("#")) {
      continue;
    }

    try {
      const canonicalUrl = canonicalizeBatchUrl(trimmed);
      if (seenUrls.has(canonicalUrl)) {
        continue;
      }
      seenUrls.add(canonicalUrl);
      entries.push({ kind: "valid", line: lineNumber, url: canonicalUrl });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      entries.push({
        kind: "invalid",
        line: lineNumber,
        url: trimmed,
        error: message,
      });
    }
  }

  return entries;
}

export async function auditBatch(
  input: string,
  concurrency: number = DEFAULT_BATCH_CONCURRENCY,
  options: AuditOptions = {}
): Promise<BatchReport> {
  if (
    !Number.isInteger(concurrency) ||
    concurrency < MIN_BATCH_CONCURRENCY ||
    concurrency > MAX_BATCH_CONCURRENCY
  ) {
    throw new UsageError(
      `Invalid concurrency "${String(concurrency)}". Expected an integer between ${MIN_BATCH_CONCURRENCY} and ${MAX_BATCH_CONCURRENCY}.`
    );
  }

  // Reject invalid audit options once for the whole batch instead of failing every item.
  validateAuditOptions(options);

  const entries = parseBatchInput(input);
  if (entries.length === 0) {
    throw new UsageError(
      "URL list is empty. Provide at least one http:// or https:// URL."
    );
  }

  const results: BatchItemResult[] = entries.map((entry) =>
    entry.kind === "invalid"
      ? { line: entry.line, url: entry.url, report: null, error: entry.error }
      : { line: entry.line, url: entry.url, report: null, error: null }
  );

  const validTasks: Array<{ resultIndex: number; line: number; url: string }> = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (entry && entry.kind === "valid") {
      validTasks.push({ resultIndex: i, line: entry.line, url: entry.url });
    }
  }

  // Isolate per-item errors in a bounded worker pool, write results back in original input order, and perform no auto-discovery.
  const workerCount = Math.min(concurrency, validTasks.length);
  // Targets that land on the same final origin share one robots/sitemap/llms fetch (and child sitemap inspection); each target is still fetched and evaluated on its own.
  const probeCache = new OriginProbeCache();
  let nextTaskIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextTaskIndex < validTasks.length) {
      const task = validTasks[nextTaskIndex++];
      if (!task) {
        break;
      }

      try {
        const report = await auditUrlWithProbeCache(task.url, options, probeCache);
        results[task.resultIndex] = {
          line: task.line,
          url: task.url,
          report,
          error: null,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        results[task.resultIndex] = {
          line: task.line,
          url: task.url,
          report: null,
          error: message,
        };
      }
    }
  }

  if (workerCount > 0) {
    await Promise.all(Array.from({ length: workerCount }, () => runWorker()));
  }

  let succeeded = 0;
  let failed = 0;
  for (const item of results) {
    if (item.report !== null && item.error === null) {
      succeeded++;
    } else {
      failed++;
    }
  }

  return {
    schemaVersion: BATCH_SCHEMA_VERSION,
    total: results.length,
    succeeded,
    failed,
    results,
  };
}
