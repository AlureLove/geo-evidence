import { analyzeHtmlDocument, isMainResponseHtml } from "./analyzers/html.js";
import { analyzeOriginProbes, type RawProbeOutcome } from "./analyzers/probes.js";
import {
  DEFAULT_MAX_HTML_BYTES,
  DEFAULT_MAX_PROBE_BYTES,
  DEFAULT_MAX_REDIRECTS,
  DEFAULT_PROBE_MAX_REDIRECTS,
  DEFAULT_PROBE_TIMEOUT_MS,
  DEFAULT_TIMEOUT_MS,
  fetchBounded,
  validateHttpUrl,
} from "./fetcher.js";
import { AuditRequestError } from "./types.js";
import type { AuditCounts, AuditOptions, AuditReport, CheckResult } from "./types.js";
import { SCHEMA_VERSION, TOOL_NAME, TOOL_VERSION } from "./version.js";

export const AUDIT_SCOPE_NOTE =
  "This audit inspects only the initial static HTTP/HTML response of the target URL and origin-root /robots.txt, /sitemap.xml, and /llms.txt. It does not execute JavaScript, crawl other pages, assign a score, or infer actual search indexing or AI recommendations.";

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
      userAgent: options.userAgent,
    });
    return { url, response, error: null };
  } catch (err) {
    return {
      url,
      response: null,
      error: err instanceof Error ? err.message : String(err),
    };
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

  const probeOptions = {
    timeoutMs: options.probeTimeoutMs ?? DEFAULT_PROBE_TIMEOUT_MS,
    maxBytes: options.maxProbeBytes ?? DEFAULT_MAX_PROBE_BYTES,
    maxRedirects: options.probeMaxRedirects ?? DEFAULT_PROBE_MAX_REDIRECTS,
    userAgent: options.userAgent,
  };

  // Probe only the three conventional files on the final landed origin without crawling other links on the page.
  const [robotsOutcome, sitemapOutcome, llmsOutcome] = await Promise.all([
    fetchOptionalProbe(
      `${finalOrigin}/robots.txt`,
      "text/plain;q=0.9,*/*;q=0.5",
      probeOptions
    ),
    fetchOptionalProbe(
      `${finalOrigin}/sitemap.xml`,
      "application/xml,text/xml;q=0.9,*/*;q=0.5",
      probeOptions
    ),
    fetchOptionalProbe(
      `${finalOrigin}/llms.txt`,
      "text/plain,text/markdown;q=0.9,*/*;q=0.5",
      probeOptions
    ),
  ]);

  const htmlChecks = analyzeHtmlDocument(
    mainFetch.body,
    mainFetch.finalUrl,
    finalOrigin,
    mainFetch.headers
  );

  const probesResult = analyzeOriginProbes(mainFetch.finalUrl, {
    robots: robotsOutcome,
    sitemap: sitemapOutcome,
    llms: llmsOutcome,
  });

  const checks = [...htmlChecks, ...probesResult.checks];

  return {
    schemaVersion: SCHEMA_VERSION,
    tool: {
      name: TOOL_NAME,
      version: TOOL_VERSION,
    },
    auditedAt: new Date().toISOString(),
    scopeNote: AUDIT_SCOPE_NOTE,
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
    counts: countStatuses(checks),
    checks,
  };
}
