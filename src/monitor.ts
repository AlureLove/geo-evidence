import { randomBytes } from "node:crypto";
import {
  link,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  stat,
  unlink,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import {
  auditBatch,
  BATCH_SCHEMA_VERSION,
  DEFAULT_BATCH_CONCURRENCY,
  MAX_BATCH_CONCURRENCY,
  MIN_BATCH_CONCURRENCY,
} from "./batch.js";
import type { BatchReport } from "./batch.js";
import { diffReports } from "./diff.js";
import { AuditRequestError, UsageError } from "./types.js";
import type { AuditCounts, AuditOptions, AuditReport, CheckResult } from "./types.js";

export const MONITOR_SCHEMA_VERSION = "0.8.0" as const;

export type MonitorPoint = {
  url: string;
  finalUrl: string | null;
  counts: AuditCounts | null;
  error: string | null;
  comparable: boolean | null;
  warnings: string[];
  regressed: string[];
  improved: string[];
};

export type MonitorRound = {
  id: string;
  capturedAt: string;
  pages: MonitorPoint[];
};

export type MonitorReport = {
  schemaVersion: "0.8.0";
  rounds: MonitorRound[];
};

interface MonitorSnapshot {
  schemaVersion: typeof MONITOR_SCHEMA_VERSION;
  id: string;
  capturedAt: string;
  batch: BatchReport;
}

type ValidatedBatchItem =
  | { ok: true; url: string; report: AuditReport; counts: AuditCounts }
  | { ok: false; url: string; normalizedUrl: string | null; error: string };

interface ValidatedSnapshot {
  id: string;
  capturedAt: string;
  capturedAtMs: number;
  items: ValidatedBatchItem[];
}

interface SnapshotMeta {
  fileName: string;
  id: string;
  capturedAt: string;
  capturedAtMs: number;
}

interface HistoryReplayResult {
  rounds: MonitorRound[];
  lastReports: Map<string, AuditReport | null> | null;
  lastMeta: SnapshotMeta | null;
}

const RUNS_DIR_NAME = "runs";
const MAX_WRITE_ATTEMPTS = 5;
const MONOTONIC_BUMP_WINDOW_MS = 1000;
const CONTROL_CHAR_RE = /[\u0000-\u001f\u007f-\u009f]/;
const FAILED_URL_CONTROL_CHAR_RE = /[\u0000-\u0008\u000a-\u001f\u007f-\u009f]/;
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(?:[Zz]|([+-])(\d{2}):(\d{2}))$/;

function corruptSnapshot(fileName: string, detail: string): never {
  throw new AuditRequestError(`Corrupt monitor snapshot "${fileName}". ${detail}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function getErrorCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareSnapshotOrder(a: SnapshotMeta, b: SnapshotMeta): number {
  if (a.capturedAtMs !== b.capturedAtMs) {
    return a.capturedAtMs - b.capturedAtMs;
  }
  const idCmp = compareStrings(a.id, b.id);
  return idCmp !== 0 ? idCmp : compareStrings(a.fileName, b.fileName);
}

function isStrictlyWithinDir(baseDir: string, targetPath: string): boolean {
  const rel = path.relative(baseDir, targetPath);
  return rel.length > 0 && !rel.startsWith("..") && !path.isAbsolute(rel);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  }
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

// Validate real calendar boundaries so Date.parse cannot roll over impossible dates.
function parseIsoTimestamp(
  raw: unknown,
  fileName: string,
  fieldName: string
): { iso: string; ms: number } {
  if (typeof raw !== "string" || CONTROL_CHAR_RE.test(raw)) {
    corruptSnapshot(fileName, `Field "${fieldName}" must be an ISO-8601 timestamp string.`);
  }
  const trimmed = raw.trim();
  const match = ISO_TIMESTAMP_RE.exec(trimmed);
  if (!match) {
    corruptSnapshot(
      fileName,
      `Field "${fieldName}" is not a valid ISO-8601 timestamp with timezone.`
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
    corruptSnapshot(fileName, `Field "${fieldName}" contains an invalid calendar date or time.`);
  }

  const ms = Date.parse(trimmed.replace("t", "T").replace("z", "Z"));
  if (!Number.isFinite(ms)) {
    corruptSnapshot(fileName, `Field "${fieldName}" could not be parsed as a timestamp.`);
  }

  return { iso: trimmed, ms };
}

function normalizeInputUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed) || CONTROL_CHAR_RE.test(raw)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || !parsed.hostname) {
    return null;
  }

  // Strip fragment so anchors on the same page match as one normalized input URL.
  parsed.hash = "";
  return parsed.href;
}

function copyCounts(counts: AuditCounts): AuditCounts {
  return {
    total: counts.total,
    pass: counts.pass,
    warn: counts.warn,
    fail: counts.fail,
    info: counts.info,
  };
}

function validateAuditCounts(
  rawCounts: unknown,
  checks: CheckResult[],
  fileName: string,
  itemIndex: number
): AuditCounts {
  if (!isPlainObject(rawCounts)) {
    corruptSnapshot(fileName, `Result ${itemIndex} is missing a valid counts object.`);
  }

  const total = rawCounts["total"];
  const pass = rawCounts["pass"];
  const warn = rawCounts["warn"];
  const fail = rawCounts["fail"];
  const info = rawCounts["info"];

  if (
    !isNonNegativeInt(total) ||
    !isNonNegativeInt(pass) ||
    !isNonNegativeInt(warn) ||
    !isNonNegativeInt(fail) ||
    !isNonNegativeInt(info)
  ) {
    corruptSnapshot(fileName, `Result ${itemIndex} has invalid count values.`);
  }

  const expected: AuditCounts = {
    total: checks.length,
    pass: 0,
    warn: 0,
    fail: 0,
    info: 0,
  };
  for (const check of checks) {
    expected[check.status]++;
  }

  if (
    total !== expected.total ||
    pass !== expected.pass ||
    warn !== expected.warn ||
    fail !== expected.fail ||
    info !== expected.info
  ) {
    corruptSnapshot(fileName, `Result ${itemIndex} counts do not match recorded checks.`);
  }

  return expected;
}

function validateBatchReport(rawBatch: unknown, fileName: string): ValidatedBatchItem[] {
  if (!isPlainObject(rawBatch)) {
    corruptSnapshot(fileName, 'Field "batch" must be a JSON object.');
  }
  if (rawBatch["schemaVersion"] !== BATCH_SCHEMA_VERSION) {
    corruptSnapshot(fileName, "Unsupported batch schemaVersion.");
  }

  const rawResults = rawBatch["results"];
  if (!Array.isArray(rawResults) || rawResults.length === 0) {
    corruptSnapshot(fileName, "Batch results must be a non-empty array.");
  }

  const total = rawBatch["total"];
  const succeeded = rawBatch["succeeded"];
  const failed = rawBatch["failed"];
  if (
    !isNonNegativeInt(total) ||
    !isNonNegativeInt(succeeded) ||
    !isNonNegativeInt(failed) ||
    total !== rawResults.length ||
    succeeded + failed !== total
  ) {
    corruptSnapshot(fileName, "Batch summary counts are inconsistent with results.");
  }

  const items: ValidatedBatchItem[] = [];
  const seenValidUrls = new Set<string>();
  let actualSucceeded = 0;
  let actualFailed = 0;

  for (let i = 0; i < rawResults.length; i++) {
    const rawItem: unknown = rawResults[i];
    if (!isPlainObject(rawItem)) {
      corruptSnapshot(fileName, `Result ${i} must be an object.`);
    }

    const line = rawItem["line"];
    if (typeof line !== "number" || !Number.isInteger(line) || line < 1) {
      corruptSnapshot(fileName, `Result ${i} must have a positive integer line number.`);
    }

    const rawUrl = rawItem["url"];
    const rawReport = rawItem["report"];
    const rawError = rawItem["error"];
    // Failed batch rows can preserve pasted spreadsheet tabs while succeeded rows and other control characters remain blocked.
    const urlControlCharRe =
      rawReport === null ? FAILED_URL_CONTROL_CHAR_RE : CONTROL_CHAR_RE;
    if (
      typeof rawUrl !== "string" ||
      rawUrl.trim().length === 0 ||
      urlControlCharRe.test(rawUrl)
    ) {
      corruptSnapshot(fileName, `Result ${i} must have a non-empty url string.`);
    }

    const normalizedUrl = normalizeInputUrl(rawUrl);

    if (rawReport === undefined) {
      corruptSnapshot(fileName, `Result ${i} is missing the "report" field.`);
    }

    if (rawReport !== null) {
      if (rawError !== null) {
        corruptSnapshot(fileName, `Result ${i} cannot contain both report and error.`);
      }
      if (normalizedUrl === null) {
        corruptSnapshot(fileName, `Succeeded result ${i} has an invalid HTTP or HTTPS URL.`);
      }
      if (seenValidUrls.has(normalizedUrl)) {
        corruptSnapshot(fileName, `Duplicate normalized URL "${normalizedUrl}".`);
      }
      seenValidUrls.add(normalizedUrl);

      // Reuse diffReports to guard every single AuditReport shape even when no adjacent pair exists.
      try {
        diffReports(rawReport, rawReport);
      } catch (err) {
        const reason = err instanceof Error ? err.message : String(err);
        corruptSnapshot(fileName, `Result ${i} has an invalid AuditReport (${reason}).`);
      }

      const report = rawReport as AuditReport;
      if (
        report.target.inputUrl !== undefined &&
        normalizeInputUrl(report.target.inputUrl) !== normalizedUrl
      ) {
        corruptSnapshot(fileName, `Result ${i} target.inputUrl does not match batch item URL.`);
      }

      const counts = validateAuditCounts(
        (rawReport as Record<string, unknown>)["counts"],
        report.checks,
        fileName,
        i
      );

      items.push({ ok: true, url: normalizedUrl, report, counts });
      actualSucceeded++;
    } else {
      if (typeof rawError !== "string" || rawError.trim().length === 0) {
        corruptSnapshot(fileName, `Failed result ${i} must include a non-empty error message.`);
      }
      if (normalizedUrl !== null) {
        if (seenValidUrls.has(normalizedUrl)) {
          corruptSnapshot(fileName, `Duplicate normalized URL "${normalizedUrl}".`);
        }
        seenValidUrls.add(normalizedUrl);
      }

      items.push({
        ok: false,
        url: normalizedUrl ?? rawUrl.trim(),
        normalizedUrl,
        error: rawError,
      });
      actualFailed++;
    }
  }

  if (actualSucceeded !== succeeded || actualFailed !== failed) {
    corruptSnapshot(fileName, "Batch succeeded or failed counts do not match results.");
  }

  return items;
}

function validateSnapshotObject(parsed: unknown, fileName: string): ValidatedSnapshot {
  if (!isPlainObject(parsed)) {
    corruptSnapshot(fileName, "Expected a JSON object.");
  }
  if (parsed["schemaVersion"] !== MONITOR_SCHEMA_VERSION) {
    corruptSnapshot(fileName, "Unsupported monitor snapshot schemaVersion.");
  }

  const rawId = parsed["id"];
  if (
    typeof rawId !== "string" ||
    rawId.trim().length === 0 ||
    rawId !== rawId.trim() ||
    CONTROL_CHAR_RE.test(rawId) ||
    rawId.includes("/") ||
    rawId.includes("\\") ||
    rawId === "." ||
    rawId === ".."
  ) {
    corruptSnapshot(fileName, 'Field "id" must be a valid non-empty identifier.');
  }

  const captured = parseIsoTimestamp(parsed["capturedAt"], fileName, "capturedAt");
  const items = validateBatchReport(parsed["batch"], fileName);

  return {
    id: rawId,
    capturedAt: captured.iso,
    capturedAtMs: captured.ms,
    items,
  };
}

async function readAndValidateSnapshotFile(
  realRunsDir: string,
  fileName: string
): Promise<ValidatedSnapshot> {
  const candidatePath = path.join(realRunsDir, fileName);
  let realPath: string;
  try {
    realPath = await realpath(candidatePath);
    const info = await stat(realPath);
    if (!info.isFile()) {
      corruptSnapshot(fileName, "Entry is not a regular file.");
    }
  } catch (err) {
    if (err instanceof AuditRequestError) {
      throw err;
    }
    corruptSnapshot(fileName, "Snapshot file cannot be accessed.");
  }

  if (!isStrictlyWithinDir(realRunsDir, realPath)) {
    corruptSnapshot(fileName, "Snapshot path escapes runs directory.");
  }

  let rawText: string;
  try {
    rawText = await readFile(realPath, "utf8");
  } catch {
    corruptSnapshot(fileName, "Snapshot file could not be read.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    corruptSnapshot(fileName, "Snapshot file is not valid JSON.");
  }

  return validateSnapshotObject(parsed, fileName);
}

function buildRound(
  id: string,
  capturedAt: string,
  items: ValidatedBatchItem[],
  prevReports: Map<string, AuditReport | null> | null,
  prevRoundId: string | null
): { round: MonitorRound; currReports: Map<string, AuditReport | null> } {
  const pages: MonitorPoint[] = [];
  const currReports = new Map<string, AuditReport | null>();

  for (const item of items) {
    if (!item.ok) {
      if (item.normalizedUrl !== null) {
        currReports.set(item.normalizedUrl, null);
      }
      pages.push({
        url: item.url,
        finalUrl: null,
        counts: null,
        error: item.error,
        comparable: null,
        warnings: [],
        regressed: [],
        improved: [],
      });
      continue;
    }

    currReports.set(item.url, item.report);
    const finalUrl = item.report.target.finalUrl;
    const counts = copyCounts(item.counts);

    // First round in history is the baseline with no comparison.
    if (prevReports === null || prevRoundId === null) {
      pages.push({
        url: item.url,
        finalUrl,
        counts,
        error: null,
        comparable: null,
        warnings: [],
        regressed: [],
        improved: [],
      });
      continue;
    }

    // Never bridge across a missing URL in the immediately preceding round.
    if (!prevReports.has(item.url)) {
      pages.push({
        url: item.url,
        finalUrl,
        counts,
        error: null,
        comparable: null,
        warnings: [
          `URL "${item.url}" was absent from previous round "${prevRoundId}". Adjacent comparison omitted.`,
        ],
        regressed: [],
        improved: [],
      });
      continue;
    }

    const prevReport = prevReports.get(item.url) ?? null;

    // Never bridge across a fetch error or imply improvements on recovery.
    if (prevReport === null) {
      pages.push({
        url: item.url,
        finalUrl,
        counts,
        error: null,
        comparable: null,
        warnings: [
          `Previous round "${prevRoundId}" failed to fetch "${item.url}". Adjacent comparison omitted.`,
        ],
        regressed: [],
        improved: [],
      });
      continue;
    }

    const diff = diffReports(prevReport, item.report);
    const regressed = diff.comparable
      ? diff.changes.filter((c) => c.kind === "regressed").map((c) => c.id)
      : [];
    const improved = diff.comparable
      ? diff.changes.filter((c) => c.kind === "improved").map((c) => c.id)
      : [];

    pages.push({
      url: item.url,
      finalUrl,
      counts,
      error: null,
      comparable: diff.comparable,
      warnings: [...diff.warnings],
      regressed,
      improved,
    });
  }

  return {
    round: { id, capturedAt, pages },
    currReports,
  };
}

async function resolveOptionalDir(
  targetPath: string,
  label: string,
  missingMessage: string,
  allowMissing: boolean
): Promise<string | null> {
  try {
    await lstat(targetPath);
  } catch (err) {
    if (getErrorCode(err) === "ENOENT") {
      if (allowMissing) {
        return null;
      }
      throw new AuditRequestError(missingMessage);
    }
    throw new AuditRequestError(`${label} cannot be accessed.`);
  }

  try {
    const resolved = await realpath(targetPath);
    const info = await stat(resolved);
    if (!info.isDirectory()) {
      throw new AuditRequestError(`${label} is not a directory.`);
    }
    return resolved;
  } catch (err) {
    if (err instanceof AuditRequestError) {
      throw err;
    }
    throw new AuditRequestError(`${label} cannot be accessed.`);
  }
}

async function resolveExistingRunsDir(
  historyDir: string,
  allowEmpty: boolean
): Promise<string | null> {
  const realHistoryDir = await resolveOptionalDir(
    path.resolve(historyDir),
    `Monitor history path "${historyDir}"`,
    `Monitor history directory "${historyDir}" does not exist.`,
    allowEmpty
  );
  if (realHistoryDir === null) {
    return null;
  }

  const realRunsDir = await resolveOptionalDir(
    path.join(realHistoryDir, RUNS_DIR_NAME),
    `Monitor runs path in "${historyDir}"`,
    `Monitor history directory "${historyDir}" contains no snapshots.`,
    allowEmpty
  );
  if (realRunsDir === null) {
    return null;
  }

  if (!isStrictlyWithinDir(realHistoryDir, realRunsDir)) {
    throw new AuditRequestError(
      `Monitor runs directory in "${historyDir}" escapes the history directory.`
    );
  }

  return realRunsDir;
}

async function replayRunsDir(
  realRunsDir: string,
  historyDir: string,
  allowEmpty: boolean
): Promise<HistoryReplayResult> {
  let dirEntries;
  try {
    dirEntries = await readdir(realRunsDir, { withFileTypes: true });
  } catch {
    throw new AuditRequestError(`Monitor runs directory in "${historyDir}" cannot be read.`);
  }

  const jsonFileNames = dirEntries
    .map((entry) => entry.name)
    .filter((name) => name.toLowerCase().endsWith(".json"))
    .sort(compareStrings);

  if (jsonFileNames.length === 0) {
    if (allowEmpty) {
      return { rounds: [], lastReports: null, lastMeta: null };
    }
    throw new AuditRequestError(`Monitor history directory "${historyDir}" contains no snapshots.`);
  }

  // Stream snapshots in sorted filename order and retain only the previous round raw reports in memory.
  let rounds: MonitorRound[] = [];
  let prevReports: Map<string, AuditReport | null> | null = null;
  let prevRoundId: string | null = null;
  let lastMeta: SnapshotMeta | null = null;
  let outOfOrder = false;

  const seenIds = new Set<string>();
  const metas: SnapshotMeta[] = [];

  for (const fileName of jsonFileNames) {
    const snapshot = await readAndValidateSnapshotFile(realRunsDir, fileName);

    if (seenIds.has(snapshot.id)) {
      corruptSnapshot(fileName, `Duplicate round id "${snapshot.id}".`);
    }
    seenIds.add(snapshot.id);

    const meta: SnapshotMeta = {
      fileName,
      id: snapshot.id,
      capturedAt: snapshot.capturedAt,
      capturedAtMs: snapshot.capturedAtMs,
    };
    metas.push(meta);

    if (lastMeta !== null && compareSnapshotOrder(meta, lastMeta) < 0) {
      outOfOrder = true;
      rounds = [];
      prevReports = null;
      prevRoundId = null;
    }

    if (!outOfOrder) {
      const built = buildRound(
        snapshot.id,
        snapshot.capturedAt,
        snapshot.items,
        prevReports,
        prevRoundId
      );
      rounds.push(built.round);
      prevReports = built.currReports;
      prevRoundId = snapshot.id;
      lastMeta = meta;
    }
  }

  if (!outOfOrder) {
    return { rounds, lastReports: prevReports, lastMeta };
  }

  // Re-stream in true chronological order when filenames did not match capturedAt timestamps.
  metas.sort(compareSnapshotOrder);
  rounds = [];
  prevReports = null;
  prevRoundId = null;
  lastMeta = null;

  for (const meta of metas) {
    const snapshot = await readAndValidateSnapshotFile(realRunsDir, meta.fileName);
    const built = buildRound(
      snapshot.id,
      snapshot.capturedAt,
      snapshot.items,
      prevReports,
      prevRoundId
    );
    rounds.push(built.round);
    prevReports = built.currReports;
    prevRoundId = snapshot.id;
    lastMeta = meta;
  }

  return { rounds, lastReports: prevReports, lastMeta };
}

function assertValidHistoryDirArg(historyDir: string): void {
  if (
    typeof historyDir !== "string" ||
    historyDir.trim().length === 0 ||
    historyDir.includes("\u0000")
  ) {
    throw new UsageError("History directory is required.");
  }
}

function hasAnyBatchEntry(rawList: string): boolean {
  const withoutBom = rawList.startsWith("\uFEFF") ? rawList.slice(1) : rawList;
  for (const line of withoutBom.split(/\r\n|\n|\r/)) {
    const trimmed = line.trim();
    if (trimmed.length > 0 && !trimmed.startsWith("#")) {
      return true;
    }
  }
  return false;
}

async function writeSnapshotExclusive(
  historyDir: string,
  capturedAt: string,
  batch: BatchReport
): Promise<{ id: string; fileName: string }> {
  const resolvedHistoryDir = path.resolve(historyDir);
  const runsDirPath = path.join(resolvedHistoryDir, RUNS_DIR_NAME);

  let realRunsDir: string;
  try {
    await mkdir(runsDirPath, { recursive: true });
    const realHistoryDir = await realpath(resolvedHistoryDir);
    realRunsDir = await realpath(path.join(realHistoryDir, RUNS_DIR_NAME));
    if (!isStrictlyWithinDir(realHistoryDir, realRunsDir)) {
      throw new AuditRequestError(
        `Monitor runs directory in "${historyDir}" escapes the history directory.`
      );
    }
  } catch (err) {
    if (err instanceof AuditRequestError) {
      throw err;
    }
    const reason = err instanceof Error ? err.message : String(err);
    throw new AuditRequestError(
      `Failed to prepare monitor runs directory in "${historyDir}" (${reason}).`
    );
  }

  const timestampPrefix = capturedAt.replace(/:/g, "-");

  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
    const id = `${timestampPrefix}-${randomBytes(4).toString("hex")}`;
    const fileName = `${id}.json`;
    const targetPath = path.join(realRunsDir, fileName);
    const snapshot: MonitorSnapshot = {
      schemaVersion: MONITOR_SCHEMA_VERSION,
      id,
      capturedAt,
      batch,
    };
    const payload = `${JSON.stringify(snapshot, null, 2)}\n`;
    const tmpPath = path.join(realRunsDir, `.tmp-${randomBytes(8).toString("hex")}`);

    let shouldCleanupTmp = false;
    try {
      try {
        await writeFile(tmpPath, payload, { encoding: "utf8", flag: "wx" });
        shouldCleanupTmp = true;
      } catch (tmpErr) {
        if (getErrorCode(tmpErr) === "EEXIST") {
          continue;
        }
        shouldCleanupTmp = true;
        throw tmpErr;
      }

      try {
        // Hard-link publishes the completed file atomically and fails with EEXIST instead of overwriting.
        await link(tmpPath, targetPath);
        return { id, fileName };
      } catch (linkErr) {
        const linkCode = getErrorCode(linkErr);
        if (linkCode === "EEXIST") {
          continue;
        }
        if (
          linkCode === "EPERM" ||
          linkCode === "EXDEV" ||
          linkCode === "ENOSYS" ||
          linkCode === "ENOTSUP"
        ) {
          // Fall back to exclusive write when hard links are unsupported on the filesystem.
          try {
            await writeFile(targetPath, payload, { encoding: "utf8", flag: "wx" });
            return { id, fileName };
          } catch (writeErr) {
            if (getErrorCode(writeErr) === "EEXIST") {
              continue;
            }
            throw writeErr;
          }
        }
        throw linkErr;
      }
    } catch (err) {
      if (err instanceof AuditRequestError) {
        throw err;
      }
      const reason = err instanceof Error ? err.message : String(err);
      throw new AuditRequestError(`Failed to write monitor snapshot "${fileName}" (${reason}).`);
    } finally {
      if (shouldCleanupTmp) {
        await unlink(tmpPath).catch(() => {});
      }
    }
  }

  throw new AuditRequestError(`Failed to allocate a unique snapshot filename in "${historyDir}".`);
}

export async function readMonitorHistory(historyDir: string): Promise<MonitorReport> {
  assertValidHistoryDirArg(historyDir);

  const realRunsDir = await resolveExistingRunsDir(historyDir, false);
  if (realRunsDir === null) {
    throw new AuditRequestError(`Monitor history directory "${historyDir}" contains no snapshots.`);
  }

  const replayed = await replayRunsDir(realRunsDir, historyDir, false);
  return {
    schemaVersion: MONITOR_SCHEMA_VERSION,
    rounds: replayed.rounds,
  };
}

export async function captureMonitor(
  rawList: string,
  historyDir: string,
  concurrency: number = DEFAULT_BATCH_CONCURRENCY,
  options: AuditOptions = {}
): Promise<MonitorReport> {
  assertValidHistoryDirArg(historyDir);

  if (
    !Number.isInteger(concurrency) ||
    concurrency < MIN_BATCH_CONCURRENCY ||
    concurrency > MAX_BATCH_CONCURRENCY
  ) {
    throw new UsageError(
      `Invalid concurrency "${String(concurrency)}". Expected an integer between ${MIN_BATCH_CONCURRENCY} and ${MAX_BATCH_CONCURRENCY}.`
    );
  }

  if (typeof rawList !== "string" || !hasAnyBatchEntry(rawList)) {
    throw new UsageError("URL list is empty. Provide at least one HTTP or HTTPS URL.");
  }

  // Preflight existing history before running any network requests so corrupt evidence stops immediately.
  const existingRunsDir = await resolveExistingRunsDir(historyDir, true);
  const prior: HistoryReplayResult =
    existingRunsDir !== null
      ? await replayRunsDir(existingRunsDir, historyDir, true)
      : { rounds: [], lastReports: null, lastMeta: null };

  const batch = await auditBatch(rawList, concurrency, options);

  let capturedAtMs = Date.now();
  // Preserve strict chronological ordering when consecutive runs finish within the same millisecond.
  if (
    prior.lastMeta !== null &&
    prior.lastMeta.capturedAtMs >= capturedAtMs &&
    prior.lastMeta.capturedAtMs - capturedAtMs <= MONOTONIC_BUMP_WINDOW_MS
  ) {
    capturedAtMs = prior.lastMeta.capturedAtMs + 1;
  }
  const capturedAt = new Date(capturedAtMs).toISOString();

  const validatedItems = validateBatchReport(batch, "new-snapshot.json");
  const { id } = await writeSnapshotExclusive(historyDir, capturedAt, batch);

  const appendsChronologically =
    prior.lastMeta === null ||
    capturedAtMs > prior.lastMeta.capturedAtMs ||
    (capturedAtMs === prior.lastMeta.capturedAtMs && compareStrings(id, prior.lastMeta.id) > 0);

  if (!appendsChronologically) {
    return readMonitorHistory(historyDir);
  }

  const latest = buildRound(
    id,
    capturedAt,
    validatedItems,
    prior.lastReports,
    prior.lastMeta?.id ?? null
  );

  return {
    schemaVersion: MONITOR_SCHEMA_VERSION,
    rounds: [...prior.rounds, latest.round],
  };
}
