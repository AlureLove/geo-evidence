import { UsageError } from "./types.js";
import type { CheckCategory, CheckResult, CheckStatus } from "./types.js";
import { TOOL_NAME } from "./version.js";

export const DIFF_SCHEMA_VERSION = "0.3.0" as const;

export type ChangeKind =
  | "improved"
  | "regressed"
  | "changed"
  | "added"
  | "removed"
  | "unchanged";

export interface CheckChange {
  id: string;
  kind: ChangeKind;
  before: CheckResult | null;
  after: CheckResult | null;
}

export interface DiffSnapshotSummary {
  schemaVersion: string;
  toolName: string;
  version: string;
  auditedAt: string;
  finalUrl: string;
  inputUrl?: string;
  checkCount: number;
}

export interface DiffReport {
  schemaVersion: typeof DIFF_SCHEMA_VERSION;
  comparable: boolean;
  warnings: string[];
  before: DiffSnapshotSummary;
  after: DiffSnapshotSummary;
  counts: Record<ChangeKind, number>;
  changes: CheckChange[];
}

const SUPPORTED_SCHEMA_RE = /^0\.(?:2|3)\.\d+$/;
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

const VALID_STATUSES = new Set<CheckStatus>(["pass", "warn", "fail", "info"]);
const PROBE_FAILURE_CLASSIFICATIONS = new Set(["fetch-error", "http-error"]);
// Audit-side limitations (for example a sitemap larger than the configured byte limit) say nothing about the site, so they never produce a direction.
const PROBE_LIMITATION_CLASSIFICATIONS = new Set(["size-limit"]);
const CRAWLER_INDETERMINATE_CLASSIFICATIONS = new Set([
  "fetch-error",
  "http-error",
  "html-fallback",
  "invalid-format",
]);
const UNKNOWN_STATES = new Set(["unknown", "indeterminate"]);

const DIRECTIONAL_RANK: Partial<Record<CheckStatus, number>> = {
  fail: 0,
  warn: 1,
  pass: 2,
};

const MAX_EVIDENCE_DEPTH = 64;

interface ValidatedReport {
  schemaVersion: string;
  toolName: string;
  version: string;
  auditedAt: string;
  auditedAtMs: number;
  finalUrl: string;
  normalizedFinalUrl: string;
  inputUrl?: string;
  checks: CheckResult[];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return isLeapYear(year) ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

// Strictly validate ISO-8601 datetimes against real calendar boundaries so Date.parse cannot silently roll over invalid dates.
function parseIsoTimestamp(
  raw: unknown,
  fieldPath: string
): { iso: string; ms: number } {
  if (typeof raw !== "string") {
    throw new UsageError(`${fieldPath} must be an ISO-8601 timestamp string.`);
  }
  const trimmed = raw.trim();
  const match = ISO_TIMESTAMP_RE.exec(trimmed);
  if (!match) {
    throw new UsageError(
      `${fieldPath} is not a valid ISO-8601 timestamp with timezone: "${raw}".`
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const tzHour = match[9] !== undefined ? Number(match[9]) : 0;
  const tzMinute = match[10] !== undefined ? Number(match[10]) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > daysInMonth(year, month) ||
    hour > 23 ||
    minute > 59 ||
    second > 59 ||
    tzHour > 23 ||
    tzMinute > 59
  ) {
    throw new UsageError(
      `${fieldPath} contains an invalid calendar date or time: "${raw}".`
    );
  }

  const ms = Date.parse(trimmed.replace("t", "T").replace("z", "Z"));
  if (!Number.isFinite(ms)) {
    throw new UsageError(`${fieldPath} could not be parsed as a timestamp: "${raw}".`);
  }

  return { iso: trimmed, ms };
}

function parseHttpUrl(
  raw: unknown,
  fieldPath: string
): { raw: string; normalizedNoFragment: string } {
  if (typeof raw !== "string") {
    throw new UsageError(`${fieldPath} must be an http:// or https:// URL string.`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || /[\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new UsageError(`${fieldPath} must be a valid http:// or https:// URL.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UsageError(`${fieldPath} is not a valid URL: "${raw}".`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new UsageError(
      `${fieldPath} uses unsupported protocol "${parsed.protocol}"; only http:// and https:// URLs are allowed.`
    );
  }

  if (!parsed.hostname) {
    throw new UsageError(`${fieldPath} is missing a hostname: "${raw}".`);
  }

  // Ignore only the fragment when comparing finalUrl while keeping scheme, host, path, and query differences.
  parsed.hash = "";
  return {
    raw: trimmed,
    normalizedNoFragment: parsed.href,
  };
}

function assertNonEmptyString(raw: unknown, fieldPath: string): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new UsageError(`${fieldPath} must be a non-empty string.`);
  }
  return raw;
}

function assertValidStatus(raw: unknown, fieldPath: string): CheckStatus {
  if (typeof raw !== "string" || !VALID_STATUSES.has(raw as CheckStatus)) {
    throw new UsageError(
      `${fieldPath} must be one of "pass", "warn", "fail", or "info".`
    );
  }
  return raw as CheckStatus;
}

function validateCheck(raw: unknown, fieldPath: string): CheckResult {
  if (!isPlainObject(raw)) {
    throw new UsageError(`${fieldPath} must be an object.`);
  }

  const id = assertNonEmptyString(raw["id"], `${fieldPath}.id`);
  const title = assertNonEmptyString(raw["title"], `${fieldPath}.title`);
  const category = assertNonEmptyString(raw["category"], `${fieldPath}.category`);
  const status = assertValidStatus(raw["status"], `${fieldPath}.status`);

  const summary = raw["summary"];
  if (typeof summary !== "string") {
    throw new UsageError(`${fieldPath}.summary must be a string.`);
  }

  const suggestion = raw["suggestion"];
  if (typeof suggestion !== "string") {
    throw new UsageError(`${fieldPath}.suggestion must be a string.`);
  }

  const evidence = raw["evidence"];
  if (!isPlainObject(evidence) || getDefinedKeys(evidence).length === 0) {
    throw new UsageError(`${fieldPath}.evidence must be a non-empty plain object.`);
  }

  return {
    id,
    title,
    category: category as CheckCategory,
    status,
    summary,
    evidence,
    suggestion,
  };
}

function validateChecks(raw: unknown, fieldPath: string): CheckResult[] {
  if (!Array.isArray(raw)) {
    throw new UsageError(`${fieldPath} must be an array of check results.`);
  }

  const seenIds = new Set<string>();
  const validated: CheckResult[] = [];

  for (let i = 0; i < raw.length; i++) {
    const check = validateCheck(raw[i], `${fieldPath}[${i}]`);
    if (seenIds.has(check.id)) {
      throw new UsageError(`${fieldPath} contains duplicate check id "${check.id}".`);
    }
    seenIds.add(check.id);
    validated.push(check);
  }

  return validated;
}

function validateAuditReport(raw: unknown, label: string): ValidatedReport {
  if (!isPlainObject(raw)) {
    throw new UsageError(`Invalid ${label} report: expected a JSON object.`);
  }

  if (Array.isArray(raw["pages"])) {
    throw new UsageError(
      `Invalid ${label} report: multi-page reports are not supported; provide a single-page AuditReport.`
    );
  }

  if (Array.isArray(raw["changes"]) && !("checks" in raw)) {
    throw new UsageError(
      `Invalid ${label} report: expected a single-page AuditReport, not a DiffReport.`
    );
  }

  const schemaVersion = raw["schemaVersion"];
  if (typeof schemaVersion !== "string" || !SUPPORTED_SCHEMA_RE.test(schemaVersion.trim())) {
    const described =
      typeof schemaVersion === "string" ? `"${schemaVersion}"` : typeof schemaVersion;
    throw new UsageError(
      `Invalid ${label} report: unsupported schemaVersion ${described}; expected a v0.2.x or v0.3.x single-page AuditReport.`
    );
  }

  const tool = raw["tool"];
  if (!isPlainObject(tool)) {
    throw new UsageError(`Invalid ${label} report: "tool" must be an object.`);
  }

  const toolName = assertNonEmptyString(tool["name"], `${label}.tool.name`).trim();
  if (toolName !== TOOL_NAME) {
    throw new UsageError(
      `Invalid ${label} report: unsupported tool.name "${toolName}" (expected "${TOOL_NAME}").`
    );
  }

  const version = assertNonEmptyString(tool["version"], `${label}.tool.version`).trim();
  const auditedAt = parseIsoTimestamp(raw["auditedAt"], `${label}.auditedAt`);

  const target = raw["target"];
  if (!isPlainObject(target)) {
    throw new UsageError(`Invalid ${label} report: "target" must be an object.`);
  }

  const finalUrl = parseHttpUrl(target["finalUrl"], `${label}.target.finalUrl`);

  let inputUrl: string | undefined;
  if (target["inputUrl"] !== undefined) {
    inputUrl = parseHttpUrl(target["inputUrl"], `${label}.target.inputUrl`).raw;
  }

  if (target["finalOrigin"] !== undefined) {
    parseHttpUrl(target["finalOrigin"], `${label}.target.finalOrigin`);
  }

  if (target["status"] !== undefined) {
    const status = target["status"];
    if (
      typeof status !== "number" ||
      !Number.isInteger(status) ||
      status < 100 ||
      status > 599
    ) {
      throw new UsageError(
        `Invalid ${label} report: target.status must be an HTTP status integer between 100 and 599.`
      );
    }
  }

  if (raw["probes"] !== undefined && !isPlainObject(raw["probes"])) {
    throw new UsageError(`Invalid ${label} report: "probes" must be an object.`);
  }

  if (raw["counts"] !== undefined && !isPlainObject(raw["counts"])) {
    throw new UsageError(`Invalid ${label} report: "counts" must be an object.`);
  }

  const checks = validateChecks(raw["checks"], `${label}.checks`);

  return {
    schemaVersion: schemaVersion.trim(),
    toolName,
    version,
    auditedAt: auditedAt.iso,
    auditedAtMs: auditedAt.ms,
    finalUrl: finalUrl.raw,
    normalizedFinalUrl: finalUrl.normalizedNoFragment,
    ...(inputUrl !== undefined ? { inputUrl } : {}),
    checks,
  };
}

function getDefinedKeys(record: Record<string, unknown>): string[] {
  return Object.keys(record).filter((key) => record[key] !== undefined);
}

// Recursively compare evidence values with order-insensitive object keys and strictly ordered arrays.
function deepEvidenceEqual(a: unknown, b: unknown, depth = 0): boolean {
  if (depth > MAX_EVIDENCE_DEPTH) {
    throw new UsageError("Evidence nesting exceeds maximum supported depth.");
  }

  if (a === b) {
    return true;
  }

  if (
    typeof a === "number" &&
    typeof b === "number" &&
    Number.isNaN(a) &&
    Number.isNaN(b)
  ) {
    return true;
  }

  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") {
    return false;
  }

  const aIsArray = Array.isArray(a);
  const bIsArray = Array.isArray(b);
  if (aIsArray || bIsArray) {
    if (!aIsArray || !bIsArray || a.length !== b.length) {
      return false;
    }
    for (let i = 0; i < a.length; i++) {
      if (!deepEvidenceEqual(a[i], b[i], depth + 1)) {
        return false;
      }
    }
    return true;
  }

  if (!isPlainObject(a) || !isPlainObject(b)) {
    return false;
  }

  const keysA = getDefinedKeys(a);
  const keysB = getDefinedKeys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }

  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || b[key] === undefined) {
      return false;
    }
    if (!deepEvidenceEqual(a[key], b[key], depth + 1)) {
      return false;
    }
  }

  return true;
}

function isIndeterminateBotRecord(value: unknown): boolean {
  if (!isPlainObject(value)) {
    return false;
  }
  if (value["allowed"] === null) {
    return true;
  }
  const state = value["status"];
  return typeof state === "string" && UNKNOWN_STATES.has(state);
}

// Treat failed probes or undetermined crawler permissions as unknown to avoid misclassifying transient errors or misconfigurations as improvements or regressions.
function isUnknownOutcomeCheck(check: CheckResult): boolean {
  const evidence = check.evidence;
  const classification = evidence["classification"];
  if (
    typeof classification === "string" &&
    PROBE_FAILURE_CLASSIFICATIONS.has(classification)
  ) {
    return true;
  }

  if (
    evidence["auditLimitation"] === true ||
    (typeof classification === "string" &&
      PROBE_LIMITATION_CLASSIFICATIONS.has(classification))
  ) {
    return true;
  }

  // A child sitemap that could not be reached is as transient as a failed probe, so the parent check has no direction either.
  const childSitemaps = evidence["childSitemaps"];
  if (isPlainObject(childSitemaps) && Array.isArray(childSitemaps["children"])) {
    for (const child of childSitemaps["children"]) {
      if (!isPlainObject(child)) {
        continue;
      }
      const childClassification = child["classification"];
      if (
        typeof childClassification === "string" &&
        PROBE_FAILURE_CLASSIFICATIONS.has(childClassification)
      ) {
        return true;
      }
    }
  }

  const topState = evidence["status"];
  if (typeof topState === "string" && UNKNOWN_STATES.has(topState)) {
    return true;
  }

  if (check.id === "crawler-access") {
    if (
      typeof classification === "string" &&
      CRAWLER_INDETERMINATE_CLASSIFICATIONS.has(classification)
    ) {
      return true;
    }

    for (const value of Object.values(evidence)) {
      if (isIndeterminateBotRecord(value)) {
        return true;
      }
    }

    const bots = evidence["bots"];
    if (isPlainObject(bots)) {
      for (const botValue of Object.values(bots)) {
        if (isIndeterminateBotRecord(botValue)) {
          return true;
        }
      }
    } else if (Array.isArray(bots)) {
      for (const botValue of bots) {
        if (isIndeterminateBotRecord(botValue)) {
          return true;
        }
      }
    }
  }

  return false;
}

function classifyCheckTransition(
  before: CheckResult,
  after: CheckResult,
  comparable: boolean
): ChangeKind {
  if (before.status === after.status) {
    return deepEvidenceEqual(before.evidence, after.evidence)
      ? "unchanged"
      : "changed";
  }

  if (!comparable) {
    return "changed";
  }

  if (before.id === "sitemap-xml") {
    // Enabling inspection or changing its bounds can expose existing child failures.
    const a = before.evidence.childSitemaps;
    const b = after.evidence.childSitemaps;
    if (isPlainObject(a) !== isPlainObject(b) ||
        (isPlainObject(a) && isPlainObject(b) &&
         (a.limit !== b.limit || a.maxBytesPerChild !== b.maxBytesPerChild))) {
      return "changed";
    }
  }

  // Treat a length hint as present metadata so losing the tag still counts as a regression.
  const rankable = (check: CheckResult) =>
    check.status === "info" && check.evidence.lengthHint === true ? "pass" : check.status;
  const from = rankable(before);
  const to = rankable(after);
  if (from === to || from === "info" || to === "info") {
    return "changed";
  }

  if (isUnknownOutcomeCheck(before) || isUnknownOutcomeCheck(after)) {
    return "changed";
  }

  const beforeRank = DIRECTIONAL_RANK[from];
  const afterRank = DIRECTIONAL_RANK[to];
  if (beforeRank === undefined || afterRank === undefined) {
    return "changed";
  }

  return afterRank > beforeRank ? "improved" : "regressed";
}

function compareValidatedChecks(
  before: CheckResult[],
  after: CheckResult[],
  comparable: boolean
): CheckChange[] {
  const beforeMap = new Map<string, CheckResult>();
  for (const check of before) {
    beforeMap.set(check.id, check);
  }

  const afterMap = new Map<string, CheckResult>();
  for (const check of after) {
    afterMap.set(check.id, check);
  }

  const changes: CheckChange[] = [];

  for (const beforeCheck of before) {
    const afterCheck = afterMap.get(beforeCheck.id);
    if (!afterCheck) {
      changes.push({
        id: beforeCheck.id,
        kind: "removed",
        before: beforeCheck,
        after: null,
      });
      continue;
    }

    changes.push({
      id: beforeCheck.id,
      kind: classifyCheckTransition(beforeCheck, afterCheck, comparable),
      before: beforeCheck,
      after: afterCheck,
    });
  }

  for (const afterCheck of after) {
    if (!beforeMap.has(afterCheck.id)) {
      changes.push({
        id: afterCheck.id,
        kind: "added",
        before: null,
        after: afterCheck,
      });
    }
  }

  return changes;
}

export function compareChecks(
  before: CheckResult[],
  after: CheckResult[],
  comparable: boolean
): CheckChange[] {
  const validatedBefore = validateChecks(before, "before");
  const validatedAfter = validateChecks(after, "after");
  return compareValidatedChecks(validatedBefore, validatedAfter, comparable);
}

function buildSnapshotSummary(report: ValidatedReport): DiffSnapshotSummary {
  return {
    schemaVersion: report.schemaVersion,
    toolName: report.toolName,
    version: report.version,
    auditedAt: report.auditedAt,
    finalUrl: report.finalUrl,
    ...(report.inputUrl !== undefined ? { inputUrl: report.inputUrl } : {}),
    checkCount: report.checks.length,
  };
}

function countChanges(changes: CheckChange[]): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = {
    improved: 0,
    regressed: 0,
    changed: 0,
    added: 0,
    removed: 0,
    unchanged: 0,
  };
  for (const change of changes) {
    counts[change.kind]++;
  }
  return counts;
}

export function diffReports(before: unknown, after: unknown): DiffReport {
  const validatedBefore = validateAuditReport(before, "before");
  const validatedAfter = validateAuditReport(after, "after");

  const warnings: string[] = [];

  if (validatedBefore.normalizedFinalUrl !== validatedAfter.normalizedFinalUrl) {
    warnings.push(
      `Final URL differs ("${validatedBefore.finalUrl}" vs "${validatedAfter.finalUrl}"); directional classifications are suppressed.`
    );
  }

  if (validatedBefore.version !== validatedAfter.version) {
    warnings.push(
      `Tool version differs ("${validatedBefore.version}" vs "${validatedAfter.version}"); directional classifications are suppressed.`
    );
  }

  if (validatedBefore.schemaVersion !== validatedAfter.schemaVersion) {
    warnings.push(
      `Schema version differs ("${validatedBefore.schemaVersion}" vs "${validatedAfter.schemaVersion}"); directional classifications are suppressed.`
    );
  }

  if (validatedBefore.auditedAtMs > validatedAfter.auditedAtMs) {
    warnings.push(
      `Inputs appear chronologically reversed (before "${validatedBefore.auditedAt}" is later than after "${validatedAfter.auditedAt}"); directional classifications are suppressed.`
    );
  }

  const comparable = warnings.length === 0;
  const changes = compareValidatedChecks(
    validatedBefore.checks,
    validatedAfter.checks,
    comparable
  );

  return {
    schemaVersion: DIFF_SCHEMA_VERSION,
    comparable,
    warnings,
    before: buildSnapshotSummary(validatedBefore),
    after: buildSnapshotSummary(validatedAfter),
    counts: countChanges(changes),
    changes,
  };
}
