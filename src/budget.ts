import { previewMatrix } from "./collect.js";
import { UsageError } from "./types.js";

const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
const DECIMAL_NUMBER_PATTERN = /^(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

const ALLOWED_BUDGET_KEYS = new Set([
  "maxRequests",
  "maxEstimatedUsd",
  "targets",
]);

const ALLOWED_BUDGET_TARGET_KEYS = new Set([
  "platform",
  "model",
  "inputTokensPerRequest",
  "outputTokensPerRequest",
  "searchUnitsPerRequest",
  "searchUsdPerThousand",
]);

export interface MatrixBudgetTargetReport {
  platform: string;
  model: string;
  requests: number;
  inputUsd: number;
  outputUsd: number;
  searchUsd: number;
  estimatedUsd: number;
}

export interface MatrixBudgetReport {
  totalRequests: number;
  estimatedUsd: number;
  maxRequests: number;
  maxEstimatedUsd: number;
  withinBudget: boolean;
  targets: MatrixBudgetTargetReport[];
}

interface ExactDecimal {
  coeff: bigint;
  exp10: number;
}

interface PricedMatrixTarget {
  platform: string;
  model: string;
  pairKey: string;
  requests: number;
  search: boolean;
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
}

interface ValidatedBudgetTarget {
  index: number;
  pairKey: string;
  inputTokensPerRequest: number;
  outputTokensPerRequest: number;
  searchUnitsPerRequest: number;
  searchUsdPerThousand: number;
}

interface ValidatedBudgetConfig {
  maxRequests: number;
  maxEstimatedUsd: number;
  entries: ValidatedBudgetTarget[];
  byPair: Map<string, ValidatedBudgetTarget>;
}

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeDecimal(value: ExactDecimal): ExactDecimal {
  if (value.coeff === 0n) {
    return { coeff: 0n, exp10: 0 };
  }
  const digits = value.coeff.toString();
  const trimmed = digits.replace(/0+$/, "");
  const removedZeros = digits.length - trimmed.length;
  return {
    coeff: removedZeros > 0 ? BigInt(trimmed) : value.coeff,
    exp10: value.exp10 + removedZeros,
  };
}

function decimalFromNonNegativeNumber(value: number): ExactDecimal {
  if (value === 0) {
    return { coeff: 0n, exp10: 0 };
  }
  const match = DECIMAL_NUMBER_PATTERN.exec(String(value));
  if (match === null) {
    throw new UsageError("Invalid numeric value in budget calculation.");
  }
  const intPart = match[1];
  const fracPart = match[2] ?? "";
  const expText = match[3];
  if (intPart === undefined) {
    throw new UsageError("Invalid numeric value in budget calculation.");
  }
  const expPart = expText !== undefined ? Number.parseInt(expText, 10) : 0;
  return normalizeDecimal({
    coeff: BigInt(intPart + fracPart),
    exp10: expPart - fracPart.length,
  });
}

function decimalMul(a: ExactDecimal, b: ExactDecimal): ExactDecimal {
  if (a.coeff === 0n || b.coeff === 0n) {
    return { coeff: 0n, exp10: 0 };
  }
  return normalizeDecimal({
    coeff: a.coeff * b.coeff,
    exp10: a.exp10 + b.exp10,
  });
}

function decimalDivPow10(value: ExactDecimal, power: number): ExactDecimal {
  if (value.coeff === 0n) {
    return { coeff: 0n, exp10: 0 };
  }
  return {
    coeff: value.coeff,
    exp10: value.exp10 - power,
  };
}

function decimalAdd(a: ExactDecimal, b: ExactDecimal): ExactDecimal {
  if (a.coeff === 0n) {
    return b;
  }
  if (b.coeff === 0n) {
    return a;
  }
  if (a.exp10 === b.exp10) {
    return normalizeDecimal({ coeff: a.coeff + b.coeff, exp10: a.exp10 });
  }
  if (a.exp10 > b.exp10) {
    const scale = 10n ** BigInt(a.exp10 - b.exp10);
    return normalizeDecimal({ coeff: a.coeff * scale + b.coeff, exp10: b.exp10 });
  }
  const scale = 10n ** BigInt(b.exp10 - a.exp10);
  return normalizeDecimal({ coeff: a.coeff + b.coeff * scale, exp10: a.exp10 });
}

function decimalCompare(a: ExactDecimal, b: ExactDecimal): -1 | 0 | 1 {
  const left = normalizeDecimal(a);
  const right = normalizeDecimal(b);
  if (left.coeff === 0n && right.coeff === 0n) {
    return 0;
  }
  if (left.coeff === 0n) {
    return -1;
  }
  if (right.coeff === 0n) {
    return 1;
  }
  const leftOrder = left.coeff.toString().length + left.exp10;
  const rightOrder = right.coeff.toString().length + right.exp10;
  if (leftOrder !== rightOrder) {
    return leftOrder < rightOrder ? -1 : 1;
  }
  const minExp = Math.min(left.exp10, right.exp10);
  const leftScaled =
    left.exp10 > minExp ? left.coeff * 10n ** BigInt(left.exp10 - minExp) : left.coeff;
  const rightScaled =
    right.exp10 > minExp ? right.coeff * 10n ** BigInt(right.exp10 - minExp) : right.coeff;
  if (leftScaled < rightScaled) {
    return -1;
  }
  if (leftScaled > rightScaled) {
    return 1;
  }
  return 0;
}

function decimalToFiniteNumber(value: ExactDecimal, label: string): number {
  const normalized = normalizeDecimal(value);
  if (normalized.coeff === 0n) {
    return 0;
  }
  const numeric = Number(`${normalized.coeff.toString()}e${normalized.exp10}`);
  if (!Number.isFinite(numeric)) {
    throw new UsageError(`${label} exceeded finite numeric range.`);
  }
  return numeric === 0 ? 0 : numeric;
}

function validateLabel(
  entry: Record<string, unknown>,
  field: "platform" | "model",
  label: string
): string {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "string") {
    throw new UsageError(`${label}: "${field}" must be a non-empty string.`);
  }
  if (CONTROL_CHAR_PATTERN.test(raw)) {
    throw new UsageError(`${label}: "${field}" must not contain control characters.`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UsageError(`${label}: "${field}" must be a non-empty string.`);
  }
  return trimmed;
}

function validatePositiveSafeInt(
  entry: Record<string, unknown>,
  field: string,
  label: string
): number {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw <= 0) {
    throw new UsageError(`${label}: "${field}" must be a positive safe integer.`);
  }
  return raw;
}

function validateNonNegativeSafeInt(
  entry: Record<string, unknown>,
  field: string,
  label: string
): number {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "number" || !Number.isSafeInteger(raw) || raw < 0) {
    throw new UsageError(`${label}: "${field}" must be a non-negative safe integer.`);
  }
  return raw === 0 ? 0 : raw;
}

function validatePositiveFiniteNumber(
  entry: Record<string, unknown>,
  field: string,
  label: string
): number {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw <= 0) {
    throw new UsageError(`${label}: "${field}" must be a finite positive number.`);
  }
  return raw;
}

function validateNonNegativeFiniteNumber(
  entry: Record<string, unknown>,
  field: string,
  label: string
): number {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    throw new UsageError(`${label}: "${field}" must be a finite non-negative number.`);
  }
  return raw === 0 ? 0 : raw;
}

function parseBudgetConfig(budgetJson: string): ValidatedBudgetConfig {
  if (typeof budgetJson !== "string") {
    throw new UsageError("Budget JSON must be a string.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(budgetJson);
  } catch {
    // Avoid surfacing raw JSON.parse errors so budget text fragments are not echoed.
    throw new UsageError("Budget JSON is not valid JSON.");
  }

  if (!isPlainObject(parsed)) {
    throw new UsageError("Budget JSON must be a JSON object.");
  }

  for (const key of Object.keys(parsed)) {
    if (!ALLOWED_BUDGET_KEYS.has(key)) {
      throw new UsageError("Budget JSON contains an unsupported property.");
    }
  }

  const maxRequests = validatePositiveSafeInt(parsed, "maxRequests", "Budget JSON");
  const maxEstimatedUsd = validatePositiveFiniteNumber(
    parsed,
    "maxEstimatedUsd",
    "Budget JSON"
  );

  const rawTargets = hasOwn(parsed, "targets") ? parsed.targets : undefined;
  if (!Array.isArray(rawTargets) || rawTargets.length === 0) {
    throw new UsageError('Budget JSON: "targets" must be a non-empty array.');
  }

  const entries: ValidatedBudgetTarget[] = [];
  const byPair = new Map<string, ValidatedBudgetTarget>();

  for (let i = 0; i < rawTargets.length; i++) {
    const entry: unknown = rawTargets[i];
    const rowLabel = `Budget target ${i + 1}`;
    if (!isPlainObject(entry)) {
      throw new UsageError(`${rowLabel} must be a JSON object.`);
    }

    for (const key of Object.keys(entry)) {
      if (!ALLOWED_BUDGET_TARGET_KEYS.has(key)) {
        throw new UsageError(`${rowLabel}: contains an unsupported property.`);
      }
    }

    const platform = validateLabel(entry, "platform", rowLabel);
    const model = validateLabel(entry, "model", rowLabel);
    const pairKey = JSON.stringify([platform, model]);
    if (byPair.has(pairKey)) {
      throw new UsageError(`${rowLabel}: duplicate (platform, model) budget entry.`);
    }

    const inputTokensPerRequest = validatePositiveSafeInt(
      entry,
      "inputTokensPerRequest",
      rowLabel
    );
    const outputTokensPerRequest = validatePositiveSafeInt(
      entry,
      "outputTokensPerRequest",
      rowLabel
    );
    const searchUnitsPerRequest = validateNonNegativeSafeInt(
      entry,
      "searchUnitsPerRequest",
      rowLabel
    );
    const searchUsdPerThousand = validateNonNegativeFiniteNumber(
      entry,
      "searchUsdPerThousand",
      rowLabel
    );

    const validated: ValidatedBudgetTarget = {
      index: i,
      pairKey,
      inputTokensPerRequest,
      outputTokensPerRequest,
      searchUnitsPerRequest,
      searchUsdPerThousand,
    };
    entries.push(validated);
    byPair.set(pairKey, validated);
  }

  return {
    maxRequests,
    maxEstimatedUsd,
    entries,
    byPair,
  };
}

function extractPricedTargets(
  previewTargets: ReturnType<typeof previewMatrix>["targets"],
  targetsJson: string
): PricedMatrixTarget[] {
  let rawParsed: unknown;
  try {
    rawParsed = JSON.parse(targetsJson);
  } catch {
    throw new UsageError("Targets JSON is not valid JSON.");
  }

  if (!Array.isArray(rawParsed) || rawParsed.length !== previewTargets.length) {
    throw new UsageError("Targets JSON must be a non-empty JSON array.");
  }

  const pricedTargets: PricedMatrixTarget[] = [];

  for (let i = 0; i < previewTargets.length; i++) {
    const previewTarget = previewTargets[i];
    const rawTarget: unknown = rawParsed[i];
    const targetLabel = `Target ${i + 1}`;
    if (previewTarget === undefined || !isPlainObject(rawTarget)) {
      throw new UsageError(`${targetLabel} must be a JSON object.`);
    }

    // Budgeting requires explicit provider targets with token prices; do not silently default missing costs.
    if (previewTarget.provider === undefined) {
      throw new UsageError(
        `${targetLabel}: budgeting requires an explicit "provider" target with token prices.`
      );
    }

    const rawInputPrice = hasOwn(rawTarget, "inputUsdPerMillion")
      ? rawTarget.inputUsdPerMillion
      : undefined;
    const rawOutputPrice = hasOwn(rawTarget, "outputUsdPerMillion")
      ? rawTarget.outputUsdPerMillion
      : undefined;
    if (
      typeof rawInputPrice !== "number" ||
      !Number.isFinite(rawInputPrice) ||
      rawInputPrice < 0 ||
      typeof rawOutputPrice !== "number" ||
      !Number.isFinite(rawOutputPrice) ||
      rawOutputPrice < 0
    ) {
      throw new UsageError(
        `${targetLabel}: budgeting requires "inputUsdPerMillion" and "outputUsdPerMillion" in targets JSON.`
      );
    }

    pricedTargets.push({
      platform: previewTarget.platform,
      model: previewTarget.model,
      pairKey: JSON.stringify([previewTarget.platform, previewTarget.model]),
      requests: previewTarget.requests,
      search: previewTarget.search === true,
      inputUsdPerMillion: rawInputPrice === 0 ? 0 : rawInputPrice,
      outputUsdPerMillion: rawOutputPrice === 0 ? 0 : rawOutputPrice,
    });
  }

  return pricedTargets;
}

export function estimateMatrixBudget(
  csv: string,
  targetsJson: string,
  budgetJson: string
): MatrixBudgetReport {
  const preview = previewMatrix(csv, targetsJson);
  const pricedTargets = extractPricedTargets(preview.targets, targetsJson);
  const budget = parseBudgetConfig(budgetJson);

  const targetPairSet = new Set(pricedTargets.map((target) => target.pairKey));
  for (const entry of budget.entries) {
    if (!targetPairSet.has(entry.pairKey)) {
      throw new UsageError(
        `Budget target ${entry.index + 1}: does not match any target in targets JSON.`
      );
    }
  }

  let totalEstimatedDec: ExactDecimal = { coeff: 0n, exp10: 0 };
  const targetReports: MatrixBudgetTargetReport[] = [];

  for (let i = 0; i < pricedTargets.length; i++) {
    const target = pricedTargets[i];
    if (target === undefined) {
      continue;
    }
    const targetLabel = `Target ${i + 1}`;
    const budgetRow = budget.byPair.get(target.pairKey);
    if (budgetRow === undefined) {
      throw new UsageError(`${targetLabel}: missing matching entry in budget JSON.`);
    }

    if (!target.search) {
      if (budgetRow.searchUnitsPerRequest !== 0 || budgetRow.searchUsdPerThousand !== 0) {
        throw new UsageError(
          `${targetLabel}: "searchUnitsPerRequest" and "searchUsdPerThousand" must both be 0 when search is disabled.`
        );
      }
    } else if (budgetRow.searchUnitsPerRequest < 1) {
      throw new UsageError(
        `${targetLabel}: "searchUnitsPerRequest" must be at least 1 when search is enabled.`
      );
    }

    // Use exact BigInt decimal arithmetic to avoid binary floating-point drift (e.g. $1.14 boundary) and never round down before limit checks.
    const reqDec = decimalFromNonNegativeNumber(target.requests);
    const inputUsdDec = decimalDivPow10(
      decimalMul(
        decimalMul(reqDec, decimalFromNonNegativeNumber(budgetRow.inputTokensPerRequest)),
        decimalFromNonNegativeNumber(target.inputUsdPerMillion)
      ),
      6
    );
    const outputUsdDec = decimalDivPow10(
      decimalMul(
        decimalMul(reqDec, decimalFromNonNegativeNumber(budgetRow.outputTokensPerRequest)),
        decimalFromNonNegativeNumber(target.outputUsdPerMillion)
      ),
      6
    );
    const searchUsdDec = decimalDivPow10(
      decimalMul(
        decimalMul(reqDec, decimalFromNonNegativeNumber(budgetRow.searchUnitsPerRequest)),
        decimalFromNonNegativeNumber(budgetRow.searchUsdPerThousand)
      ),
      3
    );
    const targetEstimatedDec = decimalAdd(decimalAdd(inputUsdDec, outputUsdDec), searchUsdDec);
    totalEstimatedDec = decimalAdd(totalEstimatedDec, targetEstimatedDec);

    targetReports.push({
      platform: target.platform,
      model: target.model,
      requests: target.requests,
      inputUsd: decimalToFiniteNumber(inputUsdDec, `${targetLabel} inputUsd`),
      outputUsd: decimalToFiniteNumber(outputUsdDec, `${targetLabel} outputUsd`),
      searchUsd: decimalToFiniteNumber(searchUsdDec, `${targetLabel} searchUsd`),
      estimatedUsd: decimalToFiniteNumber(targetEstimatedDec, `${targetLabel} estimatedUsd`),
    });
  }

  const totalRequests = preview.total;
  if (!Number.isSafeInteger(totalRequests) || totalRequests < 0) {
    throw new UsageError("Total request count exceeded safe integer range.");
  }

  const estimatedUsd = decimalToFiniteNumber(totalEstimatedDec, "Estimated total USD");
  const maxEstimatedDec = decimalFromNonNegativeNumber(budget.maxEstimatedUsd);
  const withinBudget =
    totalRequests <= budget.maxRequests &&
    decimalCompare(totalEstimatedDec, maxEstimatedDec) <= 0;

  return {
    totalRequests,
    estimatedUsd,
    maxRequests: budget.maxRequests,
    maxEstimatedUsd: budget.maxEstimatedUsd,
    withinBudget,
    targets: targetReports,
  };
}
