import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, realpathSync } from "node:fs";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DASHBOARD_CLI_PATH = path.resolve(REPO_ROOT, "dashboard/cli.mjs");
const FIXTURE_CONFIG_PATH = path.resolve(REPO_ROOT, "test/fixtures/dashboard/project.json");
const BROWSER_TIMEOUT_MS = 15_000;

function resolveRealBrowserOption() {
  const raw = process.env.GEO_TEST_BROWSER_PATH?.trim() ?? "";
  if (!raw) {
    return {
      skip: "Opt-in real browser test skipped (set GEO_TEST_BROWSER_PATH to an absolute Chrome/Chromium executable path).",
      browserPath: null,
    };
  }
  if (!path.isAbsolute(raw)) {
    return {
      skip: `Opt-in real browser test skipped (GEO_TEST_BROWSER_PATH must be an absolute path, got "${raw}").`,
      browserPath: null,
    };
  }
  if (!existsSync(raw)) {
    return {
      skip: `Opt-in real browser test skipped (Chrome/Chromium executable not found at "${raw}").`,
      browserPath: null,
    };
  }
  return { skip: false, browserPath: raw };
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

function isAllowedOfflineRequest(rawUrl, canonicalHtmlPath) {
  if (
    rawUrl === "about:blank" ||
    rawUrl.startsWith("blob:") ||
    rawUrl.startsWith("data:")
  ) {
    return true;
  }
  if (rawUrl.startsWith("file:")) {
    try {
      return realpathSync(fileURLToPath(rawUrl)) === canonicalHtmlPath;
    } catch {
      return false;
    }
  }
  return false;
}

describe("geo-dashboard offline browser regression (opt-in)", () => {
  const realBrowser = resolveRealBrowserOption();

  it(
    "loads initial 30-day period, switches window and views, filters prompts with a single search input, and exports faithful JSON offline",
    { skip: realBrowser.skip },
    async () => {
      const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-browser-test-"));
      let browser = null;

      try {
        const htmlPath = path.join(tmpDir, "dashboard.html");
        const jsonPath = path.join(tmpDir, "dashboard.json");

        const buildResult = await runDashboardCli([
          "build",
          "--config",
          FIXTURE_CONFIG_PATH,
          "--out",
          htmlPath,
          "--json",
          jsonPath,
          "--period",
          "30",
          "--as-of",
          "2026-11-14",
        ]);
        assert.equal(
          buildResult.code,
          0,
          `Expected geo-dashboard build to exit 0, got ${buildResult.code}: ${buildResult.stderr}`
        );

        const cliJson = JSON.parse(await readFile(jsonPath, "utf8"));
        assert.equal(cliJson.asOf, "2026-11-14");
        assert.equal(cliJson.initialPeriod, 30);
        assert.ok(Array.isArray(cliJson.projects) && cliJson.projects.length > 0);

        const cliProject = cliJson.projects[0];
        assert.ok(Array.isArray(cliProject.rounds) && cliProject.rounds.length > 0);
        assert.ok(
          cliProject.periods?.["7"]?.retention !== null &&
            cliProject.periods?.["7"]?.retention !== undefined,
          "Expected 7-day retention object in CLI JSON output."
        );

        const latestRound = cliProject.rounds[cliProject.rounds.length - 1];
        assert.ok(
          Array.isArray(latestRound.prompts) && latestRound.prompts.length >= 2,
          "Expected at least two prompts in the latest fixture round."
        );
        const targetPrompt = latestRound.prompts[0];
        const otherPrompt = latestRound.prompts[1];

        const canonicalHtmlPath = await realpath(htmlPath);
        const fileUrl = pathToFileURL(canonicalHtmlPath).href;

        const { chromium } = await import("playwright-core");
        browser = await chromium.launch({
          headless: true,
          chromiumSandbox: true,
          executablePath: realBrowser.browserPath,
        });

        const context = await browser.newContext({ acceptDownloads: true });
        const page = await context.newPage();
        page.setDefaultTimeout(BROWSER_TIMEOUT_MS);
        page.setDefaultNavigationTimeout(BROWSER_TIMEOUT_MS);

        const pageErrors = [];
        const remoteRequests = [];

        page.on("pageerror", (err) => {
          pageErrors.push(err instanceof Error ? err.message : String(err));
        });

        await context.route(/^(?:https?|wss?|ftp):/i, async (route) => {
          const reqUrl = route.request().url();
          if (!remoteRequests.includes(reqUrl)) {
            remoteRequests.push(reqUrl);
          }
          await route.abort("blockedbyclient");
        });

        page.on("request", (req) => {
          const reqUrl = req.url();
          if (!isAllowedOfflineRequest(reqUrl, canonicalHtmlPath)) {
            if (!remoteRequests.includes(reqUrl)) {
              remoteRequests.push(reqUrl);
            }
          }
        });

        await page.goto(fileUrl, { waitUntil: "domcontentloaded" });

        // Initial period from --period 30 must be pressed on load.
        const day30Btn = page.locator('[data-days="30"]');
        const day7Btn = page.locator('[data-days="7"]');
        await day30Btn.waitFor({ state: "visible" });
        assert.equal(await day30Btn.getAttribute("aria-pressed"), "true");
        assert.equal(await day7Btn.getAttribute("aria-pressed"), "false");

        // Switch to 7-day rolling window.
        await day7Btn.click();
        assert.equal(await day7Btn.getAttribute("aria-pressed"), "true");
        assert.equal(await day30Btn.getAttribute("aria-pressed"), "false");

        // Navigate to activity view and verify content renders under the 7-day window.
        const activityNav = page.locator('[data-view="activity"]');
        await activityNav.click();
        assert.equal(await activityNav.getAttribute("aria-current"), "page");
        assert.equal(await page.locator('[data-days="7"]').getAttribute("aria-pressed"), "true");
        assert.ok((await page.locator("#geo-view-body .kpi").count()) > 0);
        assert.ok((await page.locator("#geo-view-body table").count()) > 0);

        // Navigate to prompts view and verify a single search input filters by prompt ID.
        const promptsNav = page.locator('[data-view="prompts"]');
        await promptsNav.click();
        assert.equal(await promptsNav.getAttribute("aria-current"), "page");

        const searchInputs = page.locator('input[type="search"]');
        assert.equal(await searchInputs.count(), 1);
        assert.equal(await searchInputs.first().getAttribute("id"), "geo-prompt-search");
        assert.equal(await page.locator("input").count(), 1);

        await page.locator("#geo-prompt-search").fill(targetPrompt.id);
        assert.equal(
          (await page.locator("#geo-prompt-count").innerText()).trim(),
          `1 / ${latestRound.prompts.length}`
        );
        const filteredRows = page.locator("#geo-prompt-results tbody tr");
        assert.equal(await filteredRows.count(), 1);
        const filteredText = await page.locator("#geo-prompt-results").innerText();
        assert.ok(filteredText.includes(targetPrompt.id));
        assert.equal(filteredText.includes(otherPrompt.id), false);

        // Export project JSON and verify prompt counts and 7-day retention match CLI output.
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page.locator("#geo-export-btn").click(),
        ]);
        assert.ok(download.suggestedFilename().endsWith(".json"));

        const exportedPath = path.join(tmpDir, "exported.json");
        await download.saveAs(exportedPath);
        const exportedJson = JSON.parse(await readFile(exportedPath, "utf8"));

        const cliRound0Prompts = cliProject.rounds[0].prompts;
        const exportedRound0Prompts = exportedJson.project?.rounds?.[0]?.prompts;
        assert.ok(Array.isArray(exportedRound0Prompts) && exportedRound0Prompts.length > 0);
        for (const prompt of exportedRound0Prompts) {
          assert.equal(typeof prompt.valid, "number");
          assert.equal(typeof prompt.mentioned, "number");
          assert.equal(typeof prompt.recommended, "number");
          assert.equal(typeof prompt.cited, "number");
        }
        assert.deepEqual(exportedRound0Prompts, cliRound0Prompts);

        assert.deepEqual(
          exportedJson.project?.periods?.[7]?.retention,
          cliProject.periods["7"].retention
        );

        assert.deepEqual(pageErrors, []);
        assert.deepEqual(remoteRequests, []);
      } finally {
        try {
          if (browser) {
            await browser.close();
          }
        } finally {
          await rm(tmpDir, { recursive: true, force: true });
        }
      }
    }
  );
});
