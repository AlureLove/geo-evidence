import { readFile } from "node:fs/promises";
import { parse } from "csv-parse/sync";

const WINDOW_SIZES = [7, 28, 30];
const MS_PER_DAY = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const NON_NEGATIVE_INT_PATTERN = /^\d+$/;

const ANALYTICS_METRIC_KEYS = [
  "pageviews",
  "sessions",
  "aiReferrals",
  "impressions",
  "clicks",
  "signups",
  "paid",
];

const SUMMABLE_METRIC_KEYS = ["views", "clones", ...ANALYTICS_METRIC_KEYS];
const SNAPSHOT_METRIC_KEYS = ["stars", "forks", "downloads"];

const ACTIVITY_REQUIRED_COLUMNS = ["date", "activeId"];
const COMPETITOR_REQUIRED_COLUMNS = ["round", "promptId", "competitor", "recommended"];

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseStrictDate(value, label, { redactValue = false } = {}) {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a YYYY-MM-DD string.`);
  }
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error(
      redactValue
        ? `${label} must be a valid YYYY-MM-DD date.`
        : `${label} must be a valid YYYY-MM-DD date, got "${value}".`
    );
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const dt = new Date(ms);

  if (
    !Number.isFinite(ms) ||
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    throw new Error(
      redactValue
        ? `${label} is not a valid calendar date.`
        : `${label} is not a valid calendar date, got "${value}".`
    );
  }

  return value;
}

function dateStringToUtcMs(dateStr) {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  return Date.UTC(year, month - 1, day);
}

function formatUtcDate(ms) {
  const dt = new Date(ms);
  const year = String(dt.getUTCFullYear()).padStart(4, "0");
  const month = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const day = String(dt.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftUtcDate(dateStr, deltaDays) {
  return formatUtcDate(dateStringToUtcMs(dateStr) + deltaDays * MS_PER_DAY);
}

function enumerateUtcDates(startDate, count) {
  const startMs = dateStringToUtcMs(startDate);
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    dates.push(formatUtcDate(startMs + i * MS_PER_DAY));
  }
  return dates;
}

function parseOptionalPath(value, fieldName) {
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`sources.${fieldName} must be a non-empty file path string when provided.`);
  }
  return value;
}

function parseCsvNonNegativeIntOrNull(rawValue, label) {
  const trimmed = rawValue.trim();
  if (trimmed === "") {
    return null;
  }
  if (!NON_NEGATIVE_INT_PATTERN.test(trimmed)) {
    throw new Error(`${label} must be a non-negative integer or blank, got "${trimmed}".`);
  }
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    throw new Error(`${label} is out of safe integer range.`);
  }
  return parsed;
}

function parseNumberNonNegativeIntOrNull(value, label) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${label} must be a non-negative safe integer or null.`);
  }
  return value;
}

function parseCsvRecords(content, label, { redactParseMessage = false } = {}) {
  const stripped = content.startsWith("\uFEFF") ? content.slice(1) : content;
  if (stripped.trim().length === 0) {
    throw new Error(`${label}: CSV file is empty.`);
  }

  let records;
  try {
    records = parse(stripped, {
      bom: true,
      skip_empty_lines: true,
    });
  } catch (err) {
    if (redactParseMessage) {
      const code =
        err && typeof err === "object" && "code" in err && typeof err.code === "string"
          ? ` (${err.code})`
          : "";
      throw new Error(`${label}: invalid CSV syntax${code}.`);
    }
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`${label}: invalid CSV syntax (${msg}).`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new Error(`${label}: CSV file is empty.`);
  }

  const headerRow = records[0];
  if (!Array.isArray(headerRow) || headerRow.length === 0) {
    throw new Error(`${label}: CSV header row is missing.`);
  }

  const headers = [];
  const headerIndex = new Map();
  for (let i = 0; i < headerRow.length; i += 1) {
    const rawHeader = headerRow[i];
    if (typeof rawHeader !== "string" || rawHeader.trim().length === 0) {
      throw new Error(`${label}: CSV header contains an empty column name.`);
    }
    const name = rawHeader.trim();
    if (headerIndex.has(name)) {
      throw new Error(
        redactParseMessage
          ? `${label}: duplicate CSV header column.`
          : `${label}: duplicate CSV header column "${name}".`
      );
    }
    headerIndex.set(name, i);
    headers.push(name);
  }

  const rows = [];
  for (let i = 1; i < records.length; i += 1) {
    const record = records[i];
    if (!Array.isArray(record) || record.length !== headers.length) {
      throw new Error(
        `${label} row ${i + 1}: column count does not match header count (${headers.length}).`
      );
    }
    rows.push(record);
  }

  return { headers, headerIndex, rows };
}

function extractGithubData(github) {
  const days = new Map();
  const snapshots = new Map();

  if (github === null || github === undefined) {
    return { days, snapshots };
  }
  if (!isPlainObject(github)) {
    throw new Error("github must be an object or null.");
  }

  if (github.days !== undefined && github.days !== null) {
    if (!Array.isArray(github.days)) {
      throw new Error("github.days must be an array.");
    }
    for (let i = 0; i < github.days.length; i += 1) {
      const entry = github.days[i];
      if (!isPlainObject(entry)) {
        throw new Error(`github.days[${i}] must be an object.`);
      }
      const date = parseStrictDate(entry.date, `github.days[${i}].date`);
      const views = parseNumberNonNegativeIntOrNull(entry.views, `github.days[${i}].views`);
      const clones = parseNumberNonNegativeIntOrNull(entry.clones, `github.days[${i}].clones`);
      // Same-date refresh replaces; viewUniques and cloneUniques are intentionally not summed across days.
      days.set(date, { views, clones });
    }
  }

  if (github.snapshots !== undefined && github.snapshots !== null) {
    if (!Array.isArray(github.snapshots)) {
      throw new Error("github.snapshots must be an array.");
    }
    for (let i = 0; i < github.snapshots.length; i += 1) {
      const entry = github.snapshots[i];
      if (!isPlainObject(entry)) {
        throw new Error(`github.snapshots[${i}] must be an object.`);
      }
      const date = parseStrictDate(entry.date, `github.snapshots[${i}].date`);
      const stars = parseNumberNonNegativeIntOrNull(entry.stars, `github.snapshots[${i}].stars`);
      const forks = parseNumberNonNegativeIntOrNull(entry.forks, `github.snapshots[${i}].forks`);
      const downloads = parseNumberNonNegativeIntOrNull(
        entry.downloads,
        `github.snapshots[${i}].downloads`
      );
      snapshots.set(date, { stars, forks, downloads });
    }
  }

  return { days, snapshots };
}

async function loadAnalyticsCsv(filePath) {
  const content = await readFile(filePath, "utf8");
  const { headerIndex, rows } = parseCsvRecords(content, "Analytics CSV");

  if (!headerIndex.has("date")) {
    throw new Error('Analytics CSV: missing required column "date".');
  }

  const presentMetricKeys = ANALYTICS_METRIC_KEYS.filter((key) => headerIndex.has(key));
  if (presentMetricKeys.length === 0) {
    throw new Error(
      `Analytics CSV: must contain at least one recognized metric column (${ANALYTICS_METRIC_KEYS.join(", ")}).`
    );
  }

  const dateCol = headerIndex.get("date");
  const byDate = new Map();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNum = i + 2;
    const date = parseStrictDate(row[dateCol].trim(), `Analytics CSV row ${rowNum} "date"`);

    if (byDate.has(date)) {
      throw new Error(`Analytics CSV row ${rowNum}: duplicate date "${date}".`);
    }

    const entry = {
      pageviews: null,
      sessions: null,
      aiReferrals: null,
      impressions: null,
      clicks: null,
      signups: null,
      paid: null,
    };

    for (const key of presentMetricKeys) {
      const colIdx = headerIndex.get(key);
      entry[key] = parseCsvNonNegativeIntOrNull(
        row[colIdx],
        `Analytics CSV row ${rowNum} "${key}"`
      );
    }

    byDate.set(date, entry);
  }

  return byDate;
}

async function loadActivityCsv(filePath) {
  const content = await readFile(filePath, "utf8");
  const { headerIndex, rows } = parseCsvRecords(content, "Activity CSV", {
    redactParseMessage: true,
  });

  const missing = ACTIVITY_REQUIRED_COLUMNS.filter((col) => !headerIndex.has(col));
  if (missing.length > 0) {
    throw new Error(`Activity CSV: missing required column(s): ${missing.join(", ")}.`);
  }

  const dateCol = headerIndex.get("date");
  const activeIdCol = headerIndex.get("activeId");

  const observedDates = new Set();
  const idsByDate = new Map();

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNum = i + 2;
    // Redact cell values in errors so pseudonyms cannot leak even if columns are accidentally swapped.
    const date = parseStrictDate(row[dateCol].trim(), `Activity CSV row ${rowNum} "date"`, {
      redactValue: true,
    });
    const activeId = row[activeIdCol].trim();

    observedDates.add(date);
    let ids = idsByDate.get(date);
    if (!ids) {
      ids = new Set();
      idsByDate.set(date, ids);
    }
    if (activeId.length > 0) {
      ids.add(activeId);
    }
  }

  return { observedDates, idsByDate };
}

async function loadCompetitorsCsv(filePath) {
  const content = await readFile(filePath, "utf8");
  const { headerIndex, rows } = parseCsvRecords(content, "Competitors CSV");

  const missing = COMPETITOR_REQUIRED_COLUMNS.filter((col) => !headerIndex.has(col));
  if (missing.length > 0) {
    throw new Error(`Competitors CSV: missing required column(s): ${missing.join(", ")}.`);
  }

  const roundCol = headerIndex.get("round");
  const promptIdCol = headerIndex.get("promptId");
  const competitorCol = headerIndex.get("competitor");
  const recommendedCol = headerIndex.get("recommended");

  const competitors = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rowNum = i + 2;

    const round = row[roundCol].trim();
    if (round.length === 0) {
      throw new Error(`Competitors CSV row ${rowNum}: "round" must not be empty.`);
    }

    const promptId = row[promptIdCol].trim();
    if (promptId.length === 0) {
      throw new Error(`Competitors CSV row ${rowNum}: "promptId" must not be empty.`);
    }

    const competitor = row[competitorCol].trim();
    if (competitor.length === 0) {
      throw new Error(`Competitors CSV row ${rowNum}: "competitor" must not be empty.`);
    }

    const recommendedRaw = row[recommendedCol].trim();
    let recommended;
    if (recommendedRaw === "yes") {
      recommended = true;
    } else if (recommendedRaw === "no") {
      recommended = false;
    } else {
      throw new Error(
        `Competitors CSV row ${rowNum}: "recommended" must be "yes" or "no", got "${recommendedRaw}".`
      );
    }

    competitors.push({
      round,
      promptId,
      competitor,
      recommended,
    });
  }

  return competitors;
}

function getDailySummableValue(date, key, githubDays, analyticsByDate) {
  if (key === "views" || key === "clones") {
    const entry = githubDays.get(date);
    return entry ? entry[key] : null;
  }
  const entry = analyticsByDate.get(date);
  return entry ? entry[key] : null;
}

function computeWindowSum(dates, key, githubDays, analyticsByDate) {
  let sum = 0;
  let days = 0;
  for (const date of dates) {
    const value = getDailySummableValue(date, key, githubDays, analyticsByDate);
    if (value !== null) {
      sum += value;
      days += 1;
    }
  }
  if (days !== dates.length) {
    return { value: null, days };
  }
  if (!Number.isSafeInteger(sum)) {
    throw new Error(`Metric "${key}" sum exceeds safe integer range.`);
  }
  return { value: sum, days };
}

function computeWindowActive(dates, activityData) {
  let days = 0;
  const distinctIds = new Set();
  for (const date of dates) {
    if (activityData.observedDates.has(date)) {
      days += 1;
      const ids = activityData.idsByDate.get(date);
      if (ids) {
        for (const id of ids) {
          distinctIds.add(id);
        }
      }
    }
  }
  const complete = days === dates.length;
  return {
    value: complete ? distinctIds.size : null,
    days,
    distinctIds: complete ? distinctIds : null,
  };
}

function computeWindowRetention(currentActive, previousActive) {
  if (currentActive.distinctIds === null || previousActive.distinctIds === null) {
    return null;
  }

  const currentIds = currentActive.distinctIds;
  const previousIds = previousActive.distinctIds;
  const [smaller, larger] =
    previousIds.size <= currentIds.size
      ? [previousIds, currentIds]
      : [currentIds, previousIds];

  let retained = 0;
  for (const id of smaller) {
    if (larger.has(id)) {
      retained += 1;
    }
  }

  const previousCount = previousIds.size;
  const currentCount = currentIds.size;

  return {
    retained,
    previousActive: previousCount,
    currentActive: currentCount,
    rate: previousCount === 0 ? null : retained / previousCount,
  };
}

function computeSnapshotDelta(windowStart, windowEnd, windowDays, key, githubSnapshots) {
  const beforeDate = shiftUtcDate(windowStart, -1);
  const beforeSnapshot = githubSnapshots.get(beforeDate);
  const endSnapshot = githubSnapshots.get(windowEnd);

  const beforeValue = beforeSnapshot ? beforeSnapshot[key] : null;
  const endValue = endSnapshot ? endSnapshot[key] : null;

  if (beforeValue === null || endValue === null) {
    return { value: null, days: 0 };
  }

  return {
    value: endValue - beforeValue,
    days: windowDays,
  };
}

function buildPeriod(windowDays, asOf, githubDays, githubSnapshots, analyticsByDate, activityData) {
  const end = asOf;
  const start = shiftUtcDate(end, -(windowDays - 1));
  const previousEnd = shiftUtcDate(start, -1);
  const previousStart = shiftUtcDate(previousEnd, -(windowDays - 1));

  const currentDates = enumerateUtcDates(start, windowDays);
  const previousDates = enumerateUtcDates(previousStart, windowDays);

  const series = currentDates.map((date) => {
    const gh = githubDays.get(date);
    const analytics = analyticsByDate.get(date);
    const active = activityData.observedDates.has(date)
      ? (activityData.idsByDate.get(date)?.size ?? 0)
      : null;

    return {
      date,
      views: gh ? gh.views : null,
      clones: gh ? gh.clones : null,
      pageviews: analytics ? analytics.pageviews : null,
      sessions: analytics ? analytics.sessions : null,
      aiReferrals: analytics ? analytics.aiReferrals : null,
      impressions: analytics ? analytics.impressions : null,
      clicks: analytics ? analytics.clicks : null,
      signups: analytics ? analytics.signups : null,
      paid: analytics ? analytics.paid : null,
      active,
    };
  });

  const metrics = {};

  for (const key of SUMMABLE_METRIC_KEYS) {
    const current = computeWindowSum(currentDates, key, githubDays, analyticsByDate);
    const previous = computeWindowSum(previousDates, key, githubDays, analyticsByDate);
    metrics[key] = {
      value: current.value,
      previous: previous.value,
      days: current.days,
      previousDays: previous.days,
    };
  }

  const currentActive = computeWindowActive(currentDates, activityData);
  const previousActive = computeWindowActive(previousDates, activityData);
  metrics.active = {
    value: currentActive.value,
    previous: previousActive.value,
    days: currentActive.days,
    previousDays: previousActive.days,
  };
  const retention = computeWindowRetention(currentActive, previousActive);

  for (const key of SNAPSHOT_METRIC_KEYS) {
    const current = computeSnapshotDelta(start, end, windowDays, key, githubSnapshots);
    const previous = computeSnapshotDelta(
      previousStart,
      previousEnd,
      windowDays,
      key,
      githubSnapshots
    );
    metrics[key] = {
      value: current.value,
      previous: previous.value,
      days: current.days,
      previousDays: previous.days,
    };
  }

  return {
    start,
    end,
    previousStart,
    previousEnd,
    series,
    metrics,
    retention,
  };
}

export async function loadMetrics(sources, github, asOf) {
  const validAsOf = parseStrictDate(asOf, "asOf");

  if (sources !== undefined && sources !== null && !isPlainObject(sources)) {
    throw new Error("sources must be an object.");
  }
  const sourceConfig = sources ?? {};

  const analyticsPath = parseOptionalPath(sourceConfig.analytics, "analytics");
  const activityPath = parseOptionalPath(sourceConfig.activity, "activity");
  const competitorsPath = parseOptionalPath(sourceConfig.competitors, "competitors");

  const { days: githubDays, snapshots: githubSnapshots } = extractGithubData(github);

  const analyticsByDate = analyticsPath ? await loadAnalyticsCsv(analyticsPath) : new Map();
  const activityData = activityPath
    ? await loadActivityCsv(activityPath)
    : { observedDates: new Set(), idsByDate: new Map() };
  const competitors = competitorsPath ? await loadCompetitorsCsv(competitorsPath) : [];

  const periods = {};
  for (const windowDays of WINDOW_SIZES) {
    periods[String(windowDays)] = buildPeriod(
      windowDays,
      validAsOf,
      githubDays,
      githubSnapshots,
      analyticsByDate,
      activityData
    );
  }

  return {
    periods,
    competitors,
  };
}
