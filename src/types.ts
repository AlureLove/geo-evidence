export type OutputFormat = "text" | "json" | "html";

export type CheckStatus = "pass" | "warn" | "fail" | "info";

export type CheckCategory =
  | "content"
  | "metadata"
  | "indexing"
  | "structured-data"
  | "crawlability"
  | "discovery";

export interface CheckResult {
  id: string;
  title: string;
  category: CheckCategory;
  status: CheckStatus;
  summary: string;
  evidence: Record<string, unknown>;
  suggestion: string;
}

export interface RedirectHop {
  from: string;
  to: string;
  status: number;
}

export interface TargetSummary {
  inputUrl: string;
  finalUrl: string;
  finalOrigin: string;
  status: number;
  contentType: string | null;
  redirectChain: RedirectHop[];
  bytesRead: number;
  fetchDurationMs: number;
}

export type ProbeKind = "robots" | "sitemap" | "llms";

export type ProbeClassification =
  | "valid"
  | "not-found"
  | "html-fallback"
  | "invalid-format"
  | "http-error"
  | "fetch-error"
  // The response was larger than the audit's configured byte limit. This is an audit limitation, not a server fault.
  | "size-limit";

export type SitemapChildClassification =
  | "valid"
  | "not-found"
  | "http-error"
  | "fetch-error"
  | "html-fallback"
  | "invalid-format"
  | "size-limit"
  | "budget-exhausted"
  | "compressed-unsupported"
  | "nested-index"
  | "redirect-rejected"
  | "cross-origin-rejected"
  | "credentials-rejected"
  | "invalid-url";

export type TargetUrlCoverage = "listed" | "not-listed" | "unknown";

export interface SitemapChildFinding {
  url: string;
  fetched: boolean;
  classification: SitemapChildClassification;
  status: number | null;
  contentType: string | null;
  bytesRead: number;
  sitemapType: "urlset" | "sitemapindex" | null;
  urlCount: number | null;
  // true/false only for a fully parsed child <urlset>; null whenever the child could not be inspected.
  includesTargetUrl: boolean | null;
  detail: string | null;
}

export interface SitemapChildrenSummary {
  limit: number;
  maxBytesPerChild: number;
  maxCombinedBytes: number;
  listedCount: number;
  uniqueCount: number;
  attemptedCount: number;
  validCount: number;
  problemCount: number;
  rejectedCount: number;
  notInspectedCount: number;
  omittedFindingCount: number;
  combinedBytesRead: number;
  // "not-listed" is reported only when every listed child was fully inspected; partial coverage is "unknown".
  targetUrlCoverage: TargetUrlCoverage;
  children: SitemapChildFinding[];
}

export interface ProbeSummary {
  kind: ProbeKind;
  url: string;
  finalUrl: string | null;
  status: number | null;
  contentType: string | null;
  classification: ProbeClassification;
  bytesRead: number;
  error: string | null;
}

export interface AuditCounts {
  total: number;
  pass: number;
  warn: number;
  fail: number;
  info: number;
}

export interface AuditReport {
  schemaVersion: string;
  tool: {
    name: string;
    version: string;
  };
  auditedAt: string;
  scopeNote: string;
  target: TargetSummary;
  probes: {
    robots: ProbeSummary;
    sitemap: ProbeSummary;
    llms: ProbeSummary;
  };
  // Present for opt-in checks of root index children or robots.txt declarations.
  sitemapChildren?: SitemapChildrenSummary;
  counts: AuditCounts;
  checks: CheckResult[];
}

export interface AuditOptions {
  timeoutMs?: number;
  probeTimeoutMs?: number;
  maxHtmlBytes?: number;
  maxProbeBytes?: number;
  // Byte limit for /sitemap.xml and for each child sitemap. Defaults to maxProbeBytes, which defaults to the existing probe cap.
  maxSitemapBytes?: number;
  // Up to 10 same-origin files from the root index and robots.txt. Defaults to 0.
  sitemapChildren?: number;
  maxRedirects?: number;
  probeMaxRedirects?: number;
  userAgent?: string;
}

export interface HttpFetchResult {
  inputUrl: string;
  finalUrl: string;
  status: number;
  headers: Record<string, string>;
  contentType: string | null;
  body: string;
  bytesRead: number;
  redirectChain: RedirectHop[];
  durationMs: number;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

export class AuditRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditRequestError";
  }
}

export interface ResponseSizeLimitDetails {
  url: string;
  status: number;
  contentType: string | null;
  limitBytes: number;
  // Content-Length declared by the server when the response was rejected before reading; null when hit while streaming or decompressing.
  declaredBytes: number | null;
  duringDecompression?: boolean;
  // Bytes counted against the limit (0 when rejected from Content-Length alone).
  bytesRead: number;
}

// Thrown when a response body exceeds the configured byte limit, including during gzip decompression.
export class ResponseSizeLimitError extends AuditRequestError {
  readonly url: string;
  readonly status: number;
  readonly contentType: string | null;
  readonly limitBytes: number;
  readonly declaredBytes: number | null;
  readonly duringDecompression: boolean;
  readonly bytesRead: number;

  constructor(message: string, details: ResponseSizeLimitDetails) {
    super(message);
    this.name = "ResponseSizeLimitError";
    this.url = details.url;
    this.status = details.status;
    this.contentType = details.contentType;
    this.limitBytes = details.limitBytes;
    this.declaredBytes = details.declaredBytes;
    this.duringDecompression = details.duringDecompression === true;
    this.bytesRead = details.bytesRead;
  }
}

// Thrown when a redirect would exceed the configured redirect limit (including a limit of 0, where redirects are not followed at all).
export class RedirectLimitError extends AuditRequestError {
  readonly url: string;
  readonly status: number;
  readonly location: string | null;
  readonly maxRedirects: number;

  constructor(
    message: string,
    details: { url: string; status: number; location: string | null; maxRedirects: number }
  ) {
    super(message);
    this.name = "RedirectLimitError";
    this.url = details.url;
    this.status = details.status;
    this.location = details.location;
    this.maxRedirects = details.maxRedirects;
  }
}
