import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SNAPSHOT_SCHEMA_VERSION = "0.12.0";
const SNAPSHOT_FILE_RE = /^(\d{4}-\d{2}-\d{2})\.json$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_TIMESTAMP_RE =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/;
const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9_-]{0,37}[A-Za-z0-9])?$/;
const REPO_NAME_RE = /^[A-Za-z0-9._-]{1,100}$/;
const GH_TIMEOUT_MS = 30_000;
const GH_MAX_BUFFER_BYTES = 16 * 1024 * 1024;
const RELEASES_PER_PAGE = 100;
const MAX_RELEASE_PAGES = 100;

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonNegativeInt(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isNonNegativeIntOrNull(value) {
  return value === null || isNonNegativeInt(value);
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function validateDateString(value, fieldName) {
  if (typeof value !== "string") {
    throw new Error(`Invalid ${fieldName}: expected YYYY-MM-DD date string.`);
  }
  const match = DATE_RE.exec(value);
  if (!match) {
    throw new Error(`Invalid ${fieldName}: expected YYYY-MM-DD date string.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCalendarDate(year, month, day)) {
    throw new Error(`Invalid ${fieldName}: calendar date does not exist.`);
  }
  return value;
}

function parseIsoTimestamp(value, fieldName) {
  if (typeof value !== "string") {
    throw new Error(`Invalid ${fieldName}: expected ISO 8601 UTC timestamp.`);
  }
  const match = ISO_TIMESTAMP_RE.exec(value);
  if (!match) {
    throw new Error(`Invalid ${fieldName}: expected ISO 8601 UTC timestamp.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  if (
    !isValidCalendarDate(year, month, day) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new Error(`Invalid ${fieldName}: out-of-range timestamp.`);
  }
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) {
    throw new Error(`Invalid ${fieldName}: unparseable timestamp.`);
  }
  return new Date(ms).toISOString();
}

function validateRepoSlug(repo) {
  if (typeof repo !== "string" || repo !== repo.trim() || repo.length === 0) {
    throw new Error('Invalid GitHub repository slug: expected "owner/repo".');
  }
  const parts = repo.split("/");
  if (parts.length !== 2) {
    throw new Error('Invalid GitHub repository slug: expected "owner/repo".');
  }
  const [owner, name] = parts;
  if (
    !OWNER_RE.test(owner) ||
    !REPO_NAME_RE.test(name) ||
    name === "." ||
    name === ".." ||
    name.includes("..")
  ) {
    throw new Error('Invalid GitHub repository slug: expected "owner/repo".');
  }
  return { owner, name, slug: `${owner}/${name}` };
}

function validateDir(dir) {
  if (typeof dir !== "string" || dir.trim().length === 0) {
    throw new Error("Invalid snapshot directory path.");
  }
  return path.resolve(dir);
}

function stripQueryAndFragment(value) {
  const trimmed = value.trim();
  const cutIndex = trimmed.search(/[?#]/);
  return (cutIndex === -1 ? trimmed : trimmed.slice(0, cutIndex)).trim();
}

function sanitizeLabel(value) {
  let cleaned = stripQueryAndFragment(value);
  if (/^https?:\/\//i.test(cleaned)) {
    const hadTrailingSlash = cleaned.endsWith("/");
    try {
      const parsed = new URL(cleaned);
      parsed.username = "";
      parsed.password = "";
      parsed.search = "";
      parsed.hash = "";
      cleaned = parsed.toString();
      if (!hadTrailingSlash && cleaned.endsWith("/")) {
        cleaned = cleaned.slice(0, -1);
      }
    } catch {
      // Keep stripped label when value is not a valid URL.
    }
  }
  return cleaned;
}

function sanitizeEndpoint(endpoint) {
  return stripQueryAndFragment(String(endpoint ?? ""));
}

function redactSecrets(text) {
  return String(text)
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]+|github_pat_[A-Za-z0-9_]+)\b/g, "[REDACTED]")
    .replace(/\b(Bearer|token)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [REDACTED]");
}

function buildSafeGhError(err, endpoint, repoSlug) {
  const safePath = sanitizeEndpoint(endpoint);
  if (err && typeof err === "object") {
    if (err.code === "ENOENT") {
      return new Error(
        "GitHub CLI (gh) was not found in PATH. Install gh and authenticate with github.com.",
      );
    }
    if (err.killed || err.code === "ETIMEDOUT" || err.signal === "SIGTERM") {
      return new Error(`GitHub API request timed out for ${safePath}.`);
    }
    const combined = `${typeof err.stderr === "string" ? err.stderr : ""}\n${
      typeof err.message === "string" ? err.message : ""
    }`;
    const statusMatch = combined.match(/\bHTTP\s+(\d{3})\b/i);
    const status = statusMatch ? Number(statusMatch[1]) : null;
    if (
      status === 401 ||
      /not logged into|gh auth login|bad credentials|authentication required|requires authentication/i.test(
        combined,
      )
    ) {
      return new Error(
        `GitHub authentication failed for ${repoSlug}. Authenticate gh with github.com and retry.`,
      );
    }
    if (status === 403) {
      return new Error(
        `GitHub API access denied for ${safePath} (HTTP 403). Check repository permissions and rate limits.`,
      );
    }
    if (status === 404) {
      return new Error(
        `GitHub API resource not found for ${safePath} (HTTP 404). Verify repository slug and access permissions.`,
      );
    }
    if (status === 429) {
      return new Error(
        `GitHub API rate limit exceeded for ${safePath} (HTTP 429). Retry later.`,
      );
    }
    if (status !== null) {
      return new Error(`GitHub API request failed for ${safePath} (HTTP ${status}).`);
    }
  }
  return new Error(`GitHub API request failed for ${safePath}.`);
}

async function fetchViaGhCli(endpoint, repoSlug) {
  if (
    typeof endpoint !== "string" ||
    !endpoint.startsWith("repos/") ||
    endpoint.includes("..")
  ) {
    throw new Error(`Invalid GitHub API endpoint for ${repoSlug}.`);
  }
  const args = [
    "api",
    "--hostname",
    "github.com",
    "--method",
    "GET",
    "-H",
    "Accept: application/vnd.github+json",
    "-H",
    "X-GitHub-Api-Version: 2022-11-28",
    "--",
    endpoint,
  ];
  let stdout;
  try {
    const result = await execFileAsync("gh", args, {
      shell: false,
      encoding: "utf8",
      timeout: GH_TIMEOUT_MS,
      maxBuffer: GH_MAX_BUFFER_BYTES,
    });
    stdout = result.stdout;
  } catch (err) {
    throw buildSafeGhError(err, endpoint, repoSlug);
  }
  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(
      `GitHub API returned invalid JSON for ${sanitizeEndpoint(endpoint)}.`,
    );
  }
}

async function requestJson(endpoint, repoSlug, mockFetch) {
  if (mockFetch) {
    try {
      return await mockFetch(endpoint);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new Error(
        `GitHub API request failed for ${sanitizeEndpoint(endpoint)}: ${redactSecrets(message)}`,
      );
    }
  }
  return fetchViaGhCli(endpoint, repoSlug);
}

function normalizeRepoMetadata(raw, requestedSlug) {
  if (!isPlainObject(raw)) {
    throw new Error(`Invalid GitHub repository response for ${requestedSlug}.`);
  }
  let canonicalRepo = requestedSlug;
  if (raw.full_name !== undefined) {
    const { slug: returnedSlug } = validateRepoSlug(raw.full_name);
    if (returnedSlug.toLowerCase() !== requestedSlug.toLowerCase()) {
      throw new Error(
        `GitHub repository mismatch: requested "${requestedSlug}", received "${returnedSlug}".`,
      );
    }
    canonicalRepo = returnedSlug;
  }
  const createdAt = parseIsoTimestamp(raw.created_at, "repository.created_at");
  if (!isNonNegativeInt(raw.stargazers_count)) {
    throw new Error("Invalid repository.stargazers_count: expected non-negative integer.");
  }
  if (!isNonNegativeInt(raw.forks_count)) {
    throw new Error("Invalid repository.forks_count: expected non-negative integer.");
  }
  if (!isNonNegativeInt(raw.open_issues_count)) {
    throw new Error("Invalid repository.open_issues_count: expected non-negative integer.");
  }
  return {
    repo: canonicalRepo,
    createdAt,
    stars: raw.stargazers_count,
    forks: raw.forks_count,
    issues: raw.open_issues_count,
  };
}

function normalizeTrafficDays(viewsRaw, clonesRaw, createdDate) {
  if (!isPlainObject(viewsRaw) || !Array.isArray(viewsRaw.views)) {
    throw new Error("Invalid GitHub traffic/views response: expected object with views array.");
  }
  if (!isPlainObject(clonesRaw) || !Array.isArray(clonesRaw.clones)) {
    throw new Error("Invalid GitHub traffic/clones response: expected object with clones array.");
  }

  const dayMap = new Map();

  for (const item of viewsRaw.views) {
    if (!isPlainObject(item)) {
      throw new Error("Invalid traffic/views entry: expected object.");
    }
    const iso = parseIsoTimestamp(item.timestamp, "traffic/views[].timestamp");
    const date = iso.slice(0, 10);
    if (!isNonNegativeInt(item.count)) {
      throw new Error("Invalid traffic/views[].count: expected non-negative integer.");
    }
    if (!isNonNegativeInt(item.uniques)) {
      throw new Error("Invalid traffic/views[].uniques: expected non-negative integer.");
    }
    if (date < createdDate) {
      continue;
    }
    const existing = dayMap.get(date);
    if (existing) {
      existing.views = item.count;
      existing.viewUniques = item.uniques;
    } else {
      dayMap.set(date, {
        date,
        views: item.count,
        viewUniques: item.uniques,
        clones: null,
        cloneUniques: null,
      });
    }
  }

  for (const item of clonesRaw.clones) {
    if (!isPlainObject(item)) {
      throw new Error("Invalid traffic/clones entry: expected object.");
    }
    const iso = parseIsoTimestamp(item.timestamp, "traffic/clones[].timestamp");
    const date = iso.slice(0, 10);
    if (!isNonNegativeInt(item.count)) {
      throw new Error("Invalid traffic/clones[].count: expected non-negative integer.");
    }
    if (!isNonNegativeInt(item.uniques)) {
      throw new Error("Invalid traffic/clones[].uniques: expected non-negative integer.");
    }
    if (date < createdDate) {
      continue;
    }
    const existing = dayMap.get(date);
    if (existing) {
      existing.clones = item.count;
      existing.cloneUniques = item.uniques;
    } else {
      dayMap.set(date, {
        date,
        views: null,
        viewUniques: null,
        clones: item.count,
        cloneUniques: item.uniques,
      });
    }
  }

  return Array.from(dayMap.values()).sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
  );
}

function normalizePopularList(raw, keyName, endpointLabel) {
  if (!Array.isArray(raw)) {
    throw new Error(`Invalid GitHub ${endpointLabel} response: expected array.`);
  }
  const items = [];
  for (const entry of raw) {
    if (!isPlainObject(entry)) {
      throw new Error(`Invalid ${endpointLabel} entry: expected object.`);
    }
    if (typeof entry[keyName] !== "string") {
      throw new Error(`Invalid ${endpointLabel}[].${keyName}: expected string.`);
    }
    if (!isNonNegativeInt(entry.count)) {
      throw new Error(`Invalid ${endpointLabel}[].count: expected non-negative integer.`);
    }
    if (!isNonNegativeInt(entry.uniques)) {
      throw new Error(`Invalid ${endpointLabel}[].uniques: expected non-negative integer.`);
    }
    const name = sanitizeLabel(entry[keyName]);
    if (name.length === 0) {
      continue;
    }
    items.push({
      name,
      count: entry.count,
      uniques: entry.uniques,
    });
  }
  return items;
}

function normalizeReleases(rawPages) {
  const releases = [];
  let totalDownloads = 0;

  for (const release of rawPages) {
    if (!isPlainObject(release)) {
      throw new Error("Invalid GitHub release entry: expected object.");
    }
    if (release.draft === true) {
      continue;
    }
    if (typeof release.tag_name !== "string" || release.tag_name.trim().length === 0) {
      throw new Error("Invalid GitHub release tag_name: expected non-empty string.");
    }
    if (!Array.isArray(release.assets)) {
      throw new Error("Invalid GitHub release assets: expected array.");
    }
    let releaseDownloads = 0;
    for (const asset of release.assets) {
      if (!isPlainObject(asset) || !isNonNegativeInt(asset.download_count)) {
        throw new Error(
          "Invalid GitHub release asset download_count: expected non-negative integer.",
        );
      }
      releaseDownloads += asset.download_count;
    }
    releases.push({
      tag: release.tag_name.trim(),
      downloads: releaseDownloads,
    });
    totalDownloads += releaseDownloads;
  }

  return { releases, downloads: totalDownloads };
}

function validateStoredSnapshot(raw, expectedSlug, fileDate, filePath) {
  if (!isPlainObject(raw)) {
    throw new Error(`Invalid GitHub snapshot file "${filePath}": expected JSON object.`);
  }
  const { slug: storedSlug } = validateRepoSlug(raw.repo);
  if (storedSlug.toLowerCase() !== expectedSlug.toLowerCase()) {
    throw new Error(
      `Snapshot directory contains data for "${storedSlug}", refusing to mix with "${expectedSlug}".`,
    );
  }
  if (raw.date !== undefined) {
    validateDateString(raw.date, "snapshot.date");
  }
  const capturedAt = parseIsoTimestamp(raw.capturedAt, "snapshot.capturedAt");
  const createdAt = parseIsoTimestamp(raw.createdAt, "snapshot.createdAt");
  if (!isNonNegativeInt(raw.stars)) {
    throw new Error(`Invalid snapshot.stars in "${filePath}".`);
  }
  if (!isNonNegativeInt(raw.forks)) {
    throw new Error(`Invalid snapshot.forks in "${filePath}".`);
  }
  if (!isNonNegativeInt(raw.issues)) {
    throw new Error(`Invalid snapshot.issues in "${filePath}".`);
  }
  if (!isNonNegativeInt(raw.downloads)) {
    throw new Error(`Invalid snapshot.downloads in "${filePath}".`);
  }
  if (!Array.isArray(raw.releases)) {
    throw new Error(`Invalid snapshot.releases in "${filePath}".`);
  }
  const releases = raw.releases.map((item) => {
    if (
      !isPlainObject(item) ||
      typeof item.tag !== "string" ||
      item.tag.trim().length === 0 ||
      !isNonNegativeInt(item.downloads)
    ) {
      throw new Error(`Invalid release entry in "${filePath}".`);
    }
    return {
      tag: item.tag.trim(),
      downloads: item.downloads,
    };
  });

  if (!Array.isArray(raw.referrers)) {
    throw new Error(`Invalid snapshot.referrers in "${filePath}".`);
  }
  const referrers = [];
  for (const item of raw.referrers) {
    if (
      !isPlainObject(item) ||
      typeof item.name !== "string" ||
      !isNonNegativeInt(item.count) ||
      !isNonNegativeInt(item.uniques)
    ) {
      throw new Error(`Invalid referrer entry in "${filePath}".`);
    }
    const name = sanitizeLabel(item.name);
    if (name.length > 0) {
      referrers.push({ name, count: item.count, uniques: item.uniques });
    }
  }

  if (!Array.isArray(raw.paths)) {
    throw new Error(`Invalid snapshot.paths in "${filePath}".`);
  }
  const paths = [];
  for (const item of raw.paths) {
    if (
      !isPlainObject(item) ||
      typeof item.name !== "string" ||
      !isNonNegativeInt(item.count) ||
      !isNonNegativeInt(item.uniques)
    ) {
      throw new Error(`Invalid path entry in "${filePath}".`);
    }
    const name = sanitizeLabel(item.name);
    if (name.length > 0) {
      paths.push({ name, count: item.count, uniques: item.uniques });
    }
  }

  if (!Array.isArray(raw.days)) {
    throw new Error(`Invalid snapshot.days in "${filePath}".`);
  }
  const days = [];
  for (const item of raw.days) {
    if (!isPlainObject(item)) {
      throw new Error(`Invalid day entry in "${filePath}".`);
    }
    const date = validateDateString(item.date, "snapshot.days[].date");
    if (
      !isNonNegativeIntOrNull(item.views) ||
      !isNonNegativeIntOrNull(item.viewUniques) ||
      !isNonNegativeIntOrNull(item.clones) ||
      !isNonNegativeIntOrNull(item.cloneUniques)
    ) {
      throw new Error(`Invalid day metric values in "${filePath}".`);
    }
    if (
      item.views === null &&
      item.viewUniques === null &&
      item.clones === null &&
      item.cloneUniques === null
    ) {
      continue;
    }
    days.push({
      date,
      views: item.views,
      viewUniques: item.viewUniques,
      clones: item.clones,
      cloneUniques: item.cloneUniques,
    });
  }

  return {
    fileDate,
    repo: storedSlug,
    capturedAt,
    createdAt,
    stars: raw.stars,
    forks: raw.forks,
    issues: raw.issues,
    downloads: raw.downloads,
    releases,
    referrers,
    paths,
    days,
  };
}

async function listSnapshotFiles(absoluteDir) {
  let entries;
  try {
    entries = await fs.readdir(absoluteDir, { withFileTypes: true });
  } catch (err) {
    if (err && typeof err === "object" && err.code === "ENOENT") {
      return [];
    }
    throw err;
  }
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    const match = SNAPSHOT_FILE_RE.exec(entry.name);
    if (!match) {
      continue;
    }
    const fileDate = validateDateString(match[1], `snapshot filename "${entry.name}"`);
    files.push({
      fileDate,
      filePath: path.join(absoluteDir, entry.name),
    });
  }
  files.sort((a, b) => (a.fileDate < b.fileDate ? -1 : a.fileDate > b.fileDate ? 1 : 0));
  return files;
}

async function loadExistingSnapshots(absoluteDir, expectedSlug) {
  const files = await listSnapshotFiles(absoluteDir);
  const loaded = [];
  for (const { fileDate, filePath } of files) {
    const content = await fs.readFile(filePath, "utf8");
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error(`Corrupted GitHub snapshot JSON in "${filePath}".`);
    }
    loaded.push(validateStoredSnapshot(parsed, expectedSlug, fileDate, filePath));
  }
  return loaded;
}

async function assertNoRepoMixing(absoluteDir, expectedSlug) {
  const files = await listSnapshotFiles(absoluteDir);
  for (const { filePath } of files) {
    const content = await fs.readFile(filePath, "utf8");
    let parsed;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error(`Corrupted GitHub snapshot JSON in "${filePath}".`);
    }
    if (!isPlainObject(parsed)) {
      throw new Error(`Invalid GitHub snapshot file "${filePath}".`);
    }
    const { slug: storedSlug } = validateRepoSlug(parsed.repo);
    if (storedSlug.toLowerCase() !== expectedSlug.toLowerCase()) {
      throw new Error(
        `Snapshot directory "${absoluteDir}" already stores "${storedSlug}", refusing to mix with "${expectedSlug}".`,
      );
    }
  }
}

async function writeJsonAtomically(targetPath, data) {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const base = path.basename(targetPath, ".json");
  const tmpName = `.tmp-${base}-${process.pid}-${crypto.randomBytes(6).toString("hex")}.json`;
  const tmpPath = path.join(dir, tmpName);
  const payload = `${JSON.stringify(data, null, 2)}\n`;

  let handle = null;
  try {
    handle = await fs.open(tmpPath, "wx", 0o644);
    await handle.writeFile(payload, "utf8");
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.rename(tmpPath, targetPath);
  } catch (err) {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        // Ignore close error during failure cleanup.
      }
    }
    try {
      await fs.unlink(tmpPath);
    } catch {
      // Ignore unlink error if temp file was never created.
    }
    throw err;
  }
}

export async function syncGithub(repo, dir, mockFetch) {
  const { owner, name, slug } = validateRepoSlug(repo);
  const absoluteDir = validateDir(dir);
  if (mockFetch !== undefined && typeof mockFetch !== "function") {
    throw new TypeError("Optional mock fetch argument must be a function.");
  }

  await assertNoRepoMixing(absoluteDir, slug);

  const repoRaw = await requestJson(`repos/${owner}/${name}`, slug, mockFetch);
  const meta = normalizeRepoMetadata(repoRaw, slug);
  const createdDate = meta.createdAt.slice(0, 10);

  const viewsRaw = await requestJson(
    `repos/${owner}/${name}/traffic/views`,
    slug,
    mockFetch,
  );
  const clonesRaw = await requestJson(
    `repos/${owner}/${name}/traffic/clones`,
    slug,
    mockFetch,
  );
  const pathsRaw = await requestJson(
    `repos/${owner}/${name}/traffic/popular/paths`,
    slug,
    mockFetch,
  );
  const referrersRaw = await requestJson(
    `repos/${owner}/${name}/traffic/popular/referrers`,
    slug,
    mockFetch,
  );

  const rawReleases = [];
  for (let page = 1; page <= MAX_RELEASE_PAGES; page += 1) {
    const endpoint = `repos/${owner}/${name}/releases?per_page=${RELEASES_PER_PAGE}&page=${page}`;
    const pageItems = await requestJson(endpoint, slug, mockFetch);
    if (!Array.isArray(pageItems)) {
      throw new Error(
        `Invalid GitHub releases response for ${slug} (page ${page}): expected array.`,
      );
    }
    rawReleases.push(...pageItems);
    if (pageItems.length < RELEASES_PER_PAGE) {
      break;
    }
    if (page === MAX_RELEASE_PAGES) {
      throw new Error(
        `GitHub releases pagination exceeded ${MAX_RELEASE_PAGES} pages for ${slug}.`,
      );
    }
  }

  const days = normalizeTrafficDays(viewsRaw, clonesRaw, createdDate);
  const paths = normalizePopularList(pathsRaw, "path", "traffic/popular/paths");
  const referrers = normalizePopularList(
    referrersRaw,
    "referrer",
    "traffic/popular/referrers",
  );
  const { releases, downloads } = normalizeReleases(rawReleases);

  const capturedAt = new Date().toISOString();
  const snapshotDate = capturedAt.slice(0, 10);

  const snapshot = {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    date: snapshotDate,
    repo: meta.repo,
    capturedAt,
    createdAt: meta.createdAt,
    stars: meta.stars,
    forks: meta.forks,
    issues: meta.issues,
    downloads,
    releases,
    referrers,
    paths,
    days,
  };

  const targetPath = path.join(absoluteDir, `${snapshotDate}.json`);
  await assertNoRepoMixing(absoluteDir, slug);
  await writeJsonAtomically(targetPath, snapshot);

  return {
    file: targetPath,
    date: snapshotDate,
    repo: snapshot.repo,
    capturedAt: snapshot.capturedAt,
    createdAt: snapshot.createdAt,
    stars: snapshot.stars,
    forks: snapshot.forks,
    issues: snapshot.issues,
    downloads: snapshot.downloads,
    releases: snapshot.releases,
    referrers: snapshot.referrers,
    paths: snapshot.paths,
    days: snapshot.days,
  };
}

export async function readGithub(repo, dir) {
  const { slug } = validateRepoSlug(repo);
  const absoluteDir = validateDir(dir);

  const loadedSnapshots = await loadExistingSnapshots(absoluteDir, slug);
  if (loadedSnapshots.length === 0) {
    return null;
  }

  const latest = loadedSnapshots[loadedSnapshots.length - 1];
  const createdDate = latest.createdAt.slice(0, 10);

  const dayMap = new Map();
  for (const snap of loadedSnapshots) {
    for (const day of snap.days) {
      if (day.date < createdDate) {
        continue;
      }
      const existing = dayMap.get(day.date);
      if (!existing) {
        dayMap.set(day.date, {
          date: day.date,
          views: day.views,
          viewUniques: day.viewUniques,
          clones: day.clones,
          cloneUniques: day.cloneUniques,
        });
      } else {
        if (day.views !== null) {
          existing.views = day.views;
        }
        if (day.viewUniques !== null) {
          existing.viewUniques = day.viewUniques;
        }
        if (day.clones !== null) {
          existing.clones = day.clones;
        }
        if (day.cloneUniques !== null) {
          existing.cloneUniques = day.cloneUniques;
        }
      }
    }
  }

  const days = Array.from(dayMap.values())
    .filter(
      (day) =>
        day.views !== null ||
        day.viewUniques !== null ||
        day.clones !== null ||
        day.cloneUniques !== null,
    )
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const snapshots = loadedSnapshots.map((snap) => ({
    date: snap.fileDate,
    stars: snap.stars,
    forks: snap.forks,
    downloads: snap.downloads,
  }));

  return {
    repo: latest.repo,
    capturedAt: latest.capturedAt,
    createdAt: latest.createdAt,
    stars: latest.stars,
    forks: latest.forks,
    issues: latest.issues,
    downloads: latest.downloads,
    releases: latest.releases.map((r) => ({ tag: r.tag, downloads: r.downloads })),
    referrers: latest.referrers.map((r) => ({
      name: r.name,
      count: r.count,
      uniques: r.uniques,
    })),
    paths: latest.paths.map((p) => ({
      name: p.name,
      count: p.count,
      uniques: p.uniques,
    })),
    days,
    snapshots,
  };
}
