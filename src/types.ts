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
  | "fetch-error";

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
  counts: AuditCounts;
  checks: CheckResult[];
}

export interface AuditOptions {
  timeoutMs?: number;
  probeTimeoutMs?: number;
  maxHtmlBytes?: number;
  maxProbeBytes?: number;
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
