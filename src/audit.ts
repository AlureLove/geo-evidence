import { analyzeHtmlDocument, isMainResponseHtml } from "./analyzers/html.js";
import {
  analyzeOriginProbes,
  digestSitemapChild,
  makeSitemapChildDigest,
  planSitemapChildren,
  type RawProbeOutcome,
  type SitemapChildDigest,
  type SitemapChildPlan,
  type SitemapChildrenInspection,
} from "./analyzers/probes.js";
import {
  DEFAULT_MAX_HTML_BYTES,
  DEFAULT_MAX_PROBE_BYTES,
  DEFAULT_MAX_REDIRECTS,
  DEFAULT_PROBE_MAX_REDIRECTS,
  DEFAULT_PROBE_TIMEOUT_MS,
  DEFAULT_SITEMAP_CHILDREN,
  DEFAULT_TIMEOUT_MS,
  MAX_SITEMAP_CHILDREN,
  SITEMAP_CHILDREN_COMBINED_BYTES_FACTOR,
  fetchBounded,
  validateHttpUrl,
} from "./fetcher.js";
import {
  AuditRequestError,
  RedirectLimitError,
  ResponseSizeLimitError,
  UsageError,
} from "./types.js";
import type { AuditCounts, AuditOptions, AuditReport, CheckResult } from "./types.js";
import { SCHEMA_VERSION, TOOL_NAME, TOOL_VERSION } from "./version.js";

export const AUDIT_SCOPE_NOTE =
  "This audit inspects only the initial static HTTP/HTML response of the target URL and origin-root /robots.txt, /sitemap.xml, and /llms.txt. It does not execute JavaScript, crawl other pages, assign a score, or infer actual search indexing or AI recommendations.";

const SITEMAP_ACCEPT = "application/xml,text/xml;q=0.9,*/*;q=0.5";

// Scope wording for audits that opted in to child sitemap inspection; the default note is unchanged.
export function buildAuditScopeNote(
  sitemapChildren: number,
  childSitemapsFetched: number
): string {
  if (sitemapChildren <= 0) {
    return AUDIT_SCOPE_NOTE;
  }
  return `This audit inspects the initial static HTTP/HTML response and origin-root /robots.txt, /sitemap.xml and /llms.txt. It also checks up to ${sitemapChildren} additional sitemaps from the root index and robots.txt, one level deep, on the final page origin only, without redirects and within fixed byte limits (${childSitemapsFetched} fetched). It does not follow page URLs in a URL set, execute JavaScript, assign scores or infer indexing or AI recommendations.`;
}

export function validateAuditOptions(options: AuditOptions): void {
  const children = options.sitemapChildren;
  if (
    children !== undefined &&
    (!Number.isInteger(children) || children < 0 || children > MAX_SITEMAP_CHILDREN)
  ) {
    throw new UsageError(
      `Invalid sitemapChildren "${String(children)}". Expected an integer between 0 and ${MAX_SITEMAP_CHILDREN}.`
    );
  }

  const maxSitemapBytes = options.maxSitemapBytes;
  if (
    maxSitemapBytes !== undefined &&
    (!Number.isSafeInteger(maxSitemapBytes) || maxSitemapBytes <= 0)
  ) {
    throw new UsageError(
      `Invalid maxSitemapBytes "${String(maxSitemapBytes)}". Expected a positive integer number of bytes.`
    );
  }
}

interface ProbeSettings {
  timeoutMs: number;
  maxProbeBytes: number;
  maxSitemapBytes: number;
  maxRedirects: number;
  userAgent?: string;
  sitemapChildren: number;
  maxChildrenCombinedBytes: number;
}

function resolveProbeSettings(options: AuditOptions): ProbeSettings {
  const maxProbeBytes = options.maxProbeBytes ?? DEFAULT_MAX_PROBE_BYTES;
  // Falls back to maxProbeBytes so callers who already tuned the probe cap keep the same sitemap limit as before.
  const maxSitemapBytes = options.maxSitemapBytes ?? maxProbeBytes;
  return {
    timeoutMs: options.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS,
    maxProbeBytes,
    maxSitemapBytes,
    maxRedirects: options.probeMaxRedirects ?? DEFAULT_PROBE_MAX_REDIRECTS,
    userAgent: options.userAgent,
    sitemapChildren: options.sitemapChildren ?? DEFAULT_SITEMAP_CHILDREN,
    maxChildrenCombinedBytes: maxSitemapBytes * SITEMAP_CHILDREN_COMBINED_BYTES_FACTOR,
  };
}

async function fetchOptionalProbe(
  url: string,
  accept: string,
  options: {
    timeoutMs: number;
    maxBytes: number;
    maxRedirects: number;
    userAgent?: string;
  }
): Promise<RawProbeOutcome> {
  try {
    const response = await fetchBounded(url, {
      timeoutMs: options.timeoutMs,
      maxBytes: options.maxBytes,
      maxRedirects: options.maxRedirects,
      accept,
      sitemap: accept === SITEMAP_ACCEPT,
      userAgent: options.userAgent,
    });
    return { url, response, error: null };
  } catch (err) {
    return {
      url,
      response: null,
      error: err instanceof Error ? err.message : String(err),
      sizeLimit:
        err instanceof ResponseSizeLimitError
          ? {
              finalUrl: err.url,
              status: err.status,
              contentType: err.contentType,
              limitBytes: err.limitBytes,
              declaredBytes: err.declaredBytes,
              duringDecompression: err.duringDecompression,
              bytesRead: err.bytesRead,
            }
          : null,
    };
  }
}

// Fetch the planned child sitemaps one at a time so the combined byte budget is enforced exactly. Each body is reduced to a digest immediately and not retained.
async function fetchSitemapChildren(
  plan: SitemapChildPlan,
  settings: ProbeSettings
): Promise<SitemapChildrenInspection> {
  const children: SitemapChildDigest[] = [];
  let remainingBytes = settings.maxChildrenCombinedBytes;
  let combinedBytesRead = 0;

  for (const entry of plan.entries) {
    if (entry.rejection) {
      children.push(entry.rejection);
      continue;
    }

    if (remainingBytes <= 0) {
      children.push(
        makeSitemapChildDigest(
          entry.url,
          "budget-exhausted",
          `Not fetched: the combined child sitemap budget of ${settings.maxChildrenCombinedBytes} bytes was already used.`
        )
      );
      continue;
    }

    const maxBytes = Math.min(settings.maxSitemapBytes, remainingBytes);
    try {
      const response = await fetchBounded(entry.url, {
        timeoutMs: settings.timeoutMs,
        maxBytes,
        // Redirects are never followed for child sitemaps, so a child cannot lead the audit to another origin or URL.
        maxRedirects: 0,
        accept: SITEMAP_ACCEPT,
        sitemap: true,
        userAgent: settings.userAgent,
      });
      combinedBytesRead += response.bytesRead;
      remainingBytes -= response.bytesRead;
      children.push(digestSitemapChild(entry.url, response));
    } catch (err) {
      if (err instanceof ResponseSizeLimitError) {
        combinedBytesRead += err.bytesRead;
        remainingBytes -= err.bytesRead;
        const limitedByBudget = maxBytes < settings.maxSitemapBytes;
        children.push(
          makeSitemapChildDigest(
            entry.url,
            limitedByBudget ? "budget-exhausted" : "size-limit",
            limitedByBudget
              ? `Exceeds the ${maxBytes} bytes left in the combined child sitemap budget of ${settings.maxChildrenCombinedBytes} bytes; not inspected.`
              : `Exceeds the per-sitemap limit of ${maxBytes} bytes; not inspected.`,
            {
              fetched: true,
              status: err.status,
              contentType: err.contentType,
              bytesRead: err.bytesRead,
            }
          )
        );
      } else if (err instanceof RedirectLimitError) {
        children.push(
          makeSitemapChildDigest(
            entry.url,
            "redirect-rejected",
            "Child sitemap responded with a redirect, which this audit does not follow.",
            { fetched: true, status: err.status > 0 ? err.status : null }
          )
        );
      } else {
        children.push(
          makeSitemapChildDigest(
            entry.url,
            "fetch-error",
            err instanceof Error ? err.message : String(err),
            { fetched: true }
          )
        );
      }
    }
  }

  return {
    limit: settings.sitemapChildren,
    maxBytesPerChild: settings.maxSitemapBytes,
    maxCombinedBytes: settings.maxChildrenCombinedBytes,
    listedCount: plan.listedCount,
    uniqueCount: plan.uniqueCount,
    rejectedCount: plan.rejectedCount,
    notInspectedCount: plan.notInspectedCount,
    omittedFindingCount: plan.omittedFindingCount,
    combinedBytesRead,
    children,
  };
}

export interface OriginProbeData {
  robots: RawProbeOutcome;
  sitemap: RawProbeOutcome;
  llms: RawProbeOutcome;
  sitemapChildren: SitemapChildrenInspection | null;
  // Approximate bytes this entry keeps alive, used by OriginProbeCache for eviction.
  retainedBytes: number;
}

const ORIGIN_ENTRY_OVERHEAD_BYTES = 4 * 1024;

async function fetchOriginProbeData(
  finalOrigin: string,
  settings: ProbeSettings
): Promise<OriginProbeData> {
  const baseOptions = {
    timeoutMs: settings.timeoutMs,
    maxRedirects: settings.maxRedirects,
    userAgent: settings.userAgent,
  };

  // Probe only the three conventional files on the final landed origin without crawling other links on the page.
  const [robots, sitemap, llms] = await Promise.all([
    fetchOptionalProbe(`${finalOrigin}/robots.txt`, "text/plain;q=0.9,*/*;q=0.5", {
      ...baseOptions,
      maxBytes: settings.maxProbeBytes,
    }),
    fetchOptionalProbe(`${finalOrigin}/sitemap.xml`, SITEMAP_ACCEPT, {
      ...baseOptions,
      maxBytes: settings.maxSitemapBytes,
    }),
    fetchOptionalProbe(
      `${finalOrigin}/llms.txt`,
      "text/plain,text/markdown;q=0.9,*/*;q=0.5",
      { ...baseOptions, maxBytes: settings.maxProbeBytes }
    ),
  ]);

  let sitemapChildren: SitemapChildrenInspection | null = null;
  if (settings.sitemapChildren > 0) {
    const plan = planSitemapChildren(sitemap, finalOrigin, settings.sitemapChildren, robots);
    if (plan) {
      sitemapChildren = await fetchSitemapChildren(plan, settings);
    }
  }

  let retainedBytes = ORIGIN_ENTRY_OVERHEAD_BYTES;
  retainedBytes += robots.response?.bytesRead ?? 0;
  retainedBytes += llms.response?.bytesRead ?? 0;
  // The sitemap body is retained together with its parsed <loc> data, so count it twice.
  retainedBytes += (sitemap.response?.bytesRead ?? 0) * 2;
  for (const child of sitemapChildren?.children ?? []) {
    if (child.normalizedLocs) {
      retainedBytes += child.bytesRead;
    }
  }

  return { robots, sitemap, llms, sitemapChildren, retainedBytes };
}

export const ORIGIN_PROBE_CACHE_MAX_BYTES = 32 * 1024 * 1024;
export const ORIGIN_PROBE_CACHE_MAX_ENTRIES = 32;

interface OriginProbeCacheEntry {
  promise: Promise<OriginProbeData>;
  settled: boolean;
  bytes: number;
}

// Shares origin probe fetches between the targets of one batch. In-flight fetches are always shared; keep the latest completed origin even if it alone exceeds the cache budget and evict older entries first, so memory stays bounded however many origins a batch covers. An evicted origin is simply fetched again if another target needs it. One cache must only be used with a single set of audit options.
export class OriginProbeCache {
  private readonly entries = new Map<string, OriginProbeCacheEntry>();
  private retainedBytes = 0;

  load(
    finalOrigin: string,
    fetchData: () => Promise<OriginProbeData>
  ): Promise<OriginProbeData> {
    const existing = this.entries.get(finalOrigin);
    if (existing) {
      if (existing.settled) {
        // Refresh recency.
        this.entries.delete(finalOrigin);
        this.entries.set(finalOrigin, existing);
      }
      return existing.promise;
    }

    const entry: OriginProbeCacheEntry = {
      promise: fetchData(),
      settled: false,
      bytes: 0,
    };
    this.entries.set(finalOrigin, entry);

    entry.promise.then(
      (data) => {
        entry.settled = true;
        entry.bytes = data.retainedBytes;
        this.retainedBytes += entry.bytes;
        this.evict();
      },
      () => {
        if (this.entries.get(finalOrigin) === entry) {
          this.entries.delete(finalOrigin);
        }
      }
    );

    return entry.promise;
  }

  private evict(): void {
    let settledCount = 0;
    for (const entry of this.entries.values()) {
      if (entry.settled) {
        settledCount++;
      }
    }

    for (const [origin, entry] of this.entries) {
      if (
        (settledCount === 1 || this.retainedBytes <= ORIGIN_PROBE_CACHE_MAX_BYTES) &&
        settledCount <= ORIGIN_PROBE_CACHE_MAX_ENTRIES
      ) {
        break;
      }
      if (!entry.settled) {
        continue;
      }
      this.entries.delete(origin);
      this.retainedBytes -= entry.bytes;
      settledCount--;
    }
  }
}

function countStatuses(checks: CheckResult[]): AuditCounts {
  const counts: AuditCounts = {
    total: checks.length,
    pass: 0,
    warn: 0,
    fail: 0,
    info: 0,
  };
  for (const check of checks) {
    counts[check.status]++;
  }
  return counts;
}

export async function auditUrl(
  rawUrl: string,
  options: AuditOptions = {}
): Promise<AuditReport> {
  return auditUrlWithProbeCache(rawUrl, options, null);
}

// Same as auditUrl, but origin probes may be shared through a cache. The main page is always fetched and every check is evaluated for this target alone.
export async function auditUrlWithProbeCache(
  rawUrl: string,
  options: AuditOptions,
  probeCache: OriginProbeCache | null
): Promise<AuditReport> {
  validateAuditOptions(options);
  const validated = validateHttpUrl(rawUrl);
  const inputUrl = validated.href;

  const mainFetch = await fetchBounded(inputUrl, {
    timeoutMs: options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
    maxBytes: options.maxHtmlBytes ?? DEFAULT_MAX_HTML_BYTES,
    maxRedirects: options.maxRedirects ?? DEFAULT_MAX_REDIRECTS,
    accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    userAgent: options.userAgent,
  });

  if (mainFetch.status < 200 || mainFetch.status >= 300) {
    throw new AuditRequestError(
      `Main page request returned HTTP ${mainFetch.status} for ${mainFetch.finalUrl}.`
    );
  }

  if (!isMainResponseHtml(mainFetch.contentType, mainFetch.body)) {
    throw new AuditRequestError(
      `Main page response is not HTML (Content-Type: ${mainFetch.contentType ?? "missing"}) for ${mainFetch.finalUrl}.`
    );
  }

  const finalParsed = new URL(mainFetch.finalUrl);
  const finalOrigin = finalParsed.origin;

  const settings = resolveProbeSettings(options);
  const fetchData = (): Promise<OriginProbeData> =>
    fetchOriginProbeData(finalOrigin, settings);
  const probeData = await (probeCache
    ? probeCache.load(finalOrigin, fetchData)
    : fetchData());

  const htmlChecks = analyzeHtmlDocument(
    mainFetch.body,
    mainFetch.finalUrl,
    finalOrigin,
    mainFetch.headers
  );

  const probesResult = analyzeOriginProbes(mainFetch.finalUrl, {
    robots: probeData.robots,
    sitemap: probeData.sitemap,
    llms: probeData.llms,
    sitemapChildren: probeData.sitemapChildren,
  });

  const checks = [...htmlChecks, ...probesResult.checks];

  return {
    schemaVersion: SCHEMA_VERSION,
    tool: {
      name: TOOL_NAME,
      version: TOOL_VERSION,
    },
    auditedAt: new Date().toISOString(),
    scopeNote: buildAuditScopeNote(
      settings.sitemapChildren,
      probesResult.sitemapChildren?.attemptedCount ?? 0
    ),
    target: {
      inputUrl,
      finalUrl: mainFetch.finalUrl,
      finalOrigin,
      status: mainFetch.status,
      contentType: mainFetch.contentType,
      redirectChain: mainFetch.redirectChain,
      bytesRead: mainFetch.bytesRead,
      fetchDurationMs: mainFetch.durationMs,
    },
    probes: probesResult.probes,
    ...(probesResult.sitemapChildren
      ? { sitemapChildren: probesResult.sitemapChildren }
      : {}),
    counts: countStatuses(checks),
    checks,
  };
}
