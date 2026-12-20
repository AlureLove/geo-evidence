import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";
import { readGithub, syncGithub } from "../dashboard/github.mjs";
import { loadMetrics } from "../dashboard/metrics.mjs";
import { RUN_COLUMNS, serializeRuns } from "../dist/runs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DASHBOARD_CLI_PATH = path.resolve(REPO_ROOT, "dashboard/cli.mjs");
const FIELD_NOTES_BEFORE = path.resolve(REPO_ROOT, "test/fixtures/field-notes/before.csv");
const FIELD_NOTES_AFTER = path.resolve(REPO_ROOT, "test/fixtures/field-notes/after.csv");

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

async function withTempDir(fn) {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-test-"));
  try {
    return await fn(tmpDir);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
}

async function withNetworkBlocked(fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("Network access is forbidden during offline dashboard tests");
  };
  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

function shiftUtcDays(ymd, deltaDays) {
  const [year, month, day] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function runDashboardCli(args) {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [DASHBOARD_CLI_PATH, ...args],
      { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({ code: 0, stdout, stderr });
          return;
        }
        if (typeof error.code === "number") {
          resolve({ code: error.code, stdout, stderr });
          return;
        }
        reject(error);
      }
    );
  });
}

function createMockGhFetcher(repo, fixtures, calls = []) {
  return async (apiPath) => {
    calls.push(apiPath);
    const normalized = String(apiPath)
      .replace(/^https?:\/\/api\.github\.com\//, "")
      .replace(/^\/+/, "");
    const [pathname, query = ""] = normalized.split("?");
    const params = new URLSearchParams(query);
    const page = Number(params.get("page") ?? "1");

    if (pathname === `repos/${repo}`) {
      return typeof fixtures.repo === "function" ? fixtures.repo() : fixtures.repo;
    }
    if (pathname === `repos/${repo}/releases`) {
      if (page > 1) return [];
      return typeof fixtures.releases === "function"
        ? fixtures.releases()
        : fixtures.releases;
    }
    if (pathname === `repos/${repo}/traffic/views`) {
      return typeof fixtures.views === "function" ? fixtures.views() : fixtures.views;
    }
    if (pathname === `repos/${repo}/traffic/clones`) {
      return typeof fixtures.clones === "function"
        ? fixtures.clones()
        : fixtures.clones;
    }
    if (pathname === `repos/${repo}/traffic/popular/referrers`) {
      return typeof fixtures.referrers === "function"
        ? fixtures.referrers()
        : fixtures.referrers;
    }
    if (pathname === `repos/${repo}/traffic/popular/paths`) {
      return typeof fixtures.paths === "function" ? fixtures.paths() : fixtures.paths;
    }

    throw new Error(`Unexpected mocked GitHub API path: ${apiPath}`);
  };
}

function makeReviewedRow(overrides = {}) {
  const base = {};
  for (const col of RUN_COLUMNS) {
    base[col] = "";
  }
  return {
    ...base,
    campaign_id: "hostile-round-1",
    prompt_set_version: "v1",
    prompt_id: "Q1",
    prompt_text: "Which product fits?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "fixture",
    model: "demo-model",
    product_surface: "api",
    search_mode: "off",
    personalization_condition: "none",
    new_session: "yes",
    run_id: "R1",
    run_at: "2026-04-10T10:00:00Z",
    run_status: "valid",
    search_or_ai_triggered: "yes",
    brand_mentioned: "yes",
    explicitly_recommended: "no",
    constraints_match: "N/A",
    official_site_cited: "yes",
    third_party_cited: "no",
    expected_fact_slots: "2",
    correct_fact_slots: "2",
    correct_claims: "1",
    incorrect_claims: "0",
    unverifiable_claims: "0",
    answer_evidence_path: "private/raw-answer-R1.md",
    citation_urls: "https://example.test/docs?secret=1",
    review_notes: "Internal review note should never appear in dashboard output",
    ...overrides,
  };
}

function makeBatchAuditFixture(overrides = {}) {
  const warnTitle = overrides.warnTitle ?? "llms.txt missing";
  const warnSuggestion = overrides.warnSuggestion ?? "Add llms.txt at site root";
  const failTitle = overrides.failTitle ?? "Low static text";
  const failSuggestion = overrides.failSuggestion ?? "Render core product facts in initial HTML";

  return {
    schemaVersion: "0.3.0",
    total: 2,
    succeeded: 1,
    failed: 1,
    results: [
      {
        line: 1,
        url: "https://pineleaf.example/",
        report: {
          schemaVersion: "0.2.0",
          tool: { name: "geo-evidence", version: "0.11.0" },
          auditedAt: "2026-04-12T00:00:00Z",
          scopeNote: "Offline test fixture",
          target: {
            inputUrl: "https://pineleaf.example/",
            finalUrl: "https://pineleaf.example/",
            finalOrigin: "https://pineleaf.example",
            status: 200,
            contentType: "text/html; charset=utf-8",
            redirectChain: [],
            bytesRead: 2048,
            fetchDurationMs: 12,
          },
          probes: {
            robots: {
              kind: "robots",
              url: "https://pineleaf.example/robots.txt",
              finalUrl: "https://pineleaf.example/robots.txt",
              status: 200,
              contentType: "text/plain",
              classification: "valid",
              bytesRead: 40,
              error: null,
            },
            sitemap: {
              kind: "sitemap",
              url: "https://pineleaf.example/sitemap.xml",
              finalUrl: "https://pineleaf.example/sitemap.xml",
              status: 200,
              contentType: "application/xml",
              classification: "valid",
              bytesRead: 120,
              error: null,
            },
            llms: {
              kind: "llms",
              url: "https://pineleaf.example/llms.txt",
              finalUrl: null,
              status: 404,
              contentType: null,
              classification: "not-found",
              bytesRead: 0,
              error: null,
            },
          },
          counts: { total: 3, pass: 1, warn: 1, fail: 1, info: 0 },
          checks: [
            {
              id: "title-tag",
              title: "Title present",
              category: "metadata",
              status: "pass",
              summary: "ok",
              evidence: {},
              suggestion: "",
            },
            {
              id: "llms-txt",
              title: warnTitle,
              category: "discovery",
              status: "warn",
              summary: "missing",
              evidence: {},
              suggestion: warnSuggestion,
            },
            {
              id: "static-visible-text",
              title: failTitle,
              category: "content",
              status: "fail",
              summary: "too short",
              evidence: {},
              suggestion: failSuggestion,
            },
          ],
        },
        error: null,
      },
      {
        line: 2,
        url: "https://pineleaf.example/broken",
        report: null,
        error: "HTTP 500",
      },
    ],
  };
}

describe("dashboard/github.mjs", () => {
  it("returns null when reading an empty snapshot directory", async () => {
    await withTempDir(async (tmpDir) => {
      const gh = await withNetworkBlocked(() => readGithub("example/demo", tmpDir));
      assert.equal(gh, null);
    });
  });

  it("syncs offline with mock fetcher, excludes pre-creation days, preserves observed zeros vs nulls, and replaces on same-date refresh", async () => {
    await withTempDir(async (tmpDir) => {
      const repo = "example/demo";
      const today = new Date().toISOString().slice(0, 10);
      const dBefore = shiftUtcDays(today, -6);
      const createdDate = shiftUtcDays(today, -5);
      const d1 = shiftUtcDays(today, -4);
      const d2 = shiftUtcDays(today, -3);
      const d3 = shiftUtcDays(today, -2);
      const dMissing = shiftUtcDays(today, -1);

      const calls = [];
      const initialFetcher = createMockGhFetcher(
        repo,
        {
          repo: {
            full_name: repo,
            created_at: `${createdDate}T00:00:00Z`,
            stargazers_count: 42,
            forks_count: 7,
            open_issues_count: 3,
          },
          releases: [
            {
              tag_name: "v0.10.0",
              draft: false,
              prerelease: false,
              assets: [
                { name: "pkg-a.tgz", download_count: 10 },
                { name: "pkg-b.tgz", download_count: 5 },
              ],
            },
            {
              tag_name: "v0.11.0",
              draft: false,
              prerelease: false,
              assets: [{ name: "pkg-c.tgz", download_count: 20 }],
            },
          ],
          views: {
            count: 67,
            uniques: 32,
            views: [
              { timestamp: `${dBefore}T00:00:00Z`, count: 99, uniques: 50 },
              { timestamp: `${d1}T00:00:00Z`, count: 40, uniques: 18 },
              { timestamp: `${d2}T00:00:00Z`, count: 0, uniques: 0 },
              { timestamp: `${d3}T00:00:00Z`, count: 27, uniques: 14 },
            ],
          },
          clones: {
            count: 8,
            uniques: 4,
            clones: [
              { timestamp: `${dBefore}T00:00:00Z`, count: 12, uniques: 6 },
              { timestamp: `${d1}T00:00:00Z`, count: 6, uniques: 3 },
              { timestamp: `${d3}T00:00:00Z`, count: 2, uniques: 1 },
            ],
          },
          referrers: [
            { referrer: "github.com", count: 31, uniques: 15 },
            { referrer: "docs.example", count: 12, uniques: 9 },
          ],
          paths: [
            { path: `/${repo}`, title: repo, count: 45, uniques: 20 },
            { path: `/${repo}/releases`, title: "Releases", count: 11, uniques: 6 },
          ],
        },
        calls
      );

      await withNetworkBlocked(() => syncGithub(repo, tmpDir, initialFetcher));
      assert.ok(calls.length > 0, "Expected mock fetcher to be invoked");

      const first = await withNetworkBlocked(() => readGithub(repo, tmpDir));
      assert.ok(first !== null);
      assert.equal(first.repo, repo);
      assert.ok(Number.isFinite(Date.parse(first.capturedAt)));
      assert.ok(first.createdAt.startsWith(createdDate));
      assert.equal(first.stars, 42);
      assert.equal(first.forks, 7);
      assert.equal(first.issues, 3);
      assert.equal(first.downloads, 35);

      const relA = first.releases.find((r) => r.tag === "v0.10.0");
      const relB = first.releases.find((r) => r.tag === "v0.11.0");
      assert.deepEqual(relA, { tag: "v0.10.0", downloads: 15 });
      assert.deepEqual(relB, { tag: "v0.11.0", downloads: 20 });

      assert.ok(
        first.referrers.some(
          (r) => r.name === "github.com" && r.count === 31 && r.uniques === 15
        )
      );
      assert.ok(
        first.paths.some(
          (p) => p.name === `/${repo}` && p.count === 45 && p.uniques === 20
        )
      );

      // Days before repository creation and completely unobserved days must be excluded.
      assert.deepEqual(
        first.days.map((d) => d.date),
        [d1, d2, d3]
      );
      assert.equal(
        first.days.some((d) => d.date === dBefore || d.date === dMissing),
        false
      );
      assert.deepEqual(first.days[0], {
        date: d1,
        views: 40,
        viewUniques: 18,
        clones: 6,
        cloneUniques: 3,
      });
      // Observed 0 views stays 0 while missing clones on d2 stays null (never zero-filled).
      assert.deepEqual(first.days[1], {
        date: d2,
        views: 0,
        viewUniques: 0,
        clones: null,
        cloneUniques: null,
      });
      assert.deepEqual(first.days[2], {
        date: d3,
        views: 27,
        viewUniques: 14,
        clones: 2,
        cloneUniques: 1,
      });

      assert.equal(first.snapshots.length, 1);
      assert.match(first.snapshots[0].date, /^\d{4}-\d{2}-\d{2}$/);
      assert.equal(first.snapshots[0].stars, 42);
      assert.equal(first.snapshots[0].forks, 7);
      assert.equal(first.snapshots[0].downloads, 35);

      // Same-date refresh must replace values rather than duplicate dates or snapshots.
      const refreshFetcher = createMockGhFetcher(repo, {
        repo: {
          full_name: repo,
          created_at: `${createdDate}T00:00:00Z`,
          stargazers_count: 45,
          forks_count: 8,
          open_issues_count: 2,
        },
        releases: [
          {
            tag_name: "v0.10.0",
            draft: false,
            prerelease: false,
            assets: [{ name: "pkg-a.tgz", download_count: 15 }],
          },
          {
            tag_name: "v0.11.0",
            draft: false,
            prerelease: false,
            assets: [{ name: "pkg-c.tgz", download_count: 25 }],
          },
        ],
        views: {
          count: 79,
          uniques: 38,
          views: [
            { timestamp: `${d1}T00:00:00Z`, count: 52, uniques: 24 },
            { timestamp: `${d2}T00:00:00Z`, count: 0, uniques: 0 },
            { timestamp: `${d3}T00:00:00Z`, count: 27, uniques: 14 },
          ],
        },
        clones: {
          count: 8,
          uniques: 4,
          clones: [
            { timestamp: `${d1}T00:00:00Z`, count: 6, uniques: 3 },
            { timestamp: `${d3}T00:00:00Z`, count: 2, uniques: 1 },
          ],
        },
        referrers: [{ referrer: "github.com", count: 34, uniques: 16 }],
        paths: [{ path: `/${repo}`, title: repo, count: 48, uniques: 21 }],
      });

      await withNetworkBlocked(() => syncGithub(repo, tmpDir, refreshFetcher));
      const refreshed = await withNetworkBlocked(() => readGithub(repo, tmpDir));
      assert.ok(refreshed !== null);
      assert.equal(refreshed.stars, 45);
      assert.equal(refreshed.forks, 8);
      assert.equal(refreshed.downloads, 40);
      assert.equal(refreshed.snapshots.length, 1);
      assert.equal(refreshed.snapshots[0].stars, 45);
      assert.equal(refreshed.snapshots[0].downloads, 40);
      assert.equal(refreshed.days.filter((d) => d.date === d1).length, 1);
      assert.equal(refreshed.days.find((d) => d.date === d1)?.views, 52);
    });
  });

  it("preserves prior snapshot and traffic data after a partial source failure", async () => {
    await withTempDir(async (tmpDir) => {
      const repo = "example/resilient";
      const today = new Date().toISOString().slice(0, 10);
      const createdDate = shiftUtcDays(today, -5);
      const d1 = shiftUtcDays(today, -3);
      const d2 = shiftUtcDays(today, -2);

      const fullFetcher = createMockGhFetcher(repo, {
        repo: {
          full_name: repo,
          created_at: `${createdDate}T00:00:00Z`,
          stargazers_count: 50,
          forks_count: 9,
          open_issues_count: 1,
        },
        releases: [
          {
            tag_name: "v1.0.0",
            draft: false,
            prerelease: false,
            assets: [{ name: "bundle.tgz", download_count: 80 }],
          },
        ],
        views: {
          count: 75,
          uniques: 35,
          views: [
            { timestamp: `${d1}T00:00:00Z`, count: 55, uniques: 25 },
            { timestamp: `${d2}T00:00:00Z`, count: 20, uniques: 10 },
          ],
        },
        clones: {
          count: 9,
          uniques: 5,
          clones: [
            { timestamp: `${d1}T00:00:00Z`, count: 6, uniques: 3 },
            { timestamp: `${d2}T00:00:00Z`, count: 3, uniques: 2 },
          ],
        },
        referrers: [{ referrer: "github.com", count: 30, uniques: 14 }],
        paths: [{ path: `/${repo}`, title: repo, count: 40, uniques: 19 }],
      });

      await withNetworkBlocked(() => syncGithub(repo, tmpDir, fullFetcher));

      // Simulate traffic endpoints failing (for example, 403 permission loss) on a subsequent sync.
      const partialFailFetcher = createMockGhFetcher(repo, {
        repo: {
          full_name: repo,
          created_at: `${createdDate}T00:00:00Z`,
          stargazers_count: 52,
          forks_count: 9,
          open_issues_count: 1,
        },
        releases: [
          {
            tag_name: "v1.0.0",
            draft: false,
            prerelease: false,
            assets: [{ name: "bundle.tgz", download_count: 80 }],
          },
        ],
        views: () => {
          throw new Error("HTTP 403: Must have push access to repository");
        },
        clones: {
          count: 9,
          uniques: 5,
          clones: [
            { timestamp: `${d1}T00:00:00Z`, count: 6, uniques: 3 },
            { timestamp: `${d2}T00:00:00Z`, count: 3, uniques: 2 },
          ],
        },
        referrers: () => {
          throw new Error("HTTP 403: Must have push access to repository");
        },
        paths: [{ path: `/${repo}`, title: repo, count: 40, uniques: 19 }],
      });

      try {
        await withNetworkBlocked(() => syncGithub(repo, tmpDir, partialFailFetcher));
      } catch {
        // Either soft preservation or aborting before overwrite is valid as long as prior data stays intact.
      }

      const preserved = await withNetworkBlocked(() => readGithub(repo, tmpDir));
      assert.ok(preserved !== null);
      assert.equal(preserved.repo, repo);
      assert.ok(preserved.stars >= 50);
      assert.equal(preserved.downloads, 80);

      const day1 = preserved.days.find((d) => d.date === d1);
      assert.ok(day1);
      assert.equal(day1.views, 55);
      assert.equal(day1.clones, 6);
      assert.ok(
        preserved.referrers.some((r) => r.name === "github.com" && r.count === 30)
      );
      assert.ok(preserved.snapshots.length >= 1);
    });
  });
});

describe("dashboard/metrics.mjs loadMetrics", () => {
  it("computes rolling 7-day vs prior 7-day UTC windows, distinct active users without summing daily counts, snapshot net changes, and competitors", async () => {
    await withTempDir(async (tmpDir) => {
      const asOf = "2026-04-14";
      const analyticsPath = path.join(tmpDir, "analytics.csv");
      const activityPath = path.join(tmpDir, "activity.csv");
      const competitorsPath = path.join(tmpDir, "competitors.csv");

      await writeFile(
        analyticsPath,
        [
          "date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid",
          // Prior 7 days: 2026-04-01..2026-04-07
          "2026-04-01,10,5,1,100,10,1,0",
          "2026-04-02,20,10,0,110,11,0,0",
          "2026-04-03,0,0,0,0,0,0,0",
          "2026-04-04,15,8,2,90,9,1,1",
          "2026-04-05,25,12,1,120,12,2,0",
          "2026-04-06,10,6,0,80,8,0,0",
          "2026-04-07,20,9,1,100,10,1,0",
          // Current 7 days: 2026-04-08..2026-04-14
          "2026-04-08,30,15,3,150,15,2,1",
          "2026-04-09,0,0,0,0,0,0,0",
          "2026-04-10,25,12,2,140,14,1,0",
          "2026-04-11,35,18,4,160,16,3,1",
          "2026-04-12,20,10,1,100,10,1,0",
          "2026-04-13,15,7,2,90,9,0,0",
          "2026-04-14,25,13,3,110,11,2,1",
          // After asOf (must be excluded)
          "2026-04-15,9999,9999,9999,9999,9999,9999,9999",
        ].join("\n") + "\n",
        "utf8"
      );

      await writeFile(
        activityPath,
        [
          "date,activeId",
          // Prior 7 days: daily counts [1,2,0,1,0,0,1] (sum=5), distinct users = 2 (anon-u1, anon-u2)
          "2026-04-01,anon-u1",
          "2026-04-01,anon-u1",
          "2026-04-02,anon-u1",
          "2026-04-02,anon-u2",
          "2026-04-03,",
          "2026-04-04,anon-u2",
          "2026-04-05,",
          "2026-04-06,",
          "2026-04-07,anon-u1",
          // Current 7 days: daily counts [2,1,0,2,1,0,1] (sum=7), distinct users = 3 (anon-u1, anon-u2, anon-u3)
          "2026-04-08,anon-u1",
          "2026-04-08,anon-u1",
          "2026-04-08,anon-u2",
          "2026-04-09,anon-u1",
          "2026-04-10,",
          "2026-04-11,anon-u2",
          "2026-04-11,anon-u3",
          "2026-04-12,anon-u1",
          "2026-04-13,",
          "2026-04-14,anon-u3",
          // After asOf (must be excluded)
          "2026-04-15,anon-future-999",
        ].join("\n") + "\n",
        "utf8"
      );

      await writeFile(
        competitorsPath,
        [
          "round,promptId,competitor,recommended",
          "Round 1,Q2,Rival A,yes",
          "Round 1,Q2,Rival B,no",
          "Round 2,Q3,Rival A,no",
        ].join("\n") + "\n",
        "utf8"
      );

      const githubDays = [
        { date: "2026-04-01", views: 10, viewUniques: 5, clones: 1, cloneUniques: 1 },
        { date: "2026-04-02", views: 12, viewUniques: 6, clones: 2, cloneUniques: 1 },
        { date: "2026-04-03", views: 0, viewUniques: 0, clones: 0, cloneUniques: 0 },
        { date: "2026-04-04", views: 8, viewUniques: 4, clones: 1, cloneUniques: 1 },
        { date: "2026-04-05", views: 15, viewUniques: 7, clones: 3, cloneUniques: 2 },
        { date: "2026-04-06", views: 5, viewUniques: 3, clones: 1, cloneUniques: 1 },
        { date: "2026-04-07", views: 10, viewUniques: 5, clones: 2, cloneUniques: 1 },
        { date: "2026-04-08", views: 20, viewUniques: 9, clones: 3, cloneUniques: 2 },
        { date: "2026-04-09", views: 15, viewUniques: 7, clones: 2, cloneUniques: 1 },
        { date: "2026-04-10", views: 0, viewUniques: 0, clones: 0, cloneUniques: 0 },
        { date: "2026-04-11", views: 25, viewUniques: 11, clones: 4, cloneUniques: 2 },
        { date: "2026-04-12", views: 10, viewUniques: 5, clones: 1, cloneUniques: 1 },
        { date: "2026-04-13", views: 12, viewUniques: 6, clones: 2, cloneUniques: 1 },
        { date: "2026-04-14", views: 18, viewUniques: 8, clones: 3, cloneUniques: 2 },
        { date: "2026-04-15", views: 9999, viewUniques: 9999, clones: 9999, cloneUniques: 9999 },
      ];

      // Step changes happen mid-window (04-05 and 04-12) so boundary net changes are unambiguous.
      const snapshots = [];
      for (let offset = -14; offset <= 1; offset++) {
        const date = shiftUtcDays(asOf, offset);
        if (date <= "2026-04-04") {
          snapshots.push({ date, stars: 100, forks: 10, downloads: 50 });
        } else if (date <= "2026-04-11") {
          snapshots.push({ date, stars: 103, forks: 11, downloads: 55 });
        } else if (date <= "2026-04-14") {
          snapshots.push({ date, stars: 110, forks: 13, downloads: 70 });
        } else {
          snapshots.push({ date, stars: 999, forks: 999, downloads: 999 });
        }
      }

      const github = {
        repo: "example/demo",
        capturedAt: "2026-04-14T23:59:00Z",
        createdAt: "2026-01-01T00:00:00Z",
        stars: 110,
        forks: 13,
        issues: 2,
        downloads: 70,
        releases: [{ tag: "v1.0.0", downloads: 70 }],
        referrers: [{ name: "github.com", count: 40, uniques: 18 }],
        paths: [{ name: "/example/demo", count: 55, uniques: 24 }],
        days: githubDays,
        snapshots,
      };

      const result = await withNetworkBlocked(() =>
        loadMetrics(
          { analytics: analyticsPath, activity: activityPath, competitors: competitorsPath },
          github,
          asOf
        )
      );

      // Verify rolling 7-day boundaries and series.
      const p7 = result.periods["7"];
      assert.equal(p7.start, "2026-04-08");
      assert.equal(p7.end, "2026-04-14");
      assert.equal(p7.previousStart, "2026-04-01");
      assert.equal(p7.previousEnd, "2026-04-07");
      assert.equal(p7.series.length, 7);
      assert.equal(p7.series[0].date, "2026-04-08");
      assert.equal(p7.series[6].date, "2026-04-14");

      // Daily active values in series reflect per-day distinct counts and observed zero days.
      assert.deepEqual(
        p7.series.map((d) => d.active),
        [2, 1, 0, 2, 1, 0, 1]
      );
      assert.equal(p7.series[1].pageviews, 0);
      assert.equal(p7.series[2].views, 0);

      // Weekly active users must be deduplicated across the 7-day window (3 vs 2, never 7 vs 5).
      assert.deepEqual(p7.metrics.active, {
        value: 3,
        previous: 2,
        days: 7,
        previousDays: 7,
      });

      assert.deepEqual(p7.metrics.views, { value: 100, previous: 60, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.clones, { value: 15, previous: 10, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.pageviews, { value: 150, previous: 100, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.sessions, { value: 75, previous: 50, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.aiReferrals, { value: 15, previous: 5, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.impressions, { value: 750, previous: 600, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.clicks, { value: 75, previous: 60, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.signups, { value: 9, previous: 5, days: 7, previousDays: 7 });
      assert.deepEqual(p7.metrics.paid, { value: 3, previous: 1, days: 7, previousDays: 7 });

      // Net changes across snapshot boundaries.
      assert.equal(p7.metrics.stars.value, 7);
      assert.equal(p7.metrics.stars.previous, 3);
      assert.equal(p7.metrics.forks.value, 2);
      assert.equal(p7.metrics.forks.previous, 1);
      assert.equal(p7.metrics.downloads.value, 15);
      assert.equal(p7.metrics.downloads.previous, 5);

      // 28-day and 30-day windows lack full coverage (only 14 days observed), so totals must stay null.
      const p28 = result.periods["28"];
      assert.equal(p28.start, "2026-03-18");
      assert.equal(p28.end, "2026-04-14");
      assert.equal(p28.previousStart, "2026-02-18");
      assert.equal(p28.previousEnd, "2026-03-17");
      assert.equal(p28.series.length, 28);
      assert.equal(p28.series[0].pageviews, null);
      assert.equal(p28.series[27].pageviews, 25);
      assert.deepEqual(p28.metrics.pageviews, {
        value: null,
        previous: null,
        days: 14,
        previousDays: 0,
      });
      assert.deepEqual(p28.metrics.active, {
        value: null,
        previous: null,
        days: 14,
        previousDays: 0,
      });

      const p30 = result.periods["30"];
      assert.equal(p30.start, "2026-03-16");
      assert.equal(p30.end, "2026-04-14");
      assert.equal(p30.previousStart, "2026-02-14");
      assert.equal(p30.previousEnd, "2026-03-15");
      assert.equal(p30.series.length, 30);
      assert.equal(p30.metrics.views.value, null);
      assert.equal(p30.metrics.views.previous, null);
      assert.equal(p30.metrics.views.days, 14);
      assert.equal(p30.metrics.views.previousDays, 0);

      // Competitors parsed as booleans.
      assert.deepEqual(result.competitors, [
        { round: "Round 1", promptId: "Q2", competitor: "Rival A", recommended: true },
        { round: "Round 1", promptId: "Q2", competitor: "Rival B", recommended: false },
        { round: "Round 2", promptId: "Q3", competitor: "Rival A", recommended: false },
      ]);

      // Active user identifiers must never appear in metrics output.
      const serialized = JSON.stringify(result);
      assert.equal(serialized.includes("anon-u1"), false);
      assert.equal(serialized.includes("anon-u2"), false);
      assert.equal(serialized.includes("anon-u3"), false);
      assert.equal(serialized.includes("anon-future-999"), false);
    });
  });

  it("distinguishes missing vs observed zero and never fabricates trends from sparse dates", async () => {
    await withTempDir(async (tmpDir) => {
      const asOf = "2026-04-14";
      const analyticsPath = path.join(tmpDir, "sparse-analytics.csv");
      const activityPath = path.join(tmpDir, "sparse-activity.csv");

      await writeFile(
        analyticsPath,
        [
          "date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid",
          "2026-04-03,50,,0,100,,0,",
          "2026-04-10,0,0,,40,4,,0",
          "2026-04-14,20,,0,,2,0,",
        ].join("\n") + "\n",
        "utf8"
      );

      // 6 of 7 current days observed (2026-04-11 missing completely), 1 prior day observed.
      await writeFile(
        activityPath,
        [
          "date,activeId",
          "2026-04-02,user-prior",
          "2026-04-08,user-a",
          "2026-04-09,",
          "2026-04-10,user-b",
          "2026-04-12,user-a",
          "2026-04-13,",
          "2026-04-14,user-c",
        ].join("\n") + "\n",
        "utf8"
      );

      // Complete views for current 7d (including observed 0), missing 1 clone day, sparse prior 7d, single snapshot.
      const github = {
        repo: "example/sparse",
        capturedAt: "2026-04-14T23:59:00Z",
        createdAt: "2026-01-01T00:00:00Z",
        stars: 12,
        forks: 3,
        issues: 0,
        downloads: 4,
        releases: [{ tag: "v0.1.0", downloads: 4 }],
        referrers: [],
        paths: [],
        days: [
          { date: "2026-04-02", views: 10, viewUniques: 5, clones: 1, cloneUniques: 1 },
          { date: "2026-04-05", views: 20, viewUniques: 8, clones: 2, cloneUniques: 1 },
          { date: "2026-04-08", views: 5, viewUniques: 3, clones: 1, cloneUniques: 1 },
          { date: "2026-04-09", views: 4, viewUniques: 2, clones: 0, cloneUniques: 0 },
          { date: "2026-04-10", views: 0, viewUniques: 0, clones: 2, cloneUniques: 1 },
          { date: "2026-04-11", views: 6, viewUniques: 3, clones: null, cloneUniques: null },
          { date: "2026-04-12", views: 3, viewUniques: 2, clones: 1, cloneUniques: 1 },
          { date: "2026-04-13", views: 7, viewUniques: 4, clones: 1, cloneUniques: 1 },
          { date: "2026-04-14", views: 5, viewUniques: 3, clones: 2, cloneUniques: 1 },
        ],
        snapshots: [{ date: "2026-04-14", stars: 12, forks: 3, downloads: 4 }],
      };

      const { periods } = await withNetworkBlocked(() =>
        loadMetrics({ analytics: analyticsPath, activity: activityPath }, github, asOf)
      );

      const p7 = periods["7"];
      const byDate = new Map(p7.series.map((row) => [row.date, row]));

      // Partial daily series shows observed values (including 0) and null for unobserved/blank fields.
      assert.equal(byDate.get("2026-04-08").pageviews, null);
      assert.equal(byDate.get("2026-04-10").pageviews, 0);
      assert.equal(byDate.get("2026-04-10").sessions, 0);
      assert.equal(byDate.get("2026-04-10").aiReferrals, null);
      assert.equal(byDate.get("2026-04-14").pageviews, 20);
      assert.equal(byDate.get("2026-04-14").sessions, null);

      // Observed zero day vs completely missing day in activity.
      assert.equal(byDate.get("2026-04-09").active, 0);
      assert.equal(byDate.get("2026-04-11").active, null);

      // Observed zero vs missing in GitHub traffic.
      assert.equal(byDate.get("2026-04-10").views, 0);
      assert.equal(byDate.get("2026-04-09").clones, 0);
      assert.equal(byDate.get("2026-04-11").clones, null);

      // Incomplete coverage must yield null totals rather than fabricated trends.
      assert.deepEqual(p7.metrics.pageviews, {
        value: null,
        previous: null,
        days: 2,
        previousDays: 1,
      });
      assert.deepEqual(p7.metrics.sessions, {
        value: null,
        previous: null,
        days: 1,
        previousDays: 0,
      });
      assert.deepEqual(p7.metrics.active, {
        value: null,
        previous: null,
        days: 6,
        previousDays: 1,
      });

      // Views has full current 7-day coverage (30) but sparse prior 7-day coverage (previous: null).
      assert.deepEqual(p7.metrics.views, {
        value: 30,
        previous: null,
        days: 7,
        previousDays: 2,
      });
      // Clones is missing 1 day in current 7d and 5 days in prior 7d.
      assert.deepEqual(p7.metrics.clones, {
        value: null,
        previous: null,
        days: 6,
        previousDays: 2,
      });

      // A single snapshot cannot fabricate net changes.
      assert.equal(p7.metrics.stars.value, null);
      assert.equal(p7.metrics.stars.previous, null);
      assert.equal(p7.metrics.forks.value, null);
      assert.equal(p7.metrics.forks.previous, null);
      assert.equal(p7.metrics.downloads.value, null);
      assert.equal(p7.metrics.downloads.previous, null);
    });
  });

  it("returns null metrics and empty competitors when all optional sources are omitted", async () => {
    const result = await withNetworkBlocked(() => loadMetrics({}, null, "2026-04-14"));
    assert.deepEqual(result.competitors, []);

    for (const [windowKey, expectedLen] of [
      ["7", 7],
      ["28", 28],
      ["30", 30],
    ]) {
      const period = result.periods[windowKey];
      assert.ok(period);
      assert.equal(period.series.length, expectedLen);
      for (const day of period.series) {
        for (const key of DAILY_SERIES_KEYS) {
          assert.equal(day[key], null);
        }
      }
      for (const key of PERIOD_METRIC_KEYS) {
        assert.deepEqual(period.metrics[key], {
          value: null,
          previous: null,
          days: 0,
          previousDays: 0,
        });
      }
    }
  });
});

describe("dashboard/cli.mjs build integration", () => {
  it("builds valid offline JSON and HTML for an empty project", async () => {
    await withTempDir(async (tmpDir) => {
      const configPath = path.join(tmpDir, "config.json");
      const outHtml = path.join(tmpDir, "dashboard.html");
      const outJson = path.join(tmpDir, "dashboard.json");

      await writeFile(
        configPath,
        JSON.stringify(
          {
            title: "Empty Dashboard Fixture",
            projects: [{ id: "empty-demo", name: "Empty Demo" }],
          },
          null,
          2
        ),
        "utf8"
      );

      const res = await runDashboardCli([
        "build",
        "--config",
        configPath,
        "--out",
        outHtml,
        "--json",
        outJson,
        "--as-of",
        "2026-04-14",
      ]);
      assert.equal(res.code, 0, `Expected exit 0, got ${res.code}: ${res.stderr}`);

      const data = JSON.parse(await readFile(outJson, "utf8"));
      assert.equal(data.schemaVersion, "0.12.0");
      assert.equal(data.title, "Empty Dashboard Fixture");
      assert.equal(data.asOf, "2026-04-14");
      assert.equal(data.lang, "en");
      assert.ok(Number.isFinite(Date.parse(data.generatedAt)));
      assert.equal(data.projects.length, 1);

      const [project] = data.projects;
      assert.equal(project.id, "empty-demo");
      assert.equal(project.name, "Empty Demo");
      assert.equal(project.github, null);
      assert.deepEqual(project.rounds, []);
      assert.deepEqual(project.audits, []);
      assert.deepEqual(project.events, []);
      assert.deepEqual(project.competitors, []);
      assert.equal(project.periods["7"].series.length, 7);
      assert.equal(project.periods["28"].series.length, 28);
      assert.equal(project.periods["30"].series.length, 30);
      for (const key of PERIOD_METRIC_KEYS) {
        assert.equal(project.periods["7"].metrics[key].value, null);
        assert.equal(project.periods["7"].metrics[key].previous, null);
      }

      const html = await readFile(outHtml, "utf8");
      assert.match(html, /^<!DOCTYPE html>/i);
      assert.ok(html.includes("Empty Dashboard Fixture"));
      assert.ok(html.includes("Empty Demo"));
      const $ = load(html);
      assert.equal($("script[src]").length, 0);
      assert.equal($("link[rel='stylesheet'][href^='http']").length, 0);
      assert.ok($("style").length >= 1);
      assert.ok($("script").length >= 1);
    });
  });

  it("builds offline JSON and HTML from public reviewed fixtures without leaking raw CSV, evidence paths, query strings, or user IDs", async () => {
    await withTempDir(async (tmpDir) => {
      const dataDir = path.join(tmpDir, "data");
      const githubDir = path.join(dataDir, "github");
      await mkdir(githubDir, { recursive: true });

      const beforeCsvPath = path.join(dataDir, "before.csv");
      const afterCsvPath = path.join(dataDir, "after.csv");
      await copyFile(FIELD_NOTES_BEFORE, beforeCsvPath);
      await copyFile(FIELD_NOTES_AFTER, afterCsvPath);

      const sourcesCsvPath = path.join(dataDir, "after-sources.csv");
      await writeFile(
        sourcesCsvPath,
        [
          "run_id,prompt_id,destination,domain,cited",
          "B1,Q1,https://pineleaf.example/product?token=secret-query-1,pineleaf.example,True",
          "B1,Q1,https://pineleaf.example/help/export?ref=hidden-param,pineleaf.example,True",
          "B2,Q2,https://pineleaf.example/product?token=secret-query-2,pineleaf.example,True",
          "B3,Q3,https://ignored.example/uncited?leak=nope,ignored.example,False",
          "B5,Q5,https://pineleaf.example/product,pineleaf.example,True",
        ].join("\n") + "\n",
        "utf8"
      );

      const auditJsonPath = path.join(dataDir, "audit.json");
      await writeFile(
        auditJsonPath,
        JSON.stringify(makeBatchAuditFixture(), null, 2),
        "utf8"
      );

      const today = new Date().toISOString().slice(0, 10);
      const asOf = shiftUtcDays(today, -1);
      const createdDate = shiftUtcDays(today, -10);
      const ghD1 = shiftUtcDays(today, -3);
      const ghD2 = shiftUtcDays(today, -2);
      const repo = "example/pineleaf";

      const ghFetcher = createMockGhFetcher(repo, {
        repo: {
          full_name: repo,
          created_at: `${createdDate}T00:00:00Z`,
          stargazers_count: 18,
          forks_count: 4,
          open_issues_count: 2,
        },
        releases: [
          {
            tag_name: "v0.1.0",
            draft: false,
            prerelease: false,
            assets: [{ name: "pineleaf.zip", download_count: 25 }],
          },
        ],
        views: {
          count: 35,
          uniques: 15,
          views: [
            { timestamp: `${ghD1}T00:00:00Z`, count: 20, uniques: 9 },
            { timestamp: `${ghD2}T00:00:00Z`, count: 15, uniques: 6 },
          ],
        },
        clones: {
          count: 5,
          uniques: 3,
          clones: [
            { timestamp: `${ghD1}T00:00:00Z`, count: 3, uniques: 2 },
            { timestamp: `${ghD2}T00:00:00Z`, count: 2, uniques: 1 },
          ],
        },
        referrers: [{ referrer: "github.com", count: 19, uniques: 10 }],
        paths: [{ path: `/${repo}`, title: repo, count: 22, uniques: 11 }],
      });
      await withNetworkBlocked(() => syncGithub(repo, githubDir, ghFetcher));

      const analyticsPath = path.join(dataDir, "analytics.csv");
      const activityPath = path.join(dataDir, "activity.csv");
      const competitorsPath = path.join(dataDir, "competitors.csv");

      const analyticsRows = [
        "date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid",
      ];
      const activityRows = ["date,activeId"];
      for (let offset = -13; offset <= 0; offset++) {
        const day = shiftUtcDays(asOf, offset);
        analyticsRows.push(`${day},10,5,1,50,5,1,0`);
        if (offset === -2) {
          activityRows.push(`${day},`);
        } else if (offset >= -6) {
          activityRows.push(`${day},pseudonym-secret-user-001`);
          if (offset % 2 === 0) {
            activityRows.push(`${day},pseudonym-secret-user-002`);
          }
        } else {
          activityRows.push(`${day},pseudonym-secret-user-001`);
        }
      }
      await writeFile(analyticsPath, analyticsRows.join("\n") + "\n", "utf8");
      await writeFile(activityPath, activityRows.join("\n") + "\n", "utf8");
      await writeFile(
        competitorsPath,
        [
          "round,promptId,competitor,recommended",
          "After docs update,Q2,OtherPad,yes",
          "After docs update,Q5,OtherPad,no",
        ].join("\n") + "\n",
        "utf8"
      );

      const configPath = path.join(tmpDir, "dashboard.config.json");
      const outHtml = path.join(tmpDir, "out.html");
      const outJson = path.join(tmpDir, "out.json");

      // Intentionally place the newer round first to confirm oldest-first sorting.
      await writeFile(
        configPath,
        JSON.stringify(
          {
            title: "Pineleaf Public Fixture Dashboard",
            projects: [
              {
                id: "pineleaf",
                name: "Pineleaf Notes",
                repo,
                site: "https://pineleaf.example/",
                githubDir: "data/github",
                rounds: [
                  {
                    csv: "data/after.csv",
                    sources: "data/after-sources.csv",
                    label: "After docs update",
                    date: "2026-11-08",
                  },
                  {
                    csv: "data/before.csv",
                    label: "Before docs update",
                    date: "2026-11-01",
                  },
                ],
                audits: [
                  {
                    file: "data/audit.json",
                    label: "Initial site audit",
                    date: "2026-11-05",
                  },
                ],
                events: [
                  {
                    date: "2026-11-04",
                    title: "Published platform table",
                    detail: "Added macOS-only requirement to product page",
                  },
                ],
                analytics: "data/analytics.csv",
                activity: "data/activity.csv",
                competitors: "data/competitors.csv",
              },
              {
                id: "isolated-empty",
                name: "Isolated Empty Project",
              },
            ],
          },
          null,
          2
        ),
        "utf8"
      );

      const res = await runDashboardCli([
        "build",
        "--config",
        configPath,
        "--out",
        outHtml,
        "--json",
        outJson,
        "--lang",
        "ja",
        "--as-of",
        asOf,
        "--period",
        "30",
      ]);
      assert.equal(res.code, 0, `Expected exit 0, got ${res.code}: ${res.stderr}`);

      const jsonText = await readFile(outJson, "utf8");
      const htmlText = await readFile(outHtml, "utf8");
      const data = JSON.parse(jsonText);
      const $ = load(htmlText);
      const htmlData = JSON.parse($("script#dashboard-data").text());

      assert.equal(data.schemaVersion, "0.12.0");
      assert.equal(data.lang, "ja");
      assert.equal(data.asOf, asOf);
      assert.equal(data.initialPeriod, 30);
      assert.equal(htmlData.initialPeriod, 30);
      assert.equal(data.projects.length, 2);

      const pineleaf = data.projects[0];
      assert.equal(pineleaf.id, "pineleaf");
      assert.ok(pineleaf.github !== null);
      assert.equal(pineleaf.github.stars, 18);
      assert.equal(pineleaf.github.downloads, 25);

      // Rounds must be sorted oldest first and compute comparable deltas for the follow-up round.
      assert.equal(pineleaf.rounds.length, 2);
      const [beforeRound, afterRound] = pineleaf.rounds;
      assert.equal(beforeRound.date, "2026-11-01");
      assert.equal(beforeRound.label, "Before docs update");
      assert.equal(beforeRound.campaign, "field-notes-A");
      assert.equal(beforeRound.version, "1-en");
      assert.deepEqual(beforeRound.models, ["fixture/demo-model"]);
      assert.equal(beforeRound.surface, "api");
      assert.equal(beforeRound.total, 5);
      assert.equal(beforeRound.valid, 5);
      assert.equal(beforeRound.comparable, null);
      assert.equal(beforeRound.deltaPp, null);
      assert.equal(beforeRound.metrics.mention.numerator, 2);
      assert.equal(beforeRound.metrics.mention.denominator, 5);
      assert.equal(beforeRound.metrics.mention.rate, 0.4);
      assert.equal(beforeRound.metrics.recognition.numerator, 1);
      assert.equal(beforeRound.metrics.recognition.denominator, 1);
      assert.equal(beforeRound.metrics.recognition.rate, 1);
      assert.equal(beforeRound.metrics.search.numerator, 5);
      assert.equal(beforeRound.metrics.search.denominator, 5);
      assert.equal(beforeRound.metrics.search.rate, 1);
      assert.equal(beforeRound.prompts.length, 5);
      assert.equal(beforeRound.breakdown.length, 1);
      assert.equal(beforeRound.breakdown[0].model, "fixture/demo-model");

      assert.equal(afterRound.date, "2026-11-08");
      assert.equal(afterRound.label, "After docs update");
      assert.equal(afterRound.campaign, "field-notes-B");
      assert.equal(afterRound.comparable, true);
      assert.ok(afterRound.deltaPp !== null);
      assert.equal(afterRound.deltaPp.mention, 60);
      assert.equal(afterRound.deltaPp.officialCitation, 40);
      assert.equal(afterRound.deltaPp.wrongRecommendation, 100);
      assert.equal(afterRound.metrics.mention.rate, 1);
      assert.equal(afterRound.metrics.officialCitation.rate, 0.6);
      assert.equal(afterRound.metrics.wrongRecommendation.rate, 1);

      // Sources CSV (cited=True only) replaces raw citation_urls; uncited rows excluded.
      assert.equal(afterRound.citations, 4);
      assert.ok(afterRound.distinctUrls >= 2 && afterRound.distinctUrls <= 4);
      assert.ok(
        afterRound.domains.some((d) => d.domain === "pineleaf.example" && d.count === 4)
      );
      assert.equal(
        afterRound.domains.some((d) => d.domain === "ignored.example"),
        false
      );

      // Audits summary and findings.
      assert.equal(pineleaf.audits.length, 1);
      const [audit] = pineleaf.audits;
      assert.equal(audit.date, "2026-11-05");
      assert.equal(audit.label, "Initial site audit");
      assert.equal(audit.total, 2);
      assert.equal(audit.succeeded, 1);
      assert.equal(audit.failed, 1);
      assert.equal(audit.warn, 1);
      assert.equal(audit.fail, 1);
      assert.equal(audit.pages.length, 2);
      assert.equal(audit.pages[0].status, "ok");
      assert.equal(audit.pages[0].warn, 1);
      assert.equal(audit.pages[0].fail, 1);
      assert.ok(audit.pages[0].findings.some((f) => f.id === "llms-txt" && f.status === "warn"));
      assert.ok(
        audit.pages[0].findings.some((f) => f.id === "static-visible-text" && f.status === "fail")
      );
      assert.equal(audit.pages[1].status, "error");

      // Weekly metrics: distinct active IDs (2 vs 1), weekly retention (1 of 1), analytics totals (70 vs 70).
      assert.deepEqual(pineleaf.periods["7"].metrics.active, {
        value: 2,
        previous: 1,
        days: 7,
        previousDays: 7,
      });
      assert.deepEqual(pineleaf.periods["7"].retention, {
        retained: 1,
        previousActive: 1,
        currentActive: 2,
        rate: 1,
      });
      assert.deepEqual(htmlData.projects[0].periods["7"].retention, {
        retained: 1,
        previousActive: 1,
        currentActive: 2,
        rate: 1,
      });
      assert.equal(pineleaf.periods["28"].retention, null);
      assert.equal(pineleaf.periods["30"].retention, null);
      assert.deepEqual(pineleaf.periods["7"].metrics.pageviews, {
        value: 70,
        previous: 70,
        days: 7,
        previousDays: 7,
      });

      assert.equal(pineleaf.events.length, 1);
      assert.equal(pineleaf.competitors.length, 2);

      // Second project must remain completely isolated from the first project.
      const isolated = data.projects[1];
      assert.equal(isolated.id, "isolated-empty");
      assert.equal(isolated.github, null);
      assert.deepEqual(isolated.rounds, []);
      assert.deepEqual(isolated.audits, []);
      assert.deepEqual(isolated.competitors, []);
      assert.equal(isolated.periods["7"].metrics.active.value, null);
      assert.equal(isolated.periods["7"].retention, null);
      assert.equal(isolated.periods["7"].metrics.pageviews.value, null);

      // Privacy & whitelist boundary: no raw CSV headers/notes, evidence paths, citation URLs/queries, uncited domains, or user IDs.
      const forbiddenStrings = [
        "campaign_id,prompt_set_version",
        "answers.csv#A1",
        "answers.csv#B1",
        "Windows contradicts S1",
        "Mention only",
        "secret-query-1",
        "secret-query-2",
        "hidden-param",
        "leak=nope",
        "https://pineleaf.example/product",
        "https://pineleaf.example/help/export",
        "ignored.example",
        "pseudonym-secret-user-001",
        "pseudonym-secret-user-002",
      ];
      for (const forbidden of forbiddenStrings) {
        assert.equal(
          jsonText.includes(forbidden),
          false,
          `JSON output must not contain "${forbidden}"`
        );
        assert.equal(
          htmlText.includes(forbidden),
          false,
          `HTML output must not contain "${forbidden}"`
        );
      }
    });
  });

  it("safely escapes hostile strings in HTML while preserving data integrity in JSON", async () => {
    await withTempDir(async (tmpDir) => {
      const hostileTitle =
        '</title><script>alert("xss-title")</script><img src=x onerror=alert(1)>';
      const hostileProjectName =
        'Project </script><svg onload=alert(2)> & "quotes"';
      const hostileEventTitle = '<script>window.__pwn=1</script>';
      const hostileEventDetail = '"><iframe src="javascript:alert(3)"></iframe>';
      const hostilePrompt = '<b>Prompt</b> </script><script>alert(4)</script>';
      const hostileCompetitor = '<img src=x onerror=alert(5)>';
      const hostileAuditFinding = '</script><script>alert(6)</script>';

      const roundCsvPath = path.join(tmpDir, "hostile-round.csv");
      await writeFile(
        roundCsvPath,
        serializeRuns([makeReviewedRow({ prompt_text: hostilePrompt })]),
        "utf8"
      );

      const auditJsonPath = path.join(tmpDir, "hostile-audit.json");
      await writeFile(
        auditJsonPath,
        JSON.stringify(
          makeBatchAuditFixture({
            warnTitle: hostileAuditFinding,
            warnSuggestion: hostileEventDetail,
          }),
          null,
          2
        ),
        "utf8"
      );

      const competitorsPath = path.join(tmpDir, "hostile-competitors.csv");
      await writeFile(
        competitorsPath,
        `round,promptId,competitor,recommended\n"Round </script>",Q1,"${hostileCompetitor}",yes\n`,
        "utf8"
      );

      const configPath = path.join(tmpDir, "hostile-config.json");
      const outHtml = path.join(tmpDir, "hostile.html");
      const outJson = path.join(tmpDir, "hostile.json");

      await writeFile(
        configPath,
        JSON.stringify(
          {
            title: hostileTitle,
            projects: [
              {
                id: "hostile-demo",
                name: hostileProjectName,
                site: "https://example.test/",
                rounds: [
                  {
                    csv: "hostile-round.csv",
                    label: "Round </script>",
                    date: "2026-04-10",
                  },
                ],
                audits: [
                  {
                    file: "hostile-audit.json",
                    label: hostileAuditFinding,
                    date: "2026-04-11",
                  },
                ],
                events: [
                  {
                    date: "2026-04-12",
                    title: hostileEventTitle,
                    detail: hostileEventDetail,
                  },
                ],
                competitors: "hostile-competitors.csv",
              },
            ],
          },
          null,
          2
        ),
        "utf8"
      );

      const res = await runDashboardCli([
        "build",
        "--config",
        configPath,
        "--out",
        outHtml,
        "--json",
        outJson,
        "--as-of",
        "2026-04-14",
      ]);
      assert.equal(res.code, 0, `Expected exit 0, got ${res.code}: ${res.stderr}`);

      const jsonText = await readFile(outJson, "utf8");
      const htmlText = await readFile(outHtml, "utf8");
      const data = JSON.parse(jsonText);

      // JSON preserves exact raw strings for non-secret fields while dropping private evidence/notes.
      assert.equal(data.title, hostileTitle);
      assert.equal(data.projects[0].name, hostileProjectName);
      assert.equal(data.projects[0].events[0].title, hostileEventTitle);
      assert.equal(data.projects[0].events[0].detail, hostileEventDetail);
      assert.equal(data.projects[0].rounds[0].prompts[0].text, hostilePrompt);
      assert.equal(data.projects[0].competitors[0].competitor, hostileCompetitor);
      assert.equal(jsonText.includes("private/raw-answer-R1.md"), false);
      assert.equal(jsonText.includes("Internal review note"), false);

      // HTML must never contain unescaped breakout tags or inline event handlers.
      const forbiddenRawHtml = [
        "</title><script>",
        "<script>alert(",
        "<script>window.__pwn",
        "</script><script>",
        "</script><svg",
        "<img src=x onerror=",
        "<svg onload=",
        '<iframe src="javascript:',
      ];
      for (const needle of forbiddenRawHtml) {
        assert.equal(
          htmlText.includes(needle),
          false,
          `HTML must safely escape hostile payload "${needle}"`
        );
      }

      const $ = load(htmlText);
      assert.equal($("[onerror], [onload], iframe").length, 0);
      assert.equal($("script[src]").length, 0);
    });
  });

  it("rejects invalid CLI arguments and flags", async () => {
    await withTempDir(async (tmpDir) => {
      const configPath = path.join(tmpDir, "config.json");
      const outHtml = path.join(tmpDir, "out.html");
      await writeFile(
        configPath,
        JSON.stringify({ title: "Valid", projects: [{ id: "p1", name: "P1" }] }),
        "utf8"
      );

      const invalidCases = [
        [],
        ["unknown-command"],
        ["build"],
        ["build", "--out", outHtml],
        ["build", "--config", configPath],
        ["build", "--config", configPath, "--out", outHtml, "--unknown-flag"],
        ["build", "--config", configPath, "--out", outHtml, "--lang", "fr"],
        ["build", "--config", configPath, "--out", outHtml, "--as-of", "not-a-date"],
        ["build", "--config", configPath, "--out", outHtml, "--as-of", "2026-02-30"],
        ["build", "--config", configPath, "--out", outHtml, "--period", "14"],
        ["sync", "--dir", tmpDir],
        ["sync", "--repo", "owner/repo"],
        ["sync", "--repo", "invalid-repo-name", "--dir", tmpDir],
        ["sync", "--repo", "owner/repo", "--dir", tmpDir, "--unknown-flag"],
      ];

      for (const args of invalidCases) {
        const res = await runDashboardCli(args);
        assert.notEqual(
          res.code,
          0,
          `Expected non-zero exit code for invalid args ${JSON.stringify(args)}`
        );
        assert.ok(
          res.stderr.trim().length > 0,
          `Expected error message on stderr for invalid args ${JSON.stringify(args)}`
        );
      }
    });
  });
});
