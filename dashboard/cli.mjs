#!/usr/bin/env node

import { randomBytes } from "node:crypto";
import { readFileSync, realpathSync } from "node:fs";
import {
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  readlink,
  realpath,
  rename,
  stat,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadAudits, loadRounds } from "./evidence.mjs";
import { readGithub, syncGithub } from "./github.mjs";
import { loadMetrics } from "./metrics.mjs";

const TOOL_NAME = "geo-dashboard";
const SCHEMA_VERSION = "0.12.0";

const SUPPORTED_LANGS = new Set(["en", "zh-CN", "zh-TW", "ja", "ko"]);
const PERIOD_KEYS = ["7", "28", "30"];
const SUPPORTED_PERIODS = new Set(PERIOD_KEYS);
const SUPPORTED_PERIOD_NUMBERS = new Set([7, 28, 30]);
const DEFAULT_PERIOD = 7;
const DAILY_SERIES_KEYS = [
  "views",
  "clones",
  "pageviews",
  "sessions",
  "aiReferrals",
  "impressions",
  "clicks",
  "signups",
  "paid",
  "active",
];
const PERIOD_METRIC_KEYS = [
  ...DAILY_SERIES_KEYS,
  "stars",
  "forks",
  "downloads",
];
const ROUND_METRIC_KEYS = [
  "mention",
  "recommendation",
  "wrongRecommendation",
  "officialCitation",
  "accuracy",
  "coverage",
  "recognition",
  "search",
];
const STYLE_ASSET_FILE = "style.css";
const BROWSER_ASSET_FILES = [
  "browser/common.js",
  "browser/overview.js",
  "browser/evidence.js",
  "browser/app.js",
];

const CSP_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; font-src 'none'; object-src 'none'; media-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none';";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const REPO_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
const UNSAFE_SITE_SCHEME_RE = /^(?:javascript|data|vbscript|file):/i;

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = "UsageError";
  }
}

export class DashboardError extends Error {
  constructor(message) {
    super(message);
    this.name = "DashboardError";
  }
}

function readPackageVersion() {
  try {
    const pkgUrl = new URL("../package.json", import.meta.url);
    const raw = readFileSync(pkgUrl, "utf8");
    const parsed = JSON.parse(raw);
    if (typeof parsed?.version === "string" && parsed.version.trim().length > 0) {
      return parsed.version.trim();
    }
  } catch {
    // Fall back to the package release version if package.json cannot be read.
  }
  return SCHEMA_VERSION;
}

const TOOL_VERSION = readPackageVersion();

export function getHelpText() {
  return `${TOOL_NAME} v${TOOL_VERSION}

Usage:
  ${TOOL_NAME} sync --repo <owner/repo> --dir <DIR>
  ${TOOL_NAME} build --config <FILE> --out <FILE.html> [--lang <en|zh-CN|zh-TW|ja|ko>] [--as-of <YYYY-MM-DD>] [--period <7|28|30>] [--json <FILE.json>]

Commands:
  sync     Fetch daily GitHub repository snapshots via the logged-in gh CLI
  build    Build a single offline HTML dashboard from local snapshots and evidence

Options:
  --repo <owner/repo>       (sync) GitHub repository in owner/repo format
  --dir <DIR>               (sync) Local directory for dated GitHub snapshots
  --config <FILE>           (build) Dashboard JSON configuration file
  --out <FILE.html>         (build) Destination path for the single offline HTML file
  --lang <locale>           (build) UI language: en, zh-CN, zh-TW, ja, ko (default: en)
  --as-of <YYYY-MM-DD>      (build) Inclusive UTC end date (default: yesterday UTC)
  --period <7|28|30>        (build) Initial period window in days: 7, 28, 30 (default: 7)
  --json <FILE.json>        (build) Optional path to write the embedded JSON payload
  --help, -h                Show this help message
  --version, -v             Show tool version

Exit codes:
  0  Completed successfully
  1  Input, I/O, validation, or runtime error
  2  CLI usage, invalid flag, or unsafe output overwrite error
`;
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_RE.test(value)) {
    return false;
  }
  const [year, month, day] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function getYesterdayUtcDate(now = new Date()) {
  const utcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );
  return new Date(utcMidnight - 86_400_000).toISOString().slice(0, 10);
}

export function isValidRepo(value) {
  if (typeof value !== "string") {
    return false;
  }
  const parts = value.split("/");
  if (parts.length !== 2) {
    return false;
  }
  const [owner, name] = parts;
  if (
    !REPO_SEGMENT_RE.test(owner) ||
    !REPO_SEGMENT_RE.test(name) ||
    owner === "." ||
    owner === ".." ||
    name === "." ||
    name === ".."
  ) {
    return false;
  }
  return true;
}

function readFlagValue(argv, index, flagName) {
  const token = argv[index] ?? "";
  const eqIndex = token.indexOf("=");
  if (eqIndex !== -1) {
    const value = token.slice(eqIndex + 1);
    if (value.trim().length === 0) {
      throw new UsageError(`Option ${flagName} requires a non-empty value.`);
    }
    return { value, nextIndex: index };
  }

  const next = argv[index + 1];
  if (next === undefined || next.startsWith("-") || next.trim().length === 0) {
    throw new UsageError(`Option ${flagName} requires a non-empty value.`);
  }
  return { value: next, nextIndex: index + 1 };
}

function parseFlagName(token) {
  const eqIndex = token.indexOf("=");
  return eqIndex === -1 ? token : token.slice(0, eqIndex);
}

export function parseArgs(argv, now = new Date()) {
  if (argv.length === 0) {
    throw new UsageError(
      `Missing command. Run "${TOOL_NAME} --help" for usage.`
    );
  }

  if (
    argv.length === 1 &&
    (argv[0] === "--help" || argv[0] === "-h" || argv[0] === "help")
  ) {
    return { kind: "help" };
  }

  if (
    argv.length === 1 &&
    (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "-V")
  ) {
    return { kind: "version" };
  }

  const command = argv[0];
  if (command !== "sync" && command !== "build") {
    throw new UsageError(
      `Unknown command "${command}". Expected "sync" or "build". Run "${TOOL_NAME} --help" for usage.`
    );
  }

  if (argv.length === 2 && (argv[1] === "--help" || argv[1] === "-h")) {
    return { kind: "help" };
  }

  if (command === "sync") {
    const seen = new Set();
    let repo;
    let dir;

    for (let i = 1; i < argv.length; i++) {
      const token = argv[i] ?? "";
      if (!token.startsWith("-")) {
        throw new UsageError(
          `Unexpected positional argument "${token}" for "sync".`
        );
      }

      const flag = parseFlagName(token);
      if (flag !== "--repo" && flag !== "--dir") {
        throw new UsageError(`Unknown option "${flag}" for "sync".`);
      }
      if (seen.has(flag)) {
        throw new UsageError(`Duplicate option "${flag}".`);
      }
      seen.add(flag);

      const { value, nextIndex } = readFlagValue(argv, i, flag);
      i = nextIndex;
      if (flag === "--repo") {
        repo = value.trim();
      } else {
        dir = value;
      }
    }

    if (repo === undefined) {
      throw new UsageError('Missing required option "--repo <owner/repo>".');
    }
    if (!isValidRepo(repo)) {
      throw new UsageError(
        `Invalid --repo "${repo}". Expected "owner/repo".`
      );
    }
    if (dir === undefined) {
      throw new UsageError('Missing required option "--dir <DIR>".');
    }

    return {
      kind: "sync",
      repo,
      dir: path.resolve(dir),
    };
  }

  // command === "build"
  const allowedFlags = new Set([
    "--config",
    "--out",
    "--lang",
    "--as-of",
    "--period",
    "--json",
  ]);
  const seen = new Set();
  let configPath;
  let outPath;
  let lang = "en";
  let asOf;
  let period = DEFAULT_PERIOD;
  let jsonPath;

  for (let i = 1; i < argv.length; i++) {
    const token = argv[i] ?? "";
    if (!token.startsWith("-")) {
      throw new UsageError(
        `Unexpected positional argument "${token}" for "build".`
      );
    }

    const flag = parseFlagName(token);
    if (!allowedFlags.has(flag)) {
      throw new UsageError(`Unknown option "${flag}" for "build".`);
    }
    if (seen.has(flag)) {
      throw new UsageError(`Duplicate option "${flag}".`);
    }
    seen.add(flag);

    const { value, nextIndex } = readFlagValue(argv, i, flag);
    i = nextIndex;

    switch (flag) {
      case "--config":
        configPath = value;
        break;
      case "--out":
        outPath = value;
        break;
      case "--lang":
        if (!SUPPORTED_LANGS.has(value)) {
          throw new UsageError(
            `Invalid --lang "${value}". Expected one of: en, zh-CN, zh-TW, ja, ko.`
          );
        }
        lang = value;
        break;
      case "--as-of":
        if (!isValidIsoDate(value)) {
          throw new UsageError(
            `Invalid --as-of "${value}". Expected a valid UTC date in YYYY-MM-DD format.`
          );
        }
        asOf = value;
        break;
      case "--period":
        if (!SUPPORTED_PERIODS.has(value)) {
          throw new UsageError(
            `Invalid --period "${value}". Expected one of: 7, 28, 30.`
          );
        }
        period = Number(value);
        break;
      case "--json":
        jsonPath = value;
        break;
    }
  }

  if (configPath === undefined) {
    throw new UsageError('Missing required option "--config <FILE>".');
  }
  if (outPath === undefined) {
    throw new UsageError('Missing required option "--out <FILE.html>".');
  }

  const result = {
    kind: "build",
    configPath: path.resolve(configPath),
    outPath: path.resolve(outPath),
    lang,
    asOf: asOf ?? getYesterdayUtcDate(now),
    period,
  };
  if (jsonPath !== undefined) {
    result.jsonPath = path.resolve(jsonPath);
  }
  return result;
}

function requireNonEmptyString(value, fieldLabel) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": expected a non-empty string.`
    );
  }
  return value.trim();
}

function requireString(value, fieldLabel) {
  if (typeof value !== "string") {
    throw new DashboardError(`Invalid "${fieldLabel}": expected a string.`);
  }
  return value;
}

function requireIsoDate(value, fieldLabel) {
  if (!isValidIsoDate(value)) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": expected a valid YYYY-MM-DD date.`
    );
  }
  return value;
}

function requireFiniteNumber(value, fieldLabel) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": expected a finite number.`
    );
  }
  return value;
}

function requireNonNegativeInteger(value, fieldLabel) {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": expected a non-negative integer.`
    );
  }
  return value;
}

function nullableFiniteNumber(value, fieldLabel) {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": expected a finite number or null.`
    );
  }
  return value;
}

function requireBoolean(value, fieldLabel) {
  if (typeof value !== "boolean") {
    throw new DashboardError(`Invalid "${fieldLabel}": expected a boolean.`);
  }
  return value;
}

function optionalNonEmptyString(value, fieldLabel) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": optional fields must be omitted or non-empty strings.`
    );
  }
  return value.trim();
}

function optionalPathRelativeTo(value, baseDir, fieldLabel) {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new DashboardError(
      `Invalid "${fieldLabel}": optional file paths must be omitted or non-empty strings.`
    );
  }
  return path.resolve(baseDir, value);
}

export function validateConfig(raw, configPath) {
  if (!isPlainObject(raw)) {
    throw new DashboardError("Dashboard config must be a JSON object.");
  }

  const title = requireNonEmptyString(raw.title, "title");
  if (!Array.isArray(raw.projects)) {
    throw new DashboardError('Invalid "projects": expected an array.');
  }

  const configDir = path.dirname(path.resolve(configPath));
  const seenIds = new Set();
  const projects = [];

  for (let i = 0; i < raw.projects.length; i++) {
    const item = raw.projects[i];
    const prefix = `projects[${i}]`;
    if (!isPlainObject(item)) {
      throw new DashboardError(`Invalid "${prefix}": expected an object.`);
    }

    const id = requireNonEmptyString(item.id, `${prefix}.id`);
    if (seenIds.has(id)) {
      throw new DashboardError(`Duplicate project id "${id}" in config.`);
    }
    seenIds.add(id);

    const name = requireNonEmptyString(item.name, `${prefix}.name`);
    const repo = optionalNonEmptyString(item.repo, `${prefix}.repo`);
    if (repo !== undefined && !isValidRepo(repo)) {
      throw new DashboardError(
        `Invalid "${prefix}.repo": "${repo}" must be in "owner/repo" format.`
      );
    }

    const site = optionalNonEmptyString(item.site, `${prefix}.site`);
    if (
      site !== undefined &&
      (CONTROL_CHAR_RE.test(site) || UNSAFE_SITE_SCHEME_RE.test(site))
    ) {
      throw new DashboardError(
        `Invalid "${prefix}.site": unsupported URL or control characters.`
      );
    }

    const githubDir = optionalPathRelativeTo(
      item.githubDir,
      configDir,
      `${prefix}.githubDir`
    );
    if (githubDir !== undefined && repo === undefined) {
      throw new DashboardError(
        `Invalid "${prefix}": "githubDir" requires "repo".`
      );
    }

    const analytics = optionalPathRelativeTo(
      item.analytics,
      configDir,
      `${prefix}.analytics`
    );
    const activity = optionalPathRelativeTo(
      item.activity,
      configDir,
      `${prefix}.activity`
    );
    const competitors = optionalPathRelativeTo(
      item.competitors,
      configDir,
      `${prefix}.competitors`
    );

    const rounds = [];
    if (item.rounds !== undefined) {
      if (!Array.isArray(item.rounds)) {
        throw new DashboardError(
          `Invalid "${prefix}.rounds": expected an array.`
        );
      }
      for (let j = 0; j < item.rounds.length; j++) {
        const roundItem = item.rounds[j];
        const roundPrefix = `${prefix}.rounds[${j}]`;
        if (!isPlainObject(roundItem)) {
          throw new DashboardError(
            `Invalid "${roundPrefix}": expected an object.`
          );
        }
        const csvRaw = requireNonEmptyString(
          roundItem.csv,
          `${roundPrefix}.csv`
        );
        const label = requireNonEmptyString(
          roundItem.label,
          `${roundPrefix}.label`
        );
        const date = requireIsoDate(roundItem.date, `${roundPrefix}.date`);
        const sources = optionalPathRelativeTo(
          roundItem.sources,
          configDir,
          `${roundPrefix}.sources`
        );

        const roundEntry = {
          csv: path.resolve(configDir, csvRaw),
          label,
          date,
        };
        if (sources !== undefined) {
          roundEntry.sources = sources;
        }
        rounds.push(roundEntry);
      }
    }

    const audits = [];
    if (item.audits !== undefined) {
      if (!Array.isArray(item.audits)) {
        throw new DashboardError(
          `Invalid "${prefix}.audits": expected an array.`
        );
      }
      for (let j = 0; j < item.audits.length; j++) {
        const auditItem = item.audits[j];
        const auditPrefix = `${prefix}.audits[${j}]`;
        if (!isPlainObject(auditItem)) {
          throw new DashboardError(
            `Invalid "${auditPrefix}": expected an object.`
          );
        }
        const fileRaw = requireNonEmptyString(
          auditItem.file,
          `${auditPrefix}.file`
        );
        const label = requireNonEmptyString(
          auditItem.label,
          `${auditPrefix}.label`
        );
        const date = requireIsoDate(auditItem.date, `${auditPrefix}.date`);

        audits.push({
          file: path.resolve(configDir, fileRaw),
          label,
          date,
        });
      }
    }

    const events = [];
    if (item.events !== undefined) {
      if (!Array.isArray(item.events)) {
        throw new DashboardError(
          `Invalid "${prefix}.events": expected an array.`
        );
      }
      for (let j = 0; j < item.events.length; j++) {
        const eventItem = item.events[j];
        const eventPrefix = `${prefix}.events[${j}]`;
        if (!isPlainObject(eventItem)) {
          throw new DashboardError(
            `Invalid "${eventPrefix}": expected an object.`
          );
        }
        const date = requireIsoDate(eventItem.date, `${eventPrefix}.date`);
        const eventTitle = requireNonEmptyString(
          eventItem.title,
          `${eventPrefix}.title`
        );
        const detail = optionalNonEmptyString(
          eventItem.detail,
          `${eventPrefix}.detail`
        );

        const eventEntry = { date, title: eventTitle };
        if (detail !== undefined) {
          eventEntry.detail = detail;
        }
        events.push(eventEntry);
      }
      events.sort((a, b) => a.date.localeCompare(b.date));
    }

    const projectConfig = {
      id,
      name,
      rounds,
      audits,
      events,
    };
    if (repo !== undefined) projectConfig.repo = repo;
    if (site !== undefined) projectConfig.site = site;
    if (githubDir !== undefined) projectConfig.githubDir = githubDir;
    if (analytics !== undefined) projectConfig.analytics = analytics;
    if (activity !== undefined) projectConfig.activity = activity;
    if (competitors !== undefined) projectConfig.competitors = competitors;

    projects.push(projectConfig);
  }

  return { title, projects };
}

function whitelistGithub(raw, projectId) {
  if (raw === null || raw === undefined) {
    return null;
  }
  const label = `project "${projectId}" github`;
  if (!isPlainObject(raw)) {
    throw new DashboardError(`Invalid ${label}: expected an object or null.`);
  }

  if (!Array.isArray(raw.releases)) {
    throw new DashboardError(`Invalid ${label}.releases: expected an array.`);
  }
  if (!Array.isArray(raw.referrers)) {
    throw new DashboardError(`Invalid ${label}.referrers: expected an array.`);
  }
  if (!Array.isArray(raw.paths)) {
    throw new DashboardError(`Invalid ${label}.paths: expected an array.`);
  }
  if (!Array.isArray(raw.days)) {
    throw new DashboardError(`Invalid ${label}.days: expected an array.`);
  }
  if (!Array.isArray(raw.snapshots)) {
    throw new DashboardError(`Invalid ${label}.snapshots: expected an array.`);
  }

  const releases = raw.releases.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${label}.releases[${idx}].`);
    }
    return {
      tag: requireString(entry.tag, `${label}.releases[${idx}].tag`),
      downloads: requireFiniteNumber(
        entry.downloads,
        `${label}.releases[${idx}].downloads`
      ),
    };
  });

  const referrers = raw.referrers.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${label}.referrers[${idx}].`);
    }
    return {
      name: requireString(entry.name, `${label}.referrers[${idx}].name`),
      count: requireFiniteNumber(
        entry.count,
        `${label}.referrers[${idx}].count`
      ),
      uniques: requireFiniteNumber(
        entry.uniques,
        `${label}.referrers[${idx}].uniques`
      ),
    };
  });

  const paths = raw.paths.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${label}.paths[${idx}].`);
    }
    return {
      name: requireString(entry.name, `${label}.paths[${idx}].name`),
      count: requireFiniteNumber(entry.count, `${label}.paths[${idx}].count`),
      uniques: requireFiniteNumber(
        entry.uniques,
        `${label}.paths[${idx}].uniques`
      ),
    };
  });

  const days = raw.days.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${label}.days[${idx}].`);
    }
    return {
      date: requireIsoDate(entry.date, `${label}.days[${idx}].date`),
      views: nullableFiniteNumber(entry.views, `${label}.days[${idx}].views`),
      viewUniques: nullableFiniteNumber(
        entry.viewUniques,
        `${label}.days[${idx}].viewUniques`
      ),
      clones: nullableFiniteNumber(
        entry.clones,
        `${label}.days[${idx}].clones`
      ),
      cloneUniques: nullableFiniteNumber(
        entry.cloneUniques,
        `${label}.days[${idx}].cloneUniques`
      ),
    };
  });

  const snapshots = raw.snapshots.map((entry, idx) => {
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${label}.snapshots[${idx}].`);
    }
    return {
      date: requireIsoDate(entry.date, `${label}.snapshots[${idx}].date`),
      stars: requireFiniteNumber(
        entry.stars,
        `${label}.snapshots[${idx}].stars`
      ),
      forks: requireFiniteNumber(
        entry.forks,
        `${label}.snapshots[${idx}].forks`
      ),
      downloads: requireFiniteNumber(
        entry.downloads,
        `${label}.snapshots[${idx}].downloads`
      ),
    };
  });

  return {
    repo: requireString(raw.repo, `${label}.repo`),
    capturedAt: requireString(raw.capturedAt, `${label}.capturedAt`),
    createdAt: requireString(raw.createdAt, `${label}.createdAt`),
    stars: requireFiniteNumber(raw.stars, `${label}.stars`),
    forks: requireFiniteNumber(raw.forks, `${label}.forks`),
    issues: requireFiniteNumber(raw.issues, `${label}.issues`),
    downloads: requireFiniteNumber(raw.downloads, `${label}.downloads`),
    releases,
    referrers,
    paths,
    days,
    snapshots,
  };
}

function whitelistRetention(rawRetention, label) {
  if (rawRetention === null || rawRetention === undefined) {
    return null;
  }
  if (!isPlainObject(rawRetention)) {
    throw new DashboardError(`Invalid ${label}: expected an object or null.`);
  }

  const retained = requireNonNegativeInteger(
    rawRetention.retained,
    `${label}.retained`
  );
  const previousActive = requireNonNegativeInteger(
    rawRetention.previousActive,
    `${label}.previousActive`
  );
  const currentActive = requireNonNegativeInteger(
    rawRetention.currentActive,
    `${label}.currentActive`
  );

  if (retained > previousActive || retained > currentActive) {
    throw new DashboardError(
      `Invalid "${label}.retained": cannot exceed previousActive or currentActive.`
    );
  }

  let rate;
  if (previousActive === 0) {
    if (rawRetention.rate !== null) {
      throw new DashboardError(
        `Invalid "${label}.rate": expected null when previousActive is 0.`
      );
    }
    rate = null;
  } else {
    rate = requireFiniteNumber(rawRetention.rate, `${label}.rate`);
    if (rate < 0 || rate > 1) {
      throw new DashboardError(
        `Invalid "${label}.rate": expected a number between 0 and 1.`
      );
    }
  }

  return {
    retained,
    previousActive,
    currentActive,
    rate,
  };
}

function whitelistPeriods(rawPeriods, projectId) {
  const label = `project "${projectId}" periods`;
  if (!isPlainObject(rawPeriods)) {
    throw new DashboardError(`Invalid ${label}: expected an object.`);
  }

  const out = {};
  for (const periodKey of PERIOD_KEYS) {
    const rawPeriod = rawPeriods[periodKey];
    const pLabel = `${label}.${periodKey}`;
    if (!isPlainObject(rawPeriod)) {
      throw new DashboardError(`Invalid ${pLabel}: expected an object.`);
    }
    if (!Array.isArray(rawPeriod.series)) {
      throw new DashboardError(`Invalid ${pLabel}.series: expected an array.`);
    }
    if (!isPlainObject(rawPeriod.metrics)) {
      throw new DashboardError(
        `Invalid ${pLabel}.metrics: expected an object.`
      );
    }

    const series = rawPeriod.series.map((entry, idx) => {
      if (!isPlainObject(entry)) {
        throw new DashboardError(`Invalid ${pLabel}.series[${idx}].`);
      }
      const row = {
        date: requireIsoDate(entry.date, `${pLabel}.series[${idx}].date`),
      };
      for (const key of DAILY_SERIES_KEYS) {
        row[key] = nullableFiniteNumber(
          entry[key],
          `${pLabel}.series[${idx}].${key}`
        );
      }
      return row;
    });

    const metrics = {};
    for (const key of PERIOD_METRIC_KEYS) {
      const m = rawPeriod.metrics[key];
      if (m === undefined) {
        metrics[key] = {
          value: null,
          previous: null,
          days: 0,
          previousDays: 0,
        };
      } else {
        if (!isPlainObject(m)) {
          throw new DashboardError(`Invalid ${pLabel}.metrics.${key}.`);
        }
        metrics[key] = {
          value: nullableFiniteNumber(
            m.value,
            `${pLabel}.metrics.${key}.value`
          ),
          previous: nullableFiniteNumber(
            m.previous,
            `${pLabel}.metrics.${key}.previous`
          ),
          days: requireFiniteNumber(m.days, `${pLabel}.metrics.${key}.days`),
          previousDays: requireFiniteNumber(
            m.previousDays,
            `${pLabel}.metrics.${key}.previousDays`
          ),
        };
      }
    }

    out[periodKey] = {
      start: requireIsoDate(rawPeriod.start, `${pLabel}.start`),
      end: requireIsoDate(rawPeriod.end, `${pLabel}.end`),
      previousStart: requireIsoDate(
        rawPeriod.previousStart,
        `${pLabel}.previousStart`
      ),
      previousEnd: requireIsoDate(
        rawPeriod.previousEnd,
        `${pLabel}.previousEnd`
      ),
      series,
      metrics,
      retention: whitelistRetention(rawPeriod.retention, `${pLabel}.retention`),
    };
  }

  return out;
}

function whitelistRoundMetrics(rawMetrics, label) {
  if (!isPlainObject(rawMetrics)) {
    throw new DashboardError(`Invalid ${label}: expected an object.`);
  }
  const metrics = {};
  for (const key of ROUND_METRIC_KEYS) {
    if (!Object.hasOwn(rawMetrics, key)) {
      continue;
    }
    const m = rawMetrics[key];
    if (!isPlainObject(m)) {
      throw new DashboardError(`Invalid ${label}.${key}: expected an object.`);
    }
    metrics[key] = {
      numerator: requireFiniteNumber(m.numerator, `${label}.${key}.numerator`),
      denominator: requireFiniteNumber(
        m.denominator,
        `${label}.${key}.denominator`
      ),
      rate: nullableFiniteNumber(m.rate, `${label}.${key}.rate`),
    };
  }
  return metrics;
}

function whitelistDeltaPp(rawDelta, label) {
  if (rawDelta === null || rawDelta === undefined) {
    return null;
  }
  if (!isPlainObject(rawDelta)) {
    throw new DashboardError(`Invalid ${label}: expected an object or null.`);
  }
  const out = {};
  for (const key of ROUND_METRIC_KEYS) {
    if (!Object.hasOwn(rawDelta, key)) {
      continue;
    }
    out[key] = nullableFiniteNumber(rawDelta[key], `${label}.${key}`);
  }
  return out;
}

function whitelistRounds(rawRounds, projectId) {
  const label = `project "${projectId}" rounds`;
  if (!Array.isArray(rawRounds)) {
    throw new DashboardError(`Invalid ${label}: expected an array.`);
  }

  return rawRounds.map((raw, idx) => {
    const rLabel = `${label}[${idx}]`;
    if (!isPlainObject(raw)) {
      throw new DashboardError(`Invalid ${rLabel}: expected an object.`);
    }
    if (!Array.isArray(raw.models)) {
      throw new DashboardError(`Invalid ${rLabel}.models: expected an array.`);
    }
    if (!Array.isArray(raw.warnings)) {
      throw new DashboardError(
        `Invalid ${rLabel}.warnings: expected an array.`
      );
    }
    if (!Array.isArray(raw.prompts)) {
      throw new DashboardError(`Invalid ${rLabel}.prompts: expected an array.`);
    }
    if (!Array.isArray(raw.domains)) {
      throw new DashboardError(`Invalid ${rLabel}.domains: expected an array.`);
    }
    if (!Array.isArray(raw.breakdown)) {
      throw new DashboardError(
        `Invalid ${rLabel}.breakdown: expected an array.`
      );
    }

    const models = raw.models.map((m, mIdx) =>
      requireString(m, `${rLabel}.models[${mIdx}]`)
    );
    const warnings = raw.warnings.map((w, wIdx) =>
      requireString(w, `${rLabel}.warnings[${wIdx}]`)
    );

    const prompts = raw.prompts.map((p, pIdx) => {
      const pLabel = `${rLabel}.prompts[${pIdx}]`;
      if (!isPlainObject(p)) {
        throw new DashboardError(`Invalid ${pLabel}: expected an object.`);
      }
      return {
        id: requireString(p.id, `${pLabel}.id`),
        text: requireString(p.text, `${pLabel}.text`),
        type: requireString(p.type, `${pLabel}.type`),
        valid: requireFiniteNumber(p.valid, `${pLabel}.valid`),
        mentioned: requireFiniteNumber(p.mentioned, `${pLabel}.mentioned`),
        recommended: requireFiniteNumber(
          p.recommended,
          `${pLabel}.recommended`
        ),
        cited: requireFiniteNumber(p.cited, `${pLabel}.cited`),
      };
    });

    const domains = raw.domains.map((d, dIdx) => {
      const dLabel = `${rLabel}.domains[${dIdx}]`;
      if (!isPlainObject(d)) {
        throw new DashboardError(`Invalid ${dLabel}: expected an object.`);
      }
      return {
        domain: requireString(d.domain, `${dLabel}.domain`),
        count: requireFiniteNumber(d.count, `${dLabel}.count`),
      };
    });

    const breakdown = raw.breakdown.map((b, bIdx) => {
      const bLabel = `${rLabel}.breakdown[${bIdx}]`;
      if (!isPlainObject(b)) {
        throw new DashboardError(`Invalid ${bLabel}: expected an object.`);
      }
      return {
        model: requireString(b.model, `${bLabel}.model`),
        valid: requireFiniteNumber(b.valid, `${bLabel}.valid`),
        metrics: whitelistRoundMetrics(b.metrics, `${bLabel}.metrics`),
      };
    });

    const comparable =
      raw.comparable === null || raw.comparable === undefined
        ? null
        : requireBoolean(raw.comparable, `${rLabel}.comparable`);

    return {
      date: requireIsoDate(raw.date, `${rLabel}.date`),
      label: requireString(raw.label, `${rLabel}.label`),
      campaign: requireString(raw.campaign, `${rLabel}.campaign`),
      version: requireString(raw.version, `${rLabel}.version`),
      models,
      surface: requireString(raw.surface, `${rLabel}.surface`),
      total: requireFiniteNumber(raw.total, `${rLabel}.total`),
      valid: requireFiniteNumber(raw.valid, `${rLabel}.valid`),
      comparable,
      deltaPp: whitelistDeltaPp(raw.deltaPp, `${rLabel}.deltaPp`),
      warnings,
      metrics: whitelistRoundMetrics(raw.metrics, `${rLabel}.metrics`),
      prompts,
      domains,
      citations: requireFiniteNumber(raw.citations, `${rLabel}.citations`),
      distinctUrls: requireFiniteNumber(
        raw.distinctUrls,
        `${rLabel}.distinctUrls`
      ),
      breakdown,
    };
  });
}

function whitelistAudits(rawAudits, projectId) {
  const label = `project "${projectId}" audits`;
  if (!Array.isArray(rawAudits)) {
    throw new DashboardError(`Invalid ${label}: expected an array.`);
  }

  return rawAudits.map((raw, idx) => {
    const aLabel = `${label}[${idx}]`;
    if (!isPlainObject(raw)) {
      throw new DashboardError(`Invalid ${aLabel}: expected an object.`);
    }
    if (!Array.isArray(raw.pages)) {
      throw new DashboardError(`Invalid ${aLabel}.pages: expected an array.`);
    }

    const pages = raw.pages.map((page, pIdx) => {
      const pLabel = `${aLabel}.pages[${pIdx}]`;
      if (!isPlainObject(page)) {
        throw new DashboardError(`Invalid ${pLabel}: expected an object.`);
      }
      if (page.status !== "ok" && page.status !== "error") {
        throw new DashboardError(
          `Invalid ${pLabel}.status: expected "ok" or "error".`
        );
      }
      if (!Array.isArray(page.findings)) {
        throw new DashboardError(
          `Invalid ${pLabel}.findings: expected an array.`
        );
      }

      const findings = page.findings.map((finding, fIdx) => {
        const fLabel = `${pLabel}.findings[${fIdx}]`;
        if (!isPlainObject(finding)) {
          throw new DashboardError(`Invalid ${fLabel}: expected an object.`);
        }
        return {
          id: requireString(finding.id, `${fLabel}.id`),
          status: requireString(finding.status, `${fLabel}.status`),
          title: requireString(finding.title, `${fLabel}.title`),
          suggestion: requireString(finding.suggestion, `${fLabel}.suggestion`),
        };
      });

      return {
        url: requireString(page.url, `${pLabel}.url`),
        status: page.status,
        pass: requireFiniteNumber(page.pass, `${pLabel}.pass`),
        warn: requireFiniteNumber(page.warn, `${pLabel}.warn`),
        fail: requireFiniteNumber(page.fail, `${pLabel}.fail`),
        info: requireFiniteNumber(page.info, `${pLabel}.info`),
        findings,
      };
    });

    return {
      date: requireIsoDate(raw.date, `${aLabel}.date`),
      label: requireString(raw.label, `${aLabel}.label`),
      total: requireFiniteNumber(raw.total, `${aLabel}.total`),
      succeeded: requireFiniteNumber(raw.succeeded, `${aLabel}.succeeded`),
      failed: requireFiniteNumber(raw.failed, `${aLabel}.failed`),
      warn: requireFiniteNumber(raw.warn, `${aLabel}.warn`),
      fail: requireFiniteNumber(raw.fail, `${aLabel}.fail`),
      pages,
    };
  });
}

function whitelistCompetitors(rawCompetitors, projectId) {
  const label = `project "${projectId}" competitors`;
  if (!Array.isArray(rawCompetitors)) {
    throw new DashboardError(`Invalid ${label}: expected an array.`);
  }

  return rawCompetitors.map((entry, idx) => {
    const cLabel = `${label}[${idx}]`;
    if (!isPlainObject(entry)) {
      throw new DashboardError(`Invalid ${cLabel}: expected an object.`);
    }
    return {
      round: requireString(entry.round, `${cLabel}.round`),
      promptId: requireString(entry.promptId, `${cLabel}.promptId`),
      competitor: requireString(entry.competitor, `${cLabel}.competitor`),
      recommended: requireBoolean(entry.recommended, `${cLabel}.recommended`),
    };
  });
}

async function resolveCanonicalPath(targetPath, maxSymlinkHops = 40) {
  const resolved = path.resolve(targetPath);
  try {
    return await realpath(resolved);
  } catch {
    const trailingSegments = [];
    let current = resolved;

    while (true) {
      try {
        const info = await lstat(current);
        if (info.isSymbolicLink() && maxSymlinkHops > 0) {
          const linkTarget = await readlink(current);
          const nextPath = path.join(
            path.resolve(path.dirname(current), linkTarget),
            ...trailingSegments
          );
          return await resolveCanonicalPath(nextPath, maxSymlinkHops - 1);
        }
        const realCurrent = await realpath(current);
        return path.join(realCurrent, ...trailingSegments);
      } catch {
        const parent = path.dirname(current);
        if (parent === current) {
          return resolved;
        }
        trailingSegments.unshift(path.basename(current));
        current = parent;
      }
    }
  }
}

function normalizePathForComparison(targetPath) {
  const normalized = path.resolve(targetPath);
  if (process.platform === "darwin" || process.platform === "win32") {
    return normalized.toLowerCase();
  }
  return normalized;
}

function isSameOrInsidePath(candidatePath, dirPath) {
  const rel = path.relative(
    normalizePathForComparison(dirPath),
    normalizePathForComparison(candidatePath)
  );
  const isOutside =
    rel === ".." ||
    rel.startsWith(`..${path.sep}`) ||
    (path.sep !== "/" && rel.startsWith("../")) ||
    path.isAbsolute(rel);
  return !isOutside;
}

async function tryStatFileIdentity(targetPath) {
  try {
    const info = await stat(targetPath, { bigint: true });
    return { dev: info.dev, ino: info.ino, isDirectory: info.isDirectory() };
  } catch {
    return null;
  }
}

async function hasMatchingFileIdentityInDir(
  dirPath,
  target,
  visitedDirs = new Set()
) {
  if (target.ino === 0n) {
    return false;
  }
  const dirStat = await tryStatFileIdentity(dirPath);
  if (dirStat === null) {
    return false;
  }
  if (dirStat.dev === target.dev && dirStat.ino === target.ino) {
    return true;
  }

  const dirKey = `${dirStat.dev}:${dirStat.ino}`;
  if (visitedDirs.has(dirKey)) {
    return false;
  }
  visitedDirs.add(dirKey);

  const entries = await readdir(dirPath, { withFileTypes: true }).catch(
    () => null
  );
  if (entries === null) {
    return false;
  }

  for (const entry of entries) {
    const entryPath = path.join(dirPath, entry.name);
    const entryStat = await tryStatFileIdentity(entryPath);
    if (
      entryStat !== null &&
      entryStat.dev === target.dev &&
      entryStat.ino === target.ino
    ) {
      return true;
    }
    if (entry.isDirectory()) {
      if (await hasMatchingFileIdentityInDir(entryPath, target, visitedDirs)) {
        return true;
      }
    }
  }

  return false;
}

async function assertOutputSafe(outputPath, inputFiles, inputDirs) {
  const resolvedOut = path.resolve(outputPath);
  const canonicalOut = await resolveCanonicalPath(outputPath);

  const directLstat = await lstat(resolvedOut).catch(() => null);
  if (directLstat !== null && directLstat.isDirectory()) {
    throw new UsageError(
      `Output path "${outputPath}" must not be a directory.`
    );
  }

  const outStat = await tryStatFileIdentity(resolvedOut);
  if (outStat !== null && outStat.isDirectory) {
    throw new UsageError(
      `Output path "${outputPath}" must not resolve to a directory.`
    );
  }

  for (const inputFile of inputFiles) {
    const resolvedIn = path.resolve(inputFile);
    if (
      normalizePathForComparison(resolvedOut) ===
      normalizePathForComparison(resolvedIn)
    ) {
      throw new UsageError(
        `Output path "${outputPath}" must not overwrite input file "${inputFile}".`
      );
    }

    const canonicalIn = await resolveCanonicalPath(inputFile);
    if (
      normalizePathForComparison(canonicalOut) ===
      normalizePathForComparison(canonicalIn)
    ) {
      throw new UsageError(
        `Output path "${outputPath}" resolves to input file "${inputFile}".`
      );
    }

    if (outStat !== null && outStat.ino !== 0n) {
      const inStat = await tryStatFileIdentity(inputFile);
      if (
        inStat !== null &&
        inStat.ino !== 0n &&
        outStat.dev === inStat.dev &&
        outStat.ino === inStat.ino
      ) {
        throw new UsageError(
          `Output path "${outputPath}" refers to the same file as input "${inputFile}".`
        );
      }
    }
  }

  for (const inputDir of inputDirs) {
    const resolvedDir = path.resolve(inputDir);
    const canonicalDir = await resolveCanonicalPath(inputDir);

    if (
      isSameOrInsidePath(resolvedOut, resolvedDir) ||
      isSameOrInsidePath(canonicalOut, canonicalDir)
    ) {
      throw new UsageError(
        `Output path "${outputPath}" must not write into input directory "${inputDir}".`
      );
    }

    if (
      outStat !== null &&
      outStat.ino !== 0n &&
      (await hasMatchingFileIdentityInDir(inputDir, outStat))
    ) {
      throw new UsageError(
        `Output path "${outputPath}" refers to a file inside input directory "${inputDir}".`
      );
    }
  }
}

async function assertDistinctOutputs(outPath, jsonPath) {
  const resolvedOut = path.resolve(outPath);
  const resolvedJson = path.resolve(jsonPath);
  if (
    normalizePathForComparison(resolvedOut) ===
    normalizePathForComparison(resolvedJson)
  ) {
    throw new UsageError(
      `--out and --json must not point to the same path ("${outPath}").`
    );
  }

  const canonicalOut = await resolveCanonicalPath(outPath);
  const canonicalJson = await resolveCanonicalPath(jsonPath);
  if (
    normalizePathForComparison(canonicalOut) ===
    normalizePathForComparison(canonicalJson)
  ) {
    throw new UsageError(
      `--out and --json resolve to the same path ("${canonicalOut}").`
    );
  }

  const outStat = await tryStatFileIdentity(outPath);
  const jsonStat = await tryStatFileIdentity(jsonPath);
  if (
    outStat !== null &&
    jsonStat !== null &&
    outStat.ino !== 0n &&
    outStat.dev === jsonStat.dev &&
    outStat.ino === jsonStat.ino
  ) {
    throw new UsageError("--out and --json refer to the same file.");
  }
}

function collectInputPaths(configPath, config, assetPaths) {
  const inputFiles = [configPath, ...assetPaths];
  const inputDirs = [];

  for (const project of config.projects) {
    if (project.githubDir !== undefined) {
      inputDirs.push(project.githubDir);
    }
    if (project.analytics !== undefined) {
      inputFiles.push(project.analytics);
    }
    if (project.activity !== undefined) {
      inputFiles.push(project.activity);
    }
    if (project.competitors !== undefined) {
      inputFiles.push(project.competitors);
    }
    for (const round of project.rounds) {
      inputFiles.push(round.csv);
      if (round.sources !== undefined) {
        inputFiles.push(round.sources);
      }
    }
    for (const audit of project.audits) {
      inputFiles.push(audit.file);
    }
  }

  return { inputFiles, inputDirs };
}

async function writeFilesAtomicallyOwnerOnly(targets) {
  const staged = [];

  try {
    for (const target of targets) {
      const targetDir = path.dirname(target.path);
      await mkdir(targetDir, { recursive: true, mode: 0o700 });

      const tempName = `.${path.basename(target.path)}.tmp-${process.pid}-${randomBytes(8).toString("hex")}`;
      const tempPath = path.join(targetDir, tempName);

      // Create exclusively with owner-only permissions so pre-existing symlinks cannot be followed.
      const handle = await open(tempPath, "wx", 0o600);
      staged.push({ tempPath, finalPath: target.path });
      try {
        await handle.chmod(0o600);
        await handle.writeFile(target.content, "utf8");
        await handle.sync();
      } finally {
        await handle.close();
      }
    }

    for (const item of staged) {
      await rename(item.tempPath, item.finalPath);
      item.committed = true;
    }
  } catch (err) {
    for (const item of staged) {
      if (!item.committed) {
        await unlink(item.tempPath).catch(() => {});
      }
    }
    throw err;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function serializeJsonForHtml(value) {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function renderDashboardHtml(data, styleCss, browserContents) {
  const escapedTitle = escapeHtml(data.title);
  const escapedLang = escapeHtml(data.lang);
  const embeddedJson = serializeJsonForHtml(data);
  const combinedScript = browserContents.join("\n");

  return [
    "<!DOCTYPE html>",
    `<html lang="${escapedLang}">`,
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<meta http-equiv="Content-Security-Policy" content="${CSP_POLICY}">`,
    `<title>${escapedTitle}</title>`,
    "<style>",
    styleCss,
    "</style>",
    "</head>",
    "<body>",
    '<div id="app"></div>',
    `<script id="dashboard-data" type="application/json">${embeddedJson}</script>`,
    "<script>",
    "(function () {",
    '"use strict";',
    combinedScript,
    "})();",
    "</script>",
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

function normalizeInitialPeriod(value) {
  if (value === undefined) {
    return DEFAULT_PERIOD;
  }
  if (typeof value === "number" && SUPPORTED_PERIOD_NUMBERS.has(value)) {
    return value;
  }
  throw new DashboardError(
    'Invalid "initialPeriod": expected one of 7, 28, 30.'
  );
}

export async function buildDashboardData(config, options) {
  const initialPeriod = normalizeInitialPeriod(
    options.initialPeriod !== undefined ? options.initialPeriod : options.period
  );
  const projects = [];

  for (const project of config.projects) {
    const rawGithub =
      project.githubDir !== undefined && project.repo !== undefined
        ? await readGithub(project.repo, project.githubDir)
        : null;
    const github = whitelistGithub(rawGithub, project.id);

    const rawRounds =
      project.rounds.length > 0 ? await loadRounds(project.rounds) : [];
    const rounds = whitelistRounds(rawRounds, project.id);

    const rawAudits =
      project.audits.length > 0 ? await loadAudits(project.audits) : [];
    const audits = whitelistAudits(rawAudits, project.id);

    const metricPaths = {};
    if (project.analytics !== undefined) {
      metricPaths.analytics = project.analytics;
    }
    if (project.activity !== undefined) {
      metricPaths.activity = project.activity;
    }
    if (project.competitors !== undefined) {
      metricPaths.competitors = project.competitors;
    }

    const rawMetrics = await loadMetrics(metricPaths, github, options.asOf);
    if (!isPlainObject(rawMetrics)) {
      throw new DashboardError(
        `Invalid metrics result for project "${project.id}": expected an object.`
      );
    }

    const periods = whitelistPeriods(rawMetrics.periods, project.id);
    const competitors = whitelistCompetitors(
      rawMetrics.competitors,
      project.id
    );

    const events = project.events.map((ev) => {
      const entry = { date: ev.date, title: ev.title };
      if (ev.detail !== undefined) {
        entry.detail = ev.detail;
      }
      return entry;
    });

    const projectOut = {
      id: project.id,
      name: project.name,
    };
    if (project.repo !== undefined) {
      projectOut.repo = project.repo;
    }
    if (project.site !== undefined) {
      projectOut.site = project.site;
    }
    projectOut.github = github;
    projectOut.periods = periods;
    projectOut.rounds = rounds;
    projectOut.audits = audits;
    projectOut.events = events;
    projectOut.competitors = competitors;

    projects.push(projectOut);
  }

  return {
    schemaVersion: SCHEMA_VERSION,
    title: config.title,
    generatedAt: (options.now ?? new Date()).toISOString(),
    asOf: options.asOf,
    lang: options.lang,
    initialPeriod,
    projects,
  };
}

async function readDashboardAssets() {
  const stylePath = fileURLToPath(new URL(`./${STYLE_ASSET_FILE}`, import.meta.url));
  const browserPaths = BROWSER_ASSET_FILES.map((rel) =>
    fileURLToPath(new URL(`./${rel}`, import.meta.url))
  );

  const [styleCss, ...browserContents] = await Promise.all([
    readFile(stylePath, "utf8"),
    ...browserPaths.map((filePath) => readFile(filePath, "utf8")),
  ]);

  return {
    assetPaths: [stylePath, ...browserPaths],
    styleCss,
    browserContents,
  };
}

export async function runCli(argv) {
  const parsed = parseArgs(argv);

  if (parsed.kind === "help") {
    process.stdout.write(getHelpText());
    return;
  }

  if (parsed.kind === "version") {
    process.stdout.write(`${TOOL_VERSION}\n`);
    return;
  }

  if (parsed.kind === "sync") {
    await syncGithub(parsed.repo, parsed.dir);
    process.stdout.write(
      `Synced GitHub snapshot for ${parsed.repo} into ${parsed.dir}.\n`
    );
    return;
  }

  // parsed.kind === "build"
  let rawConfigText;
  try {
    rawConfigText = await readFile(parsed.configPath, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DashboardError(
      `Failed to read config file "${parsed.configPath}": ${msg}`
    );
  }

  let parsedConfigJson;
  try {
    parsedConfigJson = JSON.parse(rawConfigText);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new DashboardError(
      `Malformed JSON in config file "${parsed.configPath}": ${msg}`
    );
  }

  const config = validateConfig(parsedConfigJson, parsed.configPath);
  const { assetPaths, styleCss, browserContents } = await readDashboardAssets();
  const { inputFiles, inputDirs } = collectInputPaths(
    parsed.configPath,
    config,
    assetPaths
  );

  await assertOutputSafe(parsed.outPath, inputFiles, inputDirs);
  if (parsed.jsonPath !== undefined) {
    await assertOutputSafe(parsed.jsonPath, inputFiles, inputDirs);
    await assertDistinctOutputs(parsed.outPath, parsed.jsonPath);
  }

  // Load, validate, and render everything in memory before touching destination files.
  const dashboardData = await buildDashboardData(config, {
    asOf: parsed.asOf,
    lang: parsed.lang,
    initialPeriod: parsed.period,
  });
  const html = renderDashboardHtml(dashboardData, styleCss, browserContents);

  const writeTargets = [{ path: parsed.outPath, content: html }];
  if (parsed.jsonPath !== undefined) {
    writeTargets.push({
      path: parsed.jsonPath,
      content: `${JSON.stringify(dashboardData, null, 2)}\n`,
    });
  }

  await writeFilesAtomicallyOwnerOnly(writeTargets);
  process.stdout.write(`Built dashboard HTML at ${parsed.outPath}.\n`);
  if (parsed.jsonPath !== undefined) {
    process.stdout.write(`Wrote dashboard JSON at ${parsed.jsonPath}.\n`);
  }
}

function isMainModule() {
  if (!process.argv[1]) {
    return false;
  }
  const currentFile = fileURLToPath(import.meta.url);
  try {
    return realpathSync(process.argv[1]) === realpathSync(currentFile);
  } catch {
    return path.resolve(process.argv[1]) === path.resolve(currentFile);
  }
}

if (isMainModule()) {
  runCli(process.argv.slice(2)).catch((err) => {
    if (err instanceof UsageError) {
      process.stderr.write(`Usage error: ${err.message}\n`);
      process.exitCode = 2;
      return;
    }
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    process.exitCode = 1;
  });
}
