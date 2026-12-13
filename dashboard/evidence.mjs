import { readFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";
import { measureRuns } from "../dist/measure.js";
import { parseRuns, serializeRuns } from "../dist/runs.js";
import { UsageError } from "../dist/types.js";

const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f-\u009f]/;
const CONTROL_CHAR_GLOBAL_RE = /[\u0000-\u001f\u007f-\u009f]/g;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const BASE_METRIC_KEYS = [
  "mention",
  "recommendation",
  "wrongRecommendation",
  "officialCitation",
  "accuracy",
  "coverage",
];
const SOURCES_REQUIRED_COLUMNS = [
  "run_id",
  "prompt_id",
  "destination",
  "domain",
  "cited",
];
const AUDIT_CHECK_STATUSES = new Set(["pass", "warn", "fail", "info"]);
const HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isNonNegativeInt(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year, month) {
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

function validateEditorialDate(raw, context) {
  if (typeof raw !== "string" || CONTROL_CHAR_RE.test(raw)) {
    throw new UsageError(`${context}: "date" must be a YYYY-MM-DD string.`);
  }
  const match = ISO_DATE_RE.exec(raw);
  if (!match) {
    throw new UsageError(
      `${context}: invalid "date" "${raw}"; expected YYYY-MM-DD.`
    );
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
    throw new UsageError(
      `${context}: "date" "${raw}" is not a valid calendar date.`
    );
  }
  return raw;
}

function validateLabel(raw, context) {
  if (typeof raw !== "string" || CONTROL_CHAR_RE.test(raw)) {
    throw new UsageError(`${context}: "label" must be a non-empty string.`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UsageError(`${context}: "label" must not be empty.`);
  }
  return trimmed;
}

function validateFilePath(raw, fieldName, context) {
  if (typeof raw !== "string" || CONTROL_CHAR_RE.test(raw)) {
    throw new UsageError(
      `${context}: "${fieldName}" must be a non-empty file path string.`
    );
  }
  if (raw.trim().length === 0) {
    throw new UsageError(`${context}: "${fieldName}" must not be empty.`);
  }
  return raw;
}

async function readUtf8File(filePath, description) {
  try {
    return await readFile(filePath, "utf8");
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err && typeof err.code === "string"
        ? ` (${err.code})`
        : "";
    throw new UsageError(`Failed to read ${description}${code}.`);
  }
}

function rowCell(row, key) {
  if (!hasOwn(row, key)) {
    return "";
  }
  const value = row[key];
  if (typeof value !== "string") {
    return "";
  }
  return key === "prompt_text" ? value : value.trim();
}

function extractSingleValue(rows, field, roundLabel, mismatchMessage) {
  const values = new Set();
  for (const row of rows) {
    const val = rowCell(row, field);
    if (val.length === 0) {
      throw new UsageError(
        `Round "${roundLabel}" has an empty "${field}" value.`
      );
    }
    values.add(val);
  }
  if (values.size !== 1) {
    const sorted = Array.from(values).sort(compareStrings);
    throw new UsageError(
      mismatchMessage
        ? `Round "${roundLabel}": ${mismatchMessage} (${sorted.join(", ")}).`
        : `Round "${roundLabel}" must contain exactly one "${field}", found ${sorted.join(", ")}.`
    );
  }
  return Array.from(values)[0];
}

function formatModelId(platform, model) {
  return `${platform}/${model}`;
}

function toPublicMetric(metric) {
  return {
    numerator: metric.numerator,
    denominator: metric.denominator,
    rate: metric.rate,
  };
}

function computeRecognitionMetric(rows) {
  let numerator = 0;
  let denominator = 0;
  const unknownIds = [];

  for (const row of rows) {
    if (rowCell(row, "run_status") !== "valid") {
      continue;
    }
    if (rowCell(row, "prompt_type") !== "brand") {
      continue;
    }
    denominator += 1;
    const mentioned = rowCell(row, "brand_mentioned").toLowerCase();
    if (mentioned === "yes") {
      numerator += 1;
    } else if (mentioned === "unknown") {
      unknownIds.push(rowCell(row, "run_id"));
    }
  }

  return {
    numerator,
    denominator,
    rate: denominator > 0 ? numerator / denominator : null,
    unknownIds,
  };
}

function computeSearchMetric(rows) {
  let numerator = 0;
  let denominator = 0;
  const unknownIds = [];

  for (const row of rows) {
    if (rowCell(row, "run_status") !== "valid") {
      continue;
    }
    denominator += 1;
    const triggered = rowCell(row, "search_or_ai_triggered").toLowerCase();
    if (triggered === "yes") {
      numerator += 1;
    } else if (triggered === "" || triggered === "unknown") {
      unknownIds.push(rowCell(row, "run_id"));
    }
  }

  return {
    numerator,
    denominator,
    rate: denominator > 0 ? numerator / denominator : null,
    unknownIds,
  };
}

function buildMetricsBundle(summary, rows) {
  const recognition = computeRecognitionMetric(rows);
  const search = computeSearchMetric(rows);
  const metrics = {};

  for (const key of BASE_METRIC_KEYS) {
    metrics[key] = toPublicMetric(summary.metrics[key]);
  }
  metrics.recognition = toPublicMetric(recognition);
  metrics.search = toPublicMetric(search);

  return { metrics, recognition, search };
}

function computeRateDeltaPp(currMetric, prevMetric) {
  if (currMetric.rate === null || prevMetric.rate === null) {
    return null;
  }
  // Use common-denominator integer arithmetic to match measureRuns and avoid binary float drift.
  const denomProduct = currMetric.denominator * prevMetric.denominator;
  const crossCurr = currMetric.numerator * prevMetric.denominator;
  const crossPrev = prevMetric.numerator * currMetric.denominator;
  const diffNum = crossCurr - crossPrev;
  const scaledDiff = diffNum * 100;
  if (
    Number.isSafeInteger(denomProduct) &&
    Number.isSafeInteger(crossCurr) &&
    Number.isSafeInteger(crossPrev) &&
    Number.isSafeInteger(scaledDiff)
  ) {
    return diffNum === 0 ? 0 : scaledDiff / denomProduct;
  }
  const diff = (currMetric.rate - prevMetric.rate) * 100;
  return diff === 0 ? 0 : diff;
}

function buildPromptSummaries(rows) {
  const byPromptId = new Map();

  for (const row of rows) {
    const id = rowCell(row, "prompt_id");
    let entry = byPromptId.get(id);
    if (!entry) {
      entry = {
        id,
        text: rowCell(row, "prompt_text"),
        type: rowCell(row, "prompt_type"),
        valid: 0,
        mentioned: 0,
        recommended: 0,
        cited: 0,
      };
      byPromptId.set(id, entry);
    }

    if (rowCell(row, "run_status") !== "valid") {
      continue;
    }

    entry.valid += 1;
    if (rowCell(row, "brand_mentioned").toLowerCase() === "yes") {
      entry.mentioned += 1;
    }
    if (rowCell(row, "explicitly_recommended").toLowerCase() === "yes") {
      entry.recommended += 1;
    }
    if (rowCell(row, "official_site_cited").toLowerCase() === "yes") {
      entry.cited += 1;
    }
  }

  return Array.from(byPromptId.values());
}

function parseHttpHostname(rawUrl) {
  if (typeof rawUrl !== "string" || CONTROL_CHAR_RE.test(rawUrl)) {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return null;
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.hostname.length === 0
  ) {
    return null;
  }
  return parsed.hostname.toLowerCase();
}

function normalizeHostFallback(rawDomain) {
  if (typeof rawDomain !== "string" || CONTROL_CHAR_RE.test(rawDomain)) {
    return null;
  }
  const trimmed = rawDomain.trim().toLowerCase();
  if (trimmed.length === 0 || /\s/.test(trimmed)) {
    return null;
  }
  if (trimmed.includes("://")) {
    return parseHttpHostname(trimmed);
  }
  const stripped = trimmed.split(/[/?#]/, 1)[0] ?? "";
  if (stripped.includes("@") || stripped.includes(":")) {
    return null;
  }
  return HOSTNAME_RE.test(stripped) ? stripped : null;
}

function sortDomainCounts(domainCounts) {
  return Array.from(domainCounts.entries())
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => {
      if (b.count !== a.count) {
        return b.count - a.count;
      }
      return compareStrings(a.domain, b.domain);
    });
}

function summarizeRawCitations(rows, roundLabel) {
  const domainCounts = new Map();
  const distinctDestinations = new Set();
  let citations = 0;

  for (const row of rows) {
    if (rowCell(row, "run_status") !== "valid") {
      continue;
    }
    const rawCell = rowCell(row, "citation_urls");
    if (rawCell.length === 0) {
      continue;
    }

    const parts = rawCell.split("|");
    for (const part of parts) {
      const token = part.trim();
      if (token.length === 0 || token.toUpperCase() === "N/A") {
        continue;
      }
      const host = parseHttpHostname(token);
      if (host === null) {
        throw new UsageError(
          `Round "${roundLabel}" has an invalid URL in citation_urls on run "${rowCell(row, "run_id")}".`
        );
      }
      citations += 1;
      distinctDestinations.add(token);
      domainCounts.set(host, (domainCounts.get(host) ?? 0) + 1);
    }
  }

  return {
    domains: sortDomainCounts(domainCounts),
    citations,
    distinctUrls: distinctDestinations.size,
  };
}

function summarizeResolvedSources(sourcesCsv, rows, roundLabel) {
  const stripped = sourcesCsv.startsWith("\uFEFF")
    ? sourcesCsv.slice(1)
    : sourcesCsv;
  if (stripped.trim().length === 0) {
    throw new UsageError(`Round "${roundLabel}": sources CSV is empty.`);
  }

  let parsedRaw;
  try {
    parsedRaw = parse(stripped, {
      bom: true,
      skip_empty_lines: true,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new UsageError(
      `Round "${roundLabel}": invalid sources CSV syntax: ${msg}`
    );
  }

  if (!Array.isArray(parsedRaw) || parsedRaw.length === 0) {
    throw new UsageError(`Round "${roundLabel}": sources CSV is empty.`);
  }

  const headerRecord = parsedRaw[0];
  if (!Array.isArray(headerRecord) || headerRecord.length === 0) {
    throw new UsageError(
      `Round "${roundLabel}": sources CSV header row is missing.`
    );
  }

  const headerIndex = new Map();
  for (let i = 0; i < headerRecord.length; i++) {
    const rawHeader = headerRecord[i];
    if (typeof rawHeader !== "string" || rawHeader.trim().length === 0) {
      throw new UsageError(
        `Round "${roundLabel}": sources CSV header contains an empty column name.`
      );
    }
    const header = rawHeader.trim();
    if (headerIndex.has(header)) {
      throw new UsageError(
        `Round "${roundLabel}": duplicate sources CSV header column "${header}".`
      );
    }
    headerIndex.set(header, i);
  }

  const missingCols = SOURCES_REQUIRED_COLUMNS.filter(
    (col) => !headerIndex.has(col)
  );
  if (missingCols.length > 0) {
    throw new UsageError(
      `Round "${roundLabel}": sources CSV is missing required column(s): ${missingCols.join(", ")}.`
    );
  }

  const runsById = new Map();
  for (const row of rows) {
    runsById.set(rowCell(row, "run_id"), {
      promptId: rowCell(row, "prompt_id"),
      valid: rowCell(row, "run_status") === "valid",
    });
  }

  const runIdIdx = headerIndex.get("run_id");
  const promptIdIdx = headerIndex.get("prompt_id");
  const destIdx = headerIndex.get("destination");
  const domainIdx = headerIndex.get("domain");
  const citedIdx = headerIndex.get("cited");

  const domainCounts = new Map();
  const distinctDestinations = new Set();
  let citations = 0;

  for (let i = 1; i < parsedRaw.length; i++) {
    const record = parsedRaw[i];
    const rowLabel = `Round "${roundLabel}" sources row ${i + 1}`;
    if (!Array.isArray(record) || record.length !== headerRecord.length) {
      throw new UsageError(
        `${rowLabel}: column count does not match header count (${headerRecord.length}).`
      );
    }

    const runId = String(record[runIdIdx] ?? "").trim();
    const promptId = String(record[promptIdIdx] ?? "").trim();
    const destination = String(record[destIdx] ?? "").trim();
    const rawDomain = String(record[domainIdx] ?? "").trim();
    const rawCited = String(record[citedIdx] ?? "").trim();

    if (runId.length === 0) {
      throw new UsageError(`${rowLabel}: "run_id" must not be empty.`);
    }

    const citedLower = rawCited.toLowerCase();
    if (citedLower !== "true" && citedLower !== "false") {
      throw new UsageError(
        `${rowLabel}: "cited" must be True or False, got "${rawCited}".`
      );
    }

    const matchedRun = runsById.get(runId);
    if (!matchedRun) {
      continue;
    }

    if (promptId.length > 0 && promptId !== matchedRun.promptId) {
      throw new UsageError(
        `${rowLabel}: "prompt_id" "${promptId}" does not match run "${runId}" ("${matchedRun.promptId}").`
      );
    }

    // Only count cited rows belonging to valid runs in this round.
    if (citedLower !== "true" || !matchedRun.valid) {
      continue;
    }

    if (CONTROL_CHAR_RE.test(destination)) {
      throw new UsageError(
        `${rowLabel}: "destination" contains invalid control characters.`
      );
    }

    let host;
    if (destination.length > 0) {
      host = parseHttpHostname(destination);
      if (host === null) {
        throw new UsageError(
          `${rowLabel}: cited row has an invalid http(s) "destination" URL.`
        );
      }
    } else {
      host = normalizeHostFallback(rawDomain);
      if (host === null) {
        throw new UsageError(
          `${rowLabel}: cited row must have a valid http(s) destination or domain.`
        );
      }
    }

    // Keep repeated citation occurrences while deduplicating exact destination URLs internally.
    citations += 1;
    if (destination.length > 0) {
      distinctDestinations.add(destination);
    }
    domainCounts.set(host, (domainCounts.get(host) ?? 0) + 1);
  }

  return {
    domains: sortDomainCounts(domainCounts),
    citations,
    distinctUrls: distinctDestinations.size,
  };
}

function buildModelBreakdown(rows) {
  const buckets = new Map();

  for (const row of rows) {
    const platform = rowCell(row, "platform");
    const model = rowCell(row, "model");
    const key = JSON.stringify([platform, model]);
    const existing = buckets.get(key);
    if (existing) {
      existing.rows.push(row);
    } else {
      buckets.set(key, { platform, model, rows: [row] });
    }
  }

  const ordered = Array.from(buckets.values()).sort((a, b) => {
    const platformCmp = compareStrings(a.platform, b.platform);
    return platformCmp !== 0 ? platformCmp : compareStrings(a.model, b.model);
  });

  const models = [];
  const breakdown = [];

  for (const entry of ordered) {
    const modelId = formatModelId(entry.platform, entry.model);
    const modelCsv = serializeRuns(entry.rows);
    const modelReport = measureRuns(modelCsv);
    const { metrics } = buildMetricsBundle(modelReport.current, entry.rows);

    models.push(modelId);
    breakdown.push({
      model: modelId,
      valid: modelReport.current.statuses.valid,
      metrics,
    });
  }

  return { models, breakdown };
}

function appendUniqueWarning(warnings, message) {
  if (!warnings.includes(message)) {
    warnings.push(message);
  }
}

export async function loadRounds(roundConfigs) {
  if (!Array.isArray(roundConfigs)) {
    throw new UsageError("roundConfigs must be an array.");
  }
  if (roundConfigs.length === 0) {
    return [];
  }

  const validated = roundConfigs.map((cfg, index) => {
    const context = `Round config #${index + 1}`;
    if (!isPlainObject(cfg)) {
      throw new UsageError(`${context} must be an object.`);
    }
    const label = validateLabel(cfg.label, context);
    const date = validateEditorialDate(cfg.date, context);
    const csv = validateFilePath(cfg.csv, "csv", context);
    let sources;
    if (cfg.sources !== undefined) {
      sources = validateFilePath(cfg.sources, "sources", context);
    }
    return { index, label, date, csv, sources };
  });

  // Sort oldest first by editorial YYYY-MM-DD while preserving config order on ties.
  validated.sort((a, b) => {
    const dateCmp = compareStrings(a.date, b.date);
    return dateCmp !== 0 ? dateCmp : a.index - b.index;
  });

  const loaded = [];
  for (const cfg of validated) {
    const csvText = await readUtf8File(cfg.csv, `round "${cfg.label}" CSV`);
    const rows = parseRuns(csvText, "reviewed");
    const campaign = extractSingleValue(rows, "campaign_id", cfg.label);
    const version = extractSingleValue(rows, "prompt_set_version", cfg.label);
    const surface = extractSingleValue(
      rows,
      "product_surface",
      cfg.label,
      "mixed product_surface values are not allowed in a single round"
    );

    const sourcesText =
      cfg.sources !== undefined
        ? await readUtf8File(cfg.sources, `round "${cfg.label}" sources CSV`)
        : undefined;

    loaded.push({
      cfg,
      csvText,
      rows,
      campaign,
      version,
      surface,
      sourcesText,
    });
  }

  const rounds = [];
  let prevEntry = null;
  let prevExtras = null;

  for (let i = 0; i < loaded.length; i++) {
    const entry = loaded[i];
    const report =
      prevEntry === null
        ? measureRuns(entry.csvText)
        : measureRuns(entry.csvText, prevEntry.csvText);

    const { metrics, recognition, search } = buildMetricsBundle(
      report.current,
      entry.rows
    );
    const warnings = [...report.warnings];

    if (search.unknownIds.length > 0) {
      appendUniqueWarning(
        warnings,
        `Current search has ${search.unknownIds.length} unknown judgment(s) (${search.unknownIds.join(", ")}); retained in denominator and excluded from positives.`
      );
    }
    if (prevExtras !== null && prevExtras.search.unknownIds.length > 0) {
      appendUniqueWarning(
        warnings,
        `Baseline search has ${prevExtras.search.unknownIds.length} unknown judgment(s) (${prevExtras.search.unknownIds.join(", ")}); retained in denominator and excluded from positives.`
      );
    }

    let deltaPp = null;
    if (report.comparable === true && report.deltaPp !== null && prevExtras !== null) {
      deltaPp = {};
      for (const key of BASE_METRIC_KEYS) {
        deltaPp[key] = report.deltaPp[key];
      }

      if (
        recognition.unknownIds.length > 0 ||
        prevExtras.recognition.unknownIds.length > 0
      ) {
        deltaPp.recognition = null;
        appendUniqueWarning(
          warnings,
          `Delta for recognition is suppressed because unknown judgments exist (baseline: ${prevExtras.recognition.unknownIds.length}, current: ${recognition.unknownIds.length}).`
        );
      } else {
        deltaPp.recognition = computeRateDeltaPp(
          recognition,
          prevExtras.recognition
        );
      }

      if (
        search.unknownIds.length > 0 ||
        prevExtras.search.unknownIds.length > 0
      ) {
        deltaPp.search = null;
        appendUniqueWarning(
          warnings,
          `Delta for search is suppressed because unknown judgments exist (baseline: ${prevExtras.search.unknownIds.length}, current: ${search.unknownIds.length}).`
        );
      } else {
        deltaPp.search = computeRateDeltaPp(search, prevExtras.search);
      }
    }

    const citationSummary =
      entry.sourcesText !== undefined
        ? summarizeResolvedSources(
            entry.sourcesText,
            entry.rows,
            entry.cfg.label
          )
        : summarizeRawCitations(entry.rows, entry.cfg.label);

    const { models, breakdown } = buildModelBreakdown(entry.rows);

    rounds.push({
      date: entry.cfg.date,
      label: entry.cfg.label,
      campaign: entry.campaign,
      version: entry.version,
      models,
      surface: entry.surface,
      total: report.current.total,
      valid: report.current.statuses.valid,
      comparable: report.comparable,
      deltaPp,
      warnings,
      metrics,
      prompts: buildPromptSummaries(entry.rows),
      domains: citationSummary.domains,
      citations: citationSummary.citations,
      distinctUrls: citationSummary.distinctUrls,
      breakdown,
    });

    prevEntry = entry;
    prevExtras = { recognition, search };
  }

  return rounds;
}

function sanitizeAuditPageUrl(rawUrl, allowNonHttp, context) {
  if (typeof rawUrl !== "string") {
    throw new UsageError(`${context}: page "url" must be a string.`);
  }
  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    throw new UsageError(`${context}: page "url" must not be empty.`);
  }

  if (!CONTROL_CHAR_RE.test(trimmed) && !/\s/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const isHttp =
        parsed.protocol === "http:" || parsed.protocol === "https:";
      if ((isHttp && parsed.hostname.length > 0) || allowNonHttp) {
        parsed.username = "";
        parsed.password = "";
        parsed.search = "";
        parsed.hash = "";
        return parsed.href;
      }
    } catch {
      // Fall through to validation or fallback sanitization for failed items.
    }
  }

  if (!allowNonHttp) {
    throw new UsageError(
      `${context}: succeeded audit page has an invalid http(s) URL.`
    );
  }

  // Failed batch items may record malformed URLs; strip fragments, queries, credentials, and control chars.
  let cleaned = trimmed.replace(CONTROL_CHAR_GLOBAL_RE, "");
  const hashIdx = cleaned.indexOf("#");
  if (hashIdx !== -1) {
    cleaned = cleaned.slice(0, hashIdx);
  }
  const queryIdx = cleaned.indexOf("?");
  if (queryIdx !== -1) {
    cleaned = cleaned.slice(0, queryIdx);
  }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)) {
    cleaned = cleaned.replace(/^([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^/?#]*@/, "$1");
  } else {
    cleaned = cleaned.replace(/^[^/?#]*@/, "");
  }
  cleaned = cleaned.trim();
  return cleaned.length > 0 ? cleaned : "(invalid url)";
}

function parseAuditChecks(rawReport, context) {
  if (!isPlainObject(rawReport)) {
    throw new UsageError(`${context}: "report" must be an object.`);
  }
  if (!Array.isArray(rawReport.checks)) {
    throw new UsageError(`${context}: "report.checks" must be an array.`);
  }

  const counts = { pass: 0, warn: 0, fail: 0, info: 0 };
  const findings = [];

  for (let i = 0; i < rawReport.checks.length; i++) {
    const check = rawReport.checks[i];
    const checkCtx = `${context} check #${i + 1}`;
    if (!isPlainObject(check)) {
      throw new UsageError(`${checkCtx}: check must be an object.`);
    }
    if (typeof check.id !== "string" || check.id.trim().length === 0) {
      throw new UsageError(`${checkCtx}: "id" must be a non-empty string.`);
    }
    if (
      typeof check.status !== "string" ||
      !AUDIT_CHECK_STATUSES.has(check.status)
    ) {
      throw new UsageError(
        `${checkCtx}: invalid check status "${String(check.status)}".`
      );
    }
    if (typeof check.title !== "string") {
      throw new UsageError(`${checkCtx}: "title" must be a string.`);
    }
    if (typeof check.suggestion !== "string") {
      throw new UsageError(`${checkCtx}: "suggestion" must be a string.`);
    }

    counts[check.status] += 1;

    if (check.status === "warn" || check.status === "fail") {
      findings.push({
        id: check.id.trim(),
        status: check.status,
        title: check.title,
        suggestion: check.suggestion,
      });
    }
  }

  if (rawReport.counts !== undefined) {
    if (!isPlainObject(rawReport.counts)) {
      throw new UsageError(`${context}: "report.counts" must be an object.`);
    }
    const rc = rawReport.counts;
    if (
      !isNonNegativeInt(rc.pass) ||
      !isNonNegativeInt(rc.warn) ||
      !isNonNegativeInt(rc.fail) ||
      !isNonNegativeInt(rc.info) ||
      (rc.total !== undefined && !isNonNegativeInt(rc.total))
    ) {
      throw new UsageError(
        `${context}: "report.counts" contains invalid integer counts.`
      );
    }
    if (
      rc.pass !== counts.pass ||
      rc.warn !== counts.warn ||
      rc.fail !== counts.fail ||
      rc.info !== counts.info ||
      (rc.total !== undefined && rc.total !== rawReport.checks.length)
    ) {
      throw new UsageError(
        `${context}: "report.counts" does not match check statuses.`
      );
    }
  }

  return { counts, findings };
}

function parseBatchAuditJson(jsonText, cfg) {
  const stripped = jsonText.startsWith("\uFEFF") ? jsonText.slice(1) : jsonText;
  if (stripped.trim().length === 0) {
    throw new UsageError(`Audit "${cfg.label}": JSON file is empty.`);
  }

  let parsed;
  try {
    parsed = JSON.parse(stripped);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new UsageError(`Audit "${cfg.label}": invalid JSON syntax: ${msg}`);
  }

  if (!isPlainObject(parsed)) {
    throw new UsageError(
      `Audit "${cfg.label}": batch JSON root must be an object.`
    );
  }
  if (
    parsed.schemaVersion !== undefined &&
    (typeof parsed.schemaVersion !== "string" ||
      parsed.schemaVersion.trim().length === 0)
  ) {
    throw new UsageError(
      `Audit "${cfg.label}": "schemaVersion" must be a non-empty string.`
    );
  }
  if (!Array.isArray(parsed.results)) {
    throw new UsageError(
      `Audit "${cfg.label}": batch JSON must include a "results" array.`
    );
  }

  const pages = [];
  let succeeded = 0;
  let failed = 0;
  let totalWarn = 0;
  let totalFail = 0;

  for (let i = 0; i < parsed.results.length; i++) {
    const item = parsed.results[i];
    const itemCtx = `Audit "${cfg.label}" result #${i + 1}`;
    if (!isPlainObject(item)) {
      throw new UsageError(`${itemCtx}: result entry must be an object.`);
    }

    const hasReport = item.report !== null && item.report !== undefined;
    const hasError = item.error !== null && item.error !== undefined;

    if (hasReport && hasError) {
      throw new UsageError(
        `${itemCtx}: result cannot have both "report" and "error".`
      );
    }

    if (hasReport) {
      const url = sanitizeAuditPageUrl(item.url, false, itemCtx);
      const { counts, findings } = parseAuditChecks(item.report, itemCtx);
      succeeded += 1;
      totalWarn += counts.warn;
      totalFail += counts.fail;
      pages.push({
        url,
        status: "ok",
        pass: counts.pass,
        warn: counts.warn,
        fail: counts.fail,
        info: counts.info,
        findings,
      });
    } else {
      if (typeof item.error !== "string" || item.error.trim().length === 0) {
        throw new UsageError(
          `${itemCtx}: failed result must include a non-empty "error" string.`
        );
      }
      const url = sanitizeAuditPageUrl(item.url, true, itemCtx);
      failed += 1;
      pages.push({
        url,
        status: "error",
        pass: 0,
        warn: 0,
        fail: 0,
        info: 0,
        findings: [],
      });
    }
  }

  const total = pages.length;
  if (parsed.total !== undefined) {
    if (!isNonNegativeInt(parsed.total) || parsed.total !== total) {
      throw new UsageError(
        `Audit "${cfg.label}": "total" does not match results length.`
      );
    }
  }
  if (parsed.succeeded !== undefined) {
    if (!isNonNegativeInt(parsed.succeeded) || parsed.succeeded !== succeeded) {
      throw new UsageError(
        `Audit "${cfg.label}": "succeeded" does not match succeeded results.`
      );
    }
  }
  if (parsed.failed !== undefined) {
    if (!isNonNegativeInt(parsed.failed) || parsed.failed !== failed) {
      throw new UsageError(
        `Audit "${cfg.label}": "failed" does not match failed results.`
      );
    }
  }

  return {
    date: cfg.date,
    label: cfg.label,
    total,
    succeeded,
    failed,
    warn: totalWarn,
    fail: totalFail,
    pages,
  };
}

export async function loadAudits(auditConfigs) {
  if (!Array.isArray(auditConfigs)) {
    throw new UsageError("auditConfigs must be an array.");
  }
  if (auditConfigs.length === 0) {
    return [];
  }

  const validated = auditConfigs.map((cfg, index) => {
    const context = `Audit config #${index + 1}`;
    if (!isPlainObject(cfg)) {
      throw new UsageError(`${context} must be an object.`);
    }
    const label = validateLabel(cfg.label, context);
    const date = validateEditorialDate(cfg.date, context);
    const file = validateFilePath(cfg.file, "file", context);
    return { index, label, date, file };
  });

  // Sort oldest first by editorial YYYY-MM-DD while preserving config order on ties.
  validated.sort((a, b) => {
    const dateCmp = compareStrings(a.date, b.date);
    return dateCmp !== 0 ? dateCmp : a.index - b.index;
  });

  const audits = [];
  for (const cfg of validated) {
    const jsonText = await readUtf8File(cfg.file, `audit "${cfg.label}" JSON`);
    audits.push(parseBatchAuditJson(jsonText, cfg));
  }

  return audits;
}
