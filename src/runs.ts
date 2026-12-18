import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { UsageError } from "./types.js";

export type RunRow = Record<string, string>;

// Match the exact 30-column standard header in skills/geo-evidence/assets/prompt-runs.csv.
export const RUN_COLUMNS: string[] = [
  "campaign_id",
  "prompt_set_version",
  "prompt_id",
  "prompt_text",
  "prompt_type",
  "locale",
  "location_setting",
  "platform",
  "model",
  "product_surface",
  "search_mode",
  "personalization_condition",
  "new_session",
  "run_id",
  "run_at",
  "run_status",
  "search_or_ai_triggered",
  "brand_mentioned",
  "explicitly_recommended",
  "constraints_match",
  "official_site_cited",
  "third_party_cited",
  "expected_fact_slots",
  "correct_fact_slots",
  "correct_claims",
  "incorrect_claims",
  "unverifiable_claims",
  "answer_evidence_path",
  "citation_urls",
  "review_notes",
];

const PLAN_REQUIRED_COLUMNS: readonly string[] = [
  "campaign_id",
  "prompt_set_version",
  "prompt_id",
  "prompt_text",
  "prompt_type",
  "locale",
  "location_setting",
  "platform",
  "model",
  "product_surface",
  "search_mode",
  "personalization_condition",
  "new_session",
  "run_id",
];

// Forbid pre-filled execution results, evidence, or review annotations in the plan sheet to prevent accidental reuse of reviewed data.
const PLAN_FORBIDDEN_COLUMNS: readonly string[] = [
  "run_reason",
  "run_at",
  "search_or_ai_triggered",
  "brand_mentioned",
  "explicitly_recommended",
  "constraints_match",
  "official_site_cited",
  "third_party_cited",
  "correct_fact_slots",
  "correct_claims",
  "incorrect_claims",
  "unverifiable_claims",
  "answer_evidence_path",
  "citation_urls",
  "review_notes",
];

// Preserve these columns verbatim without trimming so prompt text, evidence paths, and notes remain unaltered.
const VERBATIM_COLUMNS = new Set<string>([
  "prompt_text",
  "answer_evidence_path",
  "citation_urls",
  "review_notes",
]);

const STANDARD_COLUMN_SET = new Set<string>(RUN_COLUMNS);
const PROMPT_TYPES = new Set<string>(["brand", "discovery", "negative", "exploratory"]);
const REVIEWED_STATUSES = new Set<string>(["valid", "error", "not_run", "incomparable"]);
const YES_NO_UNKNOWN = new Set<string>(["yes", "no", "unknown"]);
const BOOLEAN_OR_NA = new Set<string>(["yes", "no", "unknown", "N/A"]);

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function setCell(row: RunRow, key: string, value: string): void {
  // Use defineProperty to prevent prototype pollution when an extra column is named __proto__.
  Object.defineProperty(row, key, {
    value,
    enumerable: true,
    writable: true,
    configurable: true,
  });
}

function getCell(row: RunRow, key: string): string {
  return hasOwn(row, key) ? (row[key] ?? "") : "";
}

// Bind an observation to the question and collection conditions, independent of CSV order.
export function manualRunHash(row: RunRow): string {
  const values = PLAN_REQUIRED_COLUMNS.map(key => getCell(row, key));
  return createHash("sha256").update(JSON.stringify(["geo-manual-run-v1", ...values])).digest("hex");
}

function parseNonNegativeIntOrAbsent(
  value: string,
  column: string,
  rowLabel: string
): number | null {
  if (value === "" || value === "N/A") {
    return null;
  }
  if (!/^\d+$/.test(value)) {
    throw new UsageError(
      `${rowLabel}: "${column}" must be a non-negative integer, blank, or "N/A", got "${value}".`
    );
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw new UsageError(`${rowLabel}: "${column}" integer value is out of safe range.`);
  }
  return parsed;
}

function validatePlanRow(row: RunRow, rowLabel: string): void {
  const status = getCell(row, "run_status");
  if (status !== "" && status !== "not_run") {
    throw new UsageError(
      `${rowLabel}: plan "run_status" must be blank or "not_run", got "${status}".`
    );
  }

  for (const col of PLAN_FORBIDDEN_COLUMNS) {
    if (getCell(row, col).trim().length > 0) {
      throw new UsageError(
        `${rowLabel}: plan row must not contain existing execution/review data in "${col}".`
      );
    }
  }

  // Allow the plan sheet to predeclare expected_fact_slots while still validating its format.
  parseNonNegativeIntOrAbsent(
    getCell(row, "expected_fact_slots"),
    "expected_fact_slots",
    rowLabel
  );
}

function validateReviewedRow(row: RunRow, rowLabel: string): void {
  const status = getCell(row, "run_status");
  if (!REVIEWED_STATUSES.has(status)) {
    throw new UsageError(
      `${rowLabel}: reviewed "run_status" must be one of valid, error, not_run, incomparable; got "${status}".`
    );
  }

  const triggered = getCell(row, "search_or_ai_triggered");
  const brandMentioned = getCell(row, "brand_mentioned");
  const explicitlyRecommended = getCell(row, "explicitly_recommended");
  const constraintsMatch = getCell(row, "constraints_match");
  const officialSiteCited = getCell(row, "official_site_cited");
  const thirdPartyCited = getCell(row, "third_party_cited");

  if (triggered !== "" && !BOOLEAN_OR_NA.has(triggered)) {
    throw new UsageError(
      `${rowLabel}: "search_or_ai_triggered" must be yes, no, unknown, N/A, or blank; got "${triggered}".`
    );
  }
  if (thirdPartyCited !== "" && !BOOLEAN_OR_NA.has(thirdPartyCited)) {
    throw new UsageError(
      `${rowLabel}: "third_party_cited" must be yes, no, unknown, N/A, or blank; got "${thirdPartyCited}".`
    );
  }

  const expectedSlots = parseNonNegativeIntOrAbsent(
    getCell(row, "expected_fact_slots"),
    "expected_fact_slots",
    rowLabel
  );
  const correctSlots = parseNonNegativeIntOrAbsent(
    getCell(row, "correct_fact_slots"),
    "correct_fact_slots",
    rowLabel
  );
  const correctClaims = parseNonNegativeIntOrAbsent(
    getCell(row, "correct_claims"),
    "correct_claims",
    rowLabel
  );
  const incorrectClaims = parseNonNegativeIntOrAbsent(
    getCell(row, "incorrect_claims"),
    "incorrect_claims",
    rowLabel
  );
  const unverifiableClaims = parseNonNegativeIntOrAbsent(
    getCell(row, "unverifiable_claims"),
    "unverifiable_claims",
    rowLabel
  );

  if (status !== "valid") {
    for (const [col, val] of [
      ["brand_mentioned", brandMentioned],
      ["explicitly_recommended", explicitlyRecommended],
      ["constraints_match", constraintsMatch],
      ["official_site_cited", officialSiteCited],
    ] as const) {
      if (val !== "" && !BOOLEAN_OR_NA.has(val)) {
        throw new UsageError(
          `${rowLabel}: "${col}" must be yes, no, unknown, N/A, or blank; got "${val}".`
        );
      }
    }
    if (expectedSlots !== null && correctSlots !== null && correctSlots > expectedSlots) {
      throw new UsageError(
        `${rowLabel}: "correct_fact_slots" (${correctSlots}) must not exceed "expected_fact_slots" (${expectedSlots}).`
      );
    }
    return;
  }

  for (const [col, val] of [
    ["brand_mentioned", brandMentioned],
    ["official_site_cited", officialSiteCited],
    ["explicitly_recommended", explicitlyRecommended],
  ] as const) {
    if (!YES_NO_UNKNOWN.has(val)) {
      throw new UsageError(
        `${rowLabel}: valid row requires "${col}" to be yes, no, or unknown; got "${val}".`
      );
    }
  }

  if (explicitlyRecommended === "yes") {
    if (brandMentioned !== "yes") {
      throw new UsageError(
        `${rowLabel}: "explicitly_recommended" is "yes" so "brand_mentioned" must also be "yes".`
      );
    }
    if (!YES_NO_UNKNOWN.has(constraintsMatch)) {
      throw new UsageError(
        `${rowLabel}: "constraints_match" must be yes, no, or unknown when "explicitly_recommended" is "yes"; got "${constraintsMatch}".`
      );
    }
  } else if (!BOOLEAN_OR_NA.has(constraintsMatch)) {
    throw new UsageError(
      `${rowLabel}: valid row requires "constraints_match" to be yes, no, unknown, or N/A; got "${constraintsMatch}".`
    );
  }

  if ((expectedSlots === null) !== (correctSlots === null)) {
    throw new UsageError(
      `${rowLabel}: "expected_fact_slots" and "correct_fact_slots" must both be integers or both be blank/N/A.`
    );
  }
  if (expectedSlots !== null && correctSlots !== null && correctSlots > expectedSlots) {
    throw new UsageError(
      `${rowLabel}: "correct_fact_slots" (${correctSlots}) must not exceed "expected_fact_slots" (${expectedSlots}).`
    );
  }

  const providedClaimsCount =
    (correctClaims !== null ? 1 : 0) +
    (incorrectClaims !== null ? 1 : 0) +
    (unverifiableClaims !== null ? 1 : 0);
  if (providedClaimsCount !== 0 && providedClaimsCount !== 3) {
    throw new UsageError(
      `${rowLabel}: "correct_claims", "incorrect_claims", and "unverifiable_claims" must all be provided together or all be blank/N/A.`
    );
  }
}

export function parseRuns(csv: string, mode: "plan" | "reviewed"): RunRow[] {
  if (typeof csv !== "string") {
    throw new UsageError("CSV input must be a string.");
  }
  if (mode !== "plan" && mode !== "reviewed") {
    throw new UsageError(`Invalid parse mode "${String(mode)}". Expected "plan" or "reviewed".`);
  }

  const stripped = csv.startsWith("\uFEFF") ? csv.slice(1) : csv;
  if (stripped.trim().length === 0) {
    throw new UsageError("CSV input is empty.");
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = parse(stripped, {
      bom: true,
      skip_empty_lines: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new UsageError(`Invalid CSV syntax: ${msg}`);
  }

  if (!Array.isArray(parsedRaw) || parsedRaw.length === 0) {
    throw new UsageError("CSV input is empty.");
  }

  const headerRecord: unknown = parsedRaw[0];
  if (!Array.isArray(headerRecord) || headerRecord.length === 0) {
    throw new UsageError("CSV header row is missing.");
  }

  const headers: string[] = [];
  const seenHeaders = new Set<string>();
  for (const rawHeader of headerRecord) {
    if (typeof rawHeader !== "string" || rawHeader.trim().length === 0) {
      throw new UsageError("CSV header contains an empty column name.");
    }
    if (seenHeaders.has(rawHeader)) {
      throw new UsageError(`Duplicate CSV header column: "${rawHeader}".`);
    }
    seenHeaders.add(rawHeader);
    headers.push(rawHeader);
  }

  const missingColumns = RUN_COLUMNS.filter((col) => !seenHeaders.has(col));
  if (missingColumns.length > 0) {
    throw new UsageError(`CSV is missing required column(s): ${missingColumns.join(", ")}.`);
  }

  if (parsedRaw.length < 2) {
    throw new UsageError("CSV contains a header row but no data rows.");
  }

  const rows: RunRow[] = [];
  const seenRunIds = new Set<string>();
  const promptMeta = new Map<string, { text: string; type: string }>();

  for (let i = 1; i < parsedRaw.length; i++) {
    const record: unknown = parsedRaw[i];
    const rowLabel = `Row ${i + 1}`;
    if (!Array.isArray(record) || record.length !== headers.length) {
      throw new UsageError(
        `${rowLabel}: column count does not match header count (${headers.length}).`
      );
    }

    const row: RunRow = {};
    for (let colIdx = 0; colIdx < headers.length; colIdx++) {
      const header = headers[colIdx];
      const cellValue: unknown = record[colIdx];
      if (header === undefined || typeof cellValue !== "string") {
        throw new UsageError(`${rowLabel}: invalid cell value at column ${colIdx + 1}.`);
      }

      // Trim only standard structured columns while leaving prompt text, evidence, notes, and extra columns intact.
      const normalized =
        STANDARD_COLUMN_SET.has(header) && !VERBATIM_COLUMNS.has(header)
          ? cellValue.trim()
          : cellValue;
      setCell(row, header, normalized);
    }

    for (const reqCol of PLAN_REQUIRED_COLUMNS) {
      const val = getCell(row, reqCol);
      if (val.trim().length === 0) {
        throw new UsageError(`${rowLabel}: required column "${reqCol}" is empty.`);
      }
    }

    const promptType = getCell(row, "prompt_type");
    if (!PROMPT_TYPES.has(promptType)) {
      throw new UsageError(
        `${rowLabel}: "prompt_type" must be one of brand, discovery, negative, exploratory; got "${promptType}".`
      );
    }

    const newSession = getCell(row, "new_session");
    if (!BOOLEAN_OR_NA.has(newSession)) {
      throw new UsageError(
        `${rowLabel}: "new_session" must be one of yes, no, unknown, N/A; got "${newSession}".`
      );
    }

    const runId = getCell(row, "run_id");
    if (seenRunIds.has(runId)) {
      throw new UsageError(`${rowLabel}: duplicate "run_id" value "${runId}".`);
    }
    seenRunIds.add(runId);

    const campaignId = getCell(row, "campaign_id");
    const promptSetVersion = getCell(row, "prompt_set_version");
    const promptId = getCell(row, "prompt_id");
    const promptText = getCell(row, "prompt_text");
    const promptKey = JSON.stringify([campaignId, promptSetVersion, promptId]);
    const existingPrompt = promptMeta.get(promptKey);
    if (existingPrompt !== undefined) {
      if (existingPrompt.text !== promptText) {
        throw new UsageError(
          `${rowLabel}: inconsistent "prompt_text" for (${campaignId}, ${promptSetVersion}, ${promptId}).`
        );
      }
      if (existingPrompt.type !== promptType) {
        throw new UsageError(
          `${rowLabel}: inconsistent "prompt_type" for (${campaignId}, ${promptSetVersion}, ${promptId}).`
        );
      }
    } else {
      promptMeta.set(promptKey, { text: promptText, type: promptType });
    }

    if (mode === "plan") {
      validatePlanRow(row, rowLabel);
    } else {
      validateReviewedRow(row, rowLabel);
    }

    rows.push(row);
  }

  return rows;
}

export function serializeRuns(rows: RunRow[]): string {
  if (!Array.isArray(rows)) {
    throw new UsageError("Rows to serialize must be an array.");
  }

  const headers: string[] = [...RUN_COLUMNS];
  const headerSet = new Set<string>(RUN_COLUMNS);

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row === undefined || typeof row !== "object" || row === null || Array.isArray(row)) {
      throw new UsageError(`Row ${i + 1} is not a valid RunRow object.`);
    }
    for (const key of Object.keys(row)) {
      if (!headerSet.has(key)) {
        headerSet.add(key);
        headers.push(key);
      }
    }
  }

  const matrix: string[][] = [headers];
  for (const row of rows) {
    matrix.push(
      headers.map((col) => {
        if (!hasOwn(row, col)) {
          return "";
        }
        const val = row[col];
        return typeof val === "string" ? val : "";
      })
    );
  }

  return stringify(matrix);
}
