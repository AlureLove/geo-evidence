import { parseRuns } from "./runs.js";
import type { RunRow } from "./runs.js";
import { UsageError } from "./types.js";

export type MetricKey =
  | "mention"
  | "recommendation"
  | "wrongRecommendation"
  | "officialCitation"
  | "accuracy"
  | "coverage";

export type Metric = {
  numerator: number;
  denominator: number;
  rate: number | null;
  numeratorIds: string[];
  denominatorIds: string[];
  unknownIds: string[];
};

export type Summary = {
  total: number;
  uniquePrompts: number;
  statuses: Record<"valid" | "error" | "not_run" | "incomparable", number>;
  metrics: Record<MetricKey, Metric>;
  unverifiableClaims: number;
  excludedIds: string[];
  exclusionReasons?: { runId: string; status: "error" | "incomparable"; reason: string }[];
};

export type Group = {
  label: string;
  summary: Summary;
};

export type MeasurementReport = {
  demo?: true;
  schemaVersion: "0.4.0";
  current: Summary;
  groups: Group[];
  baseline: Summary | null;
  baselineGroups: Group[];
  comparable: boolean | null;
  warnings: string[];
  deltaPp: Record<MetricKey, number | null> | null;
};

type RunStatus = "valid" | "error" | "not_run" | "incomparable";

const SCHEMA_VERSION = "0.4.0" as const;

const METRIC_KEYS: readonly MetricKey[] = [
  "mention",
  "recommendation",
  "wrongRecommendation",
  "officialCitation",
  "accuracy",
  "coverage",
];

const VALID_STATUSES: ReadonlySet<string> = new Set<RunStatus>([
  "valid",
  "error",
  "not_run",
  "incomparable",
]);

const GROUP_FIELDS = [
  "campaign_id",
  "platform",
  "model",
  "locale",
  "product_surface",
  "search_mode",
  "prompt_type",
] as const;

const CONDITION_FIELDS = [
  "locale",
  "location_setting",
  "platform",
  "model",
  "product_surface",
  "search_mode",
  "personalization_condition",
  "new_session",
] as const;

const PROMPT_CONDITION_FIELDS = [
  "prompt_id",
  "prompt_text",
  "prompt_type",
  ...CONDITION_FIELDS,
] as const;

const FULL_COMPARABILITY_FIELDS = [
  "campaign_id",
  "prompt_set_version",
  ...PROMPT_CONDITION_FIELDS,
] as const;

const NON_NEG_INT_RE = /^\d+$/;
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function cell(row: RunRow, key: string): string {
  const value = row[key] ?? "";
  return key === "prompt_text" ? value : value.trim();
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

// Strictly validate ISO-8601 timestamps or dates (rejecting silent rollovers like Feb 30) and treat date-only values as their full UTC day range to avoid false same-day ordering errors.
function parseRunAtInterval(
  raw: string
): { startMs: number; endMs: number } | null {
  const tsMatch = ISO_TIMESTAMP_RE.exec(raw);
  if (tsMatch) {
    const year = Number(tsMatch[1]);
    const month = Number(tsMatch[2]);
    const day = Number(tsMatch[3]);
    const hour = Number(tsMatch[4]);
    const minute = Number(tsMatch[5]);
    const second = Number(tsMatch[6]);
    const tzHour = tsMatch[9] !== undefined ? Number(tsMatch[9]) : 0;
    const tzMinute = tsMatch[10] !== undefined ? Number(tsMatch[10]) : 0;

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
      return null;
    }

    const ms = Date.parse(raw.replace("t", "T").replace("z", "Z"));
    return Number.isFinite(ms) ? { startMs: ms, endMs: ms } : null;
  }

  const dateMatch = ISO_DATE_RE.exec(raw);
  if (dateMatch) {
    const year = Number(dateMatch[1]);
    const month = Number(dateMatch[2]);
    const day = Number(dateMatch[3]);
    if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
      return null;
    }
    const startMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    const endMs = Date.UTC(year, month - 1, day, 23, 59, 59, 999);
    return { startMs, endMs };
  }

  return null;
}

function parseOptionalCount(
  raw: string,
  field: string,
  runId: string
): number | null {
  if (raw === "" || raw.toUpperCase() === "N/A") {
    return null;
  }
  if (!NON_NEG_INT_RE.test(raw)) {
    throw new UsageError(
      `Invalid ${field} "${raw}" on run "${runId}": expected a non-negative integer, blank, or N/A.`
    );
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value)) {
    throw new UsageError(
      `Invalid ${field} "${raw}" on run "${runId}": integer out of safe range.`
    );
  }
  return value;
}

function parseRunStatus(raw: string, runId: string): RunStatus {
  if (!VALID_STATUSES.has(raw)) {
    throw new UsageError(
      `Invalid run_status "${raw}" on run "${runId}": expected valid, error, not_run, or incomparable.`
    );
  }
  return raw as RunStatus;
}

function createEmptyMetric(): Metric {
  return {
    numerator: 0,
    denominator: 0,
    rate: null,
    numeratorIds: [],
    denominatorIds: [],
    unknownIds: [],
  };
}

function summarizeRows(rows: RunRow[], includeReasons = false): Summary {
  const statuses: Record<RunStatus, number> = {
    valid: 0,
    error: 0,
    not_run: 0,
    incomparable: 0,
  };
  const metrics: Record<MetricKey, Metric> = {
    mention: createEmptyMetric(),
    recommendation: createEmptyMetric(),
    wrongRecommendation: createEmptyMetric(),
    officialCitation: createEmptyMetric(),
    accuracy: createEmptyMetric(),
    coverage: createEmptyMetric(),
  };

  const promptIds = new Set<string>();
  const excludedIds: string[] = [];
  const exclusionReasons: NonNullable<Summary["exclusionReasons"]> = [];
  let unverifiableClaims = 0;

  for (const row of rows) {
    const runId = cell(row, "run_id");
    promptIds.add(cell(row, "prompt_id"));

    // Validate the planned expected_fact_slots format regardless of status validity to keep baseline comparability checks reliable.
    const expectedSlots = parseOptionalCount(
      cell(row, "expected_fact_slots"),
      "expected_fact_slots",
      runId
    );

    const status = parseRunStatus(cell(row, "run_status"), runId);
    statuses[status] += 1;

    if (status !== "valid") {
      excludedIds.push(runId);
      // Never expose private review_notes or load evidence paths supplied by a CSV.
      if (includeReasons && (status === "error" || status === "incomparable")) {
        const reason = cell(row, "run_reason");
        if (reason) exclusionReasons.push({ runId, status, reason });
      }
      continue;
    }

    const promptType = cell(row, "prompt_type");
    const brandMentioned = cell(row, "brand_mentioned").toLowerCase();
    const officialCited = cell(row, "official_site_cited").toLowerCase();
    const recommended = cell(row, "explicitly_recommended").toLowerCase();
    const constraintsMatch = cell(row, "constraints_match").toLowerCase();

    // Mention rate uses all valid responses as the denominator.
    metrics.mention.denominator += 1;
    metrics.mention.denominatorIds.push(runId);
    if (brandMentioned === "yes") {
      metrics.mention.numerator += 1;
      metrics.mention.numeratorIds.push(runId);
    } else if (brandMentioned === "unknown") {
      metrics.mention.unknownIds.push(runId);
    }

    // Official-site citation rate uses all valid responses as the denominator.
    metrics.officialCitation.denominator += 1;
    metrics.officialCitation.denominatorIds.push(runId);
    if (officialCited === "yes") {
      metrics.officialCitation.numerator += 1;
      metrics.officialCitation.numeratorIds.push(runId);
    } else if (officialCited === "unknown") {
      metrics.officialCitation.unknownIds.push(runId);
    }

    // Valid recommendation rate applies only to valid discovery responses, counting explicit recommendations that satisfy all hard requirements as positives.
    if (promptType === "discovery") {
      metrics.recommendation.denominator += 1;
      metrics.recommendation.denominatorIds.push(runId);
      if (recommended === "yes" && constraintsMatch === "yes") {
        metrics.recommendation.numerator += 1;
        metrics.recommendation.numeratorIds.push(runId);
      } else if (
        recommended === "unknown" ||
        (recommended === "yes" && constraintsMatch === "unknown")
      ) {
        metrics.recommendation.unknownIds.push(runId);
      }
    }

    // Erroneous recommendation rate applies only to valid negative responses, counting explicit recommendations that violate hard requirements as positives.
    if (promptType === "negative") {
      metrics.wrongRecommendation.denominator += 1;
      metrics.wrongRecommendation.denominatorIds.push(runId);
      if (recommended === "yes" && constraintsMatch === "no") {
        metrics.wrongRecommendation.numerator += 1;
        metrics.wrongRecommendation.numeratorIds.push(runId);
      } else if (
        recommended === "unknown" ||
        (recommended === "yes" && constraintsMatch === "unknown")
      ) {
        metrics.wrongRecommendation.unknownIds.push(runId);
      }
    }

    // Fact accuracy rate is weighted by verifiable claims, with unverifiable claims tracked separately.
    const correctClaims = parseOptionalCount(
      cell(row, "correct_claims"),
      "correct_claims",
      runId
    );
    const incorrectClaims = parseOptionalCount(
      cell(row, "incorrect_claims"),
      "incorrect_claims",
      runId
    );
    const unverifiable = parseOptionalCount(
      cell(row, "unverifiable_claims"),
      "unverifiable_claims",
      runId
    );

    if (unverifiable !== null) {
      unverifiableClaims += unverifiable;
    }

    if (correctClaims !== null && incorrectClaims !== null) {
      const verifiableTotal = correctClaims + incorrectClaims;
      if (verifiableTotal > 0) {
        metrics.accuracy.denominator += verifiableTotal;
        metrics.accuracy.numerator += correctClaims;
        metrics.accuracy.denominatorIds.push(runId);
        if (correctClaims > 0) {
          metrics.accuracy.numeratorIds.push(runId);
        }
      }
    } else if (correctClaims !== null || incorrectClaims !== null) {
      // When only one of correct or incorrect claims is filled, the denominator is unknown, so track it separately as unknown and do not count it as positive.
      metrics.accuracy.unknownIds.push(runId);
    }

    // Fact coverage rate is weighted by applicable expected fact slots, keeping the denominator and recording unknown when slots are defined without a matched count.
    const correctSlots = parseOptionalCount(
      cell(row, "correct_fact_slots"),
      "correct_fact_slots",
      runId
    );

    if (expectedSlots === null || expectedSlots === 0) {
      if (correctSlots !== null && correctSlots > 0) {
        throw new UsageError(
          `Invalid correct_fact_slots "${correctSlots}" on run "${runId}": exceeds expected_fact_slots (${expectedSlots ?? "N/A"}).`
        );
      }
    } else {
      metrics.coverage.denominator += expectedSlots;
      metrics.coverage.denominatorIds.push(runId);
      if (correctSlots === null) {
        metrics.coverage.unknownIds.push(runId);
      } else {
        if (correctSlots > expectedSlots) {
          throw new UsageError(
            `Invalid correct_fact_slots "${correctSlots}" on run "${runId}": exceeds expected_fact_slots (${expectedSlots}).`
          );
        }
        metrics.coverage.numerator += correctSlots;
        if (correctSlots > 0) {
          metrics.coverage.numeratorIds.push(runId);
        }
      }
    }
  }

  for (const key of METRIC_KEYS) {
    const metric = metrics[key];
    metric.rate =
      metric.denominator > 0 ? metric.numerator / metric.denominator : null;
  }

  return {
    total: rows.length,
    uniquePrompts: promptIds.size,
    statuses,
    metrics,
    unverifiableClaims,
    excludedIds,
    ...(exclusionReasons.length ? { exclusionReasons } : {}),
  };
}

function compareTuples(a: readonly string[], b: readonly string[]): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const av = a[i] ?? "";
    const bv = b[i] ?? "";
    if (av < bv) return -1;
    if (av > bv) return 1;
  }
  return a.length - b.length;
}

function formatGroupLabel(tuple: readonly string[]): string {
  const [
    campaignId = "",
    platform = "",
    model = "",
    locale = "",
    surface = "",
    searchMode = "",
    promptType = "",
  ] = tuple;
  return `${campaignId} | ${platform}/${model} | ${locale} | ${surface} (${searchMode}) | ${promptType}`;
}

function buildGroups(rows: RunRow[], roundPair?: string): Group[] {
  const buckets = new Map<string, { tuple: string[]; rows: RunRow[] }>();

  for (const row of rows) {
    const tuple = GROUP_FIELDS.map((field) => cell(row, field));
    if (roundPair !== undefined) tuple[0] = roundPair;
    const key = JSON.stringify(tuple);
    const existing = buckets.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      buckets.set(key, { tuple, rows: [row] });
    }
  }

  const ordered = Array.from(buckets.values()).sort((a, b) =>
    compareTuples(a.tuple, b.tuple)
  );

  return ordered.map((entry) => ({
    label: formatGroupLabel(entry.tuple),
    summary: summarizeRows(entry.rows),
  }));
}

function collectSummaryWarnings(
  summary: Summary,
  scope: "Current" | "Baseline"
): string[] {
  const warnings: string[] = [];

  if (summary.total === 0) {
    warnings.push(`${scope} dataset contains no runs.`);
    return warnings;
  }

  if (summary.excludedIds.length > 0) {
    const parts: string[] = [];
    if (summary.statuses.error > 0) {
      parts.push(`error=${summary.statuses.error}`);
    }
    if (summary.statuses.not_run > 0) {
      parts.push(`not_run=${summary.statuses.not_run}`);
    }
    if (summary.statuses.incomparable > 0) {
      parts.push(`incomparable=${summary.statuses.incomparable}`);
    }
    warnings.push(
      `${scope} dataset excludes ${summary.excludedIds.length} of ${summary.total} run(s) (${parts.join(", ")}); missing or incomparable samples may bias observed rates.`
    );
  }

  if (summary.statuses.valid === 0) {
    warnings.push(
      `${scope} dataset has 0 valid runs; all metric rates are N/A.`
    );
  }

  for (const key of METRIC_KEYS) {
    const unknownIds = summary.metrics[key].unknownIds;
    if (unknownIds.length > 0) {
      const detail =
        key === "accuracy"
          ? "incomplete claim counts excluded from positives"
          : "retained in denominator and excluded from positives";
      warnings.push(
        `${scope} ${key} has ${unknownIds.length} unknown judgment(s) (${unknownIds.join(", ")}); ${detail}.`
      );
    }
  }

  return warnings;
}

function sortedUniqueValues(rows: RunRow[], field: string): string[] {
  const values = new Set<string>();
  for (const row of rows) {
    values.add(cell(row, field));
  }
  return Array.from(values).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

function arraysEqual<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function buildMultiset(
  rows: RunRow[],
  keyFn: (row: RunRow) => string
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const key = keyFn(row);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function multisetsEqual(
  a: ReadonlyMap<string, number>,
  b: ReadonlyMap<string, number>
): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [key, count] of a) {
    if (b.get(key) !== count) {
      return false;
    }
  }
  return true;
}

function normalizedExpectedSlotsKey(row: RunRow): string {
  const parsed = parseOptionalCount(
    cell(row, "expected_fact_slots"),
    "expected_fact_slots",
    cell(row, "run_id")
  );
  return parsed === null ? "N/A" : String(parsed);
}

function collectPromptDefinitions(rows: RunRow[]): Map<string, string[]> {
  const defs = new Map<string, Set<string>>();
  for (const row of rows) {
    const promptId = cell(row, "prompt_id");
    const sig = JSON.stringify([
      cell(row, "prompt_text"),
      cell(row, "prompt_type"),
    ]);
    const existing = defs.get(promptId);
    if (existing) {
      existing.add(sig);
    } else {
      defs.set(promptId, new Set([sig]));
    }
  }

  const normalized = new Map<string, string[]>();
  for (const [promptId, sigs] of defs) {
    normalized.set(
      promptId,
      Array.from(sigs).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    );
  }
  return normalized;
}

function comparePromptDefinitions(
  baseRows: RunRow[],
  currRows: RunRow[]
): string | null {
  const baseDefs = collectPromptDefinitions(baseRows);
  const currDefs = collectPromptDefinitions(currRows);

  const missingInCurrent: string[] = [];
  const addedInCurrent: string[] = [];
  const changedPrompts: string[] = [];

  for (const [promptId, baseSigs] of baseDefs) {
    const currSigs = currDefs.get(promptId);
    if (!currSigs) {
      missingInCurrent.push(promptId);
    } else if (!arraysEqual(baseSigs, currSigs)) {
      changedPrompts.push(promptId);
    }
  }
  for (const promptId of currDefs.keys()) {
    if (!baseDefs.has(promptId)) {
      addedInCurrent.push(promptId);
    }
  }

  const reasons: string[] = [];
  if (missingInCurrent.length > 0) {
    reasons.push(`missing in current: ${missingInCurrent.sort().join(", ")}`);
  }
  if (addedInCurrent.length > 0) {
    reasons.push(`added in current: ${addedInCurrent.sort().join(", ")}`);
  }
  if (changedPrompts.length > 0) {
    reasons.push(
      `prompt_text or prompt_type changed: ${changedPrompts.sort().join(", ")}`
    );
  }

  return reasons.length > 0
    ? `Prompt set differs between baseline and current (${reasons.join("; ")}); deltas are suppressed.`
    : null;
}

function collectExpectedSlotsByCondition(rows: RunRow[]): Map<string, string[]> {
  const slotsMap = new Map<string, string[]>();
  for (const row of rows) {
    const key = JSON.stringify(
      PROMPT_CONDITION_FIELDS.map((field) => cell(row, field))
    );
    const slot = normalizedExpectedSlotsKey(row);
    const list = slotsMap.get(key);
    if (list) {
      list.push(slot);
    } else {
      slotsMap.set(key, [slot]);
    }
  }
  for (const list of slotsMap.values()) {
    list.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  }
  return slotsMap;
}

function checkChronology(baseRows: RunRow[], currRows: RunRow[]): string | null {
  let maxBase: { startMs: number; raw: string } | null = null;
  let minCurr: { endMs: number; raw: string } | null = null;

  for (const row of baseRows) {
    const raw = cell(row, "run_at");
    if (raw === "") continue;
    const parsed = parseRunAtInterval(raw);
    if (!parsed) {
      return `Baseline run "${cell(row, "run_id")}" has unparseable run_at "${raw}"; chronology cannot be verified and deltas are suppressed.`;
    }
    if (maxBase === null || parsed.startMs > maxBase.startMs) {
      maxBase = { startMs: parsed.startMs, raw };
    }
  }

  for (const row of currRows) {
    const raw = cell(row, "run_at");
    if (raw === "") continue;
    const parsed = parseRunAtInterval(raw);
    if (!parsed) {
      return `Current run "${cell(row, "run_id")}" has unparseable run_at "${raw}"; chronology cannot be verified and deltas are suppressed.`;
    }
    if (minCurr === null || parsed.endMs < minCurr.endMs) {
      minCurr = { endMs: parsed.endMs, raw };
    }
  }

  if (maxBase !== null && minCurr !== null && maxBase.startMs > minCurr.endMs) {
    return `Inputs appear chronologically reversed (baseline run_at "${maxBase.raw}" is later than current run_at "${minCurr.raw}"); deltas are suppressed.`;
  }

  return null;
}

function checkComparability(
  currRows: RunRow[],
  baseRows: RunRow[],
  currSummary: Summary,
  baseSummary: Summary
): { comparable: boolean; warnings: string[] } {
  const warnings: string[] = [];

  if (currSummary.total === 0 || baseSummary.total === 0) {
    warnings.push(
      "Cannot compare when baseline or current dataset is empty; deltas are suppressed."
    );
  }

  if (
    currSummary.excludedIds.length > 0 ||
    baseSummary.excludedIds.length > 0
  ) {
    warnings.push(
      `Incomplete or non-valid run statuses present (baseline excluded: ${baseSummary.excludedIds.length}, current excluded: ${currSummary.excludedIds.length}); deltas are suppressed.`
    );
  }

  const baseCampaigns = sortedUniqueValues(baseRows, "campaign_id");
  const currCampaigns = sortedUniqueValues(currRows, "campaign_id");
  // Each file normally identifies a different round. Only multi-round files need matching IDs.
  const singleRoundPair = baseCampaigns.length === 1 && currCampaigns.length === 1;
  if (!singleRoundPair && !arraysEqual(baseCampaigns, currCampaigns)) {
    warnings.push(
      `campaign_id differs (baseline: ${baseCampaigns.join(", ") || "none"} vs current: ${currCampaigns.join(", ") || "none"}); deltas are suppressed.`
    );
  }

  const baseVersions = sortedUniqueValues(baseRows, "prompt_set_version");
  const currVersions = sortedUniqueValues(currRows, "prompt_set_version");
  if (!arraysEqual(baseVersions, currVersions)) {
    warnings.push(
      `prompt_set_version differs (baseline: ${baseVersions.join(", ") || "none"} vs current: ${currVersions.join(", ") || "none"}); deltas are suppressed.`
    );
  }

  const promptWarning = comparePromptDefinitions(baseRows, currRows);
  if (promptWarning !== null) {
    warnings.push(promptWarning);
  }

  const mismatchedConditions: string[] = [];
  for (const field of CONDITION_FIELDS) {
    const baseVals = sortedUniqueValues(baseRows, field);
    const currVals = sortedUniqueValues(currRows, field);
    if (!arraysEqual(baseVals, currVals)) {
      mismatchedConditions.push(field);
    }
  }
  if (mismatchedConditions.length > 0) {
    warnings.push(
      `Execution conditions differ (${mismatchedConditions.join(", ")}); deltas are suppressed.`
    );
  }

  const baseCondMultiset = buildMultiset(baseRows, (row) =>
    JSON.stringify(PROMPT_CONDITION_FIELDS.map((field) => cell(row, field)))
  );
  const currCondMultiset = buildMultiset(currRows, (row) =>
    JSON.stringify(PROMPT_CONDITION_FIELDS.map((field) => cell(row, field)))
  );
  if (
    promptWarning === null &&
    mismatchedConditions.length === 0 &&
    !multisetsEqual(baseCondMultiset, currCondMultiset)
  ) {
    warnings.push(
      "Per-condition repetition counts or prompt-condition assignments differ between baseline and current; deltas are suppressed."
    );
  }

  const baseSlotsByCond = collectExpectedSlotsByCondition(baseRows);
  const currSlotsByCond = collectExpectedSlotsByCondition(currRows);
  let slotsMismatch = false;
  for (const [condKey, baseSlots] of baseSlotsByCond) {
    const currSlots = currSlotsByCond.get(condKey);
    if (currSlots && !arraysEqual(baseSlots, currSlots)) {
      slotsMismatch = true;
      break;
    }
  }
  if (slotsMismatch) {
    warnings.push(
      "expected_fact_slots differ between baseline and current for matching conditions; deltas are suppressed."
    );
  }

  const chronologyWarning = checkChronology(baseRows, currRows);
  if (chronologyWarning !== null) {
    warnings.push(chronologyWarning);
  }

  // Perform a fallback check on the full 14-column comparability multiset (including cross-campaign combinations and expected_fact_slots) so no mismatch slips through.
  const fullKey = (row: RunRow): string =>
    JSON.stringify([
      ...FULL_COMPARABILITY_FIELDS.map((field) =>
        singleRoundPair && field === "campaign_id" ? "" : cell(row, field)
      ),
      normalizedExpectedSlotsKey(row),
    ]);
  if (
    warnings.length === 0 &&
    !multisetsEqual(
      buildMultiset(baseRows, fullKey),
      buildMultiset(currRows, fullKey)
    )
  ) {
    warnings.push(
      "Baseline and current do not match on campaign, prompt, condition repetitions, and expected_fact_slots; deltas are suppressed."
    );
  }

  return {
    comparable: warnings.length === 0,
    warnings,
  };
}

function computeDeltaPp(
  current: Summary,
  baseline: Summary
): { deltaPp: Record<MetricKey, number | null>; warnings: string[] } {
  const deltaPp: Record<MetricKey, number | null> = {
    mention: null,
    recommendation: null,
    wrongRecommendation: null,
    officialCitation: null,
    accuracy: null,
    coverage: null,
  };
  const warnings: string[] = [];

  for (const key of METRIC_KEYS) {
    const currMetric = current.metrics[key];
    const baseMetric = baseline.metrics[key];

    if (currMetric.rate === null || baseMetric.rate === null) {
      deltaPp[key] = null;
      continue;
    }

    if (
      currMetric.unknownIds.length > 0 ||
      baseMetric.unknownIds.length > 0
    ) {
      deltaPp[key] = null;
      warnings.push(
        `Delta for ${key} is suppressed because unknown judgments exist (baseline: ${baseMetric.unknownIds.length}, current: ${currMetric.unknownIds.length}).`
      );
      continue;
    }

    // Compute percentage-point deltas via common-denominator numerators to avoid binary floating-point errors like (0.7 - 0.6) * 100.
    const denomProduct = currMetric.denominator * baseMetric.denominator;
    const crossCurr = currMetric.numerator * baseMetric.denominator;
    const crossBase = baseMetric.numerator * currMetric.denominator;
    const diffNum = crossCurr - crossBase;
    const scaledDiff = diffNum * 100;
    if (
      Number.isSafeInteger(denomProduct) &&
      Number.isSafeInteger(crossCurr) &&
      Number.isSafeInteger(crossBase) &&
      Number.isSafeInteger(scaledDiff)
    ) {
      deltaPp[key] = diffNum === 0 ? 0 : scaledDiff / denomProduct;
    } else {
      const diff = (currMetric.rate - baseMetric.rate) * 100;
      deltaPp[key] = diff === 0 ? 0 : diff;
    }
  }

  return { deltaPp, warnings };
}

function readMeasurementRows(csv: string): RunRow[] {
  const rows = parseRuns(csv, "reviewed");
  const surfaces = sortedUniqueValues(rows, "product_surface");
  if (surfaces.length > 1) {
    throw new UsageError(`Mixed product_surface values (${surfaces.join(", ")}). Measure each surface in a separate CSV.`);
  }
  return rows;
}

export function measureRuns(
  csv: string,
  baselineCsv?: string
): MeasurementReport {
  const currentRows = readMeasurementRows(csv);
  const current = summarizeRows(currentRows, true);
  const warnings = collectSummaryWarnings(current, "Current");

  if (baselineCsv === undefined) {
    return {
      schemaVersion: SCHEMA_VERSION,
      current,
      groups: buildGroups(currentRows),
      baseline: null,
      baselineGroups: [],
      comparable: null,
      warnings,
      deltaPp: null,
    };
  }

  const baselineRows = readMeasurementRows(baselineCsv);
  const baseline = summarizeRows(baselineRows, true);
  const from = sortedUniqueValues(baselineRows, "campaign_id");
  const to = sortedUniqueValues(currentRows, "campaign_id");
  const roundPair = from.length === 1 && to.length === 1 && from[0] !== to[0]
    ? `${from[0]} → ${to[0]}`
    : undefined;
  const groups = buildGroups(currentRows, roundPair);
  const baselineGroups = buildGroups(baselineRows, roundPair);
  warnings.push(...collectSummaryWarnings(baseline, "Baseline"));

  const comparability = checkComparability(
    currentRows,
    baselineRows,
    current,
    baseline
  );
  warnings.push(...comparability.warnings);

  if (!comparability.comparable) {
    return {
      schemaVersion: SCHEMA_VERSION,
      current,
      groups,
      baseline,
      baselineGroups,
      comparable: false,
      warnings,
      deltaPp: null,
    };
  }

  const deltaResult = computeDeltaPp(current, baseline);
  warnings.push(...deltaResult.warnings);

  return {
    schemaVersion: SCHEMA_VERSION,
    current,
    groups,
    baseline,
    baselineGroups,
    comparable: true,
    warnings,
    deltaPp: deltaResult.deltaPp,
  };
}
