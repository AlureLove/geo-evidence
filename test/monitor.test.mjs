import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { formatMonitor } from "../dist/formatters/monitor.js";
import { readMonitorHistory } from "../dist/monitor.js";
import { runCli, startFixtureServer } from "./helpers.mjs";

function buildPage(title) {
  const tag = title === null ? "" : `<title>${title}</title>`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">${tag}<meta name="description" content="Static HTML page description for monitoring regression checks."></head><body><main><h1>Monitor Fixture Heading</h1><p>${"Verified static page content for monitoring. ".repeat(8)}</p><a href="/docs">Docs</a></main></body></html>`;
}

function sendHtml(res, body, status = 200, extra = {}) {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...extra });
  res.end(body);
}
function send404(res) { res.writeHead(404, { "content-type": "text/plain" }); res.end("Not Found"); }
async function listJsonSnapshots(dir) { return (await readdir(path.join(dir, "runs"))).filter((f) => f.endsWith(".json")).sort(); }

function assertHtmlEscaped(html) {
  assert.match(html, /^<!DOCTYPE html>/i);
  for (const bad of ["<script>", "</script>", "<img src=x onerror=", "<svg onload="]) {
    assert.equal(html.includes(bad), false);
  }
  assert.equal(load(html)("script, [onerror], [onload]").length, 0);
}

describe("geo-evidence monitor and history CLI", () => {
  it("persists snapshots, tracks title regression and redirect incomparability, honors defaults and --fail-on-regression, and replays offline", async () => {
    let phase = 1;
    let closed = false;
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/page" && phase === 5) {
        res.writeHead(302, { location: "/moved" });
        return res.end();
      }
      if (req.url === "/page") return sendHtml(res, buildPage(phase === 1 || phase === 3 ? "Monitor Fixture Page Title" : null));
      if (req.url === "/moved") return sendHtml(res, buildPage(null), 200, { "x-robots-tag": "noindex" });
      send404(res);
    });
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-monitor-"));
    const [urlsFile, histDir, outJson] = ["urls.txt", "history", "latest.json"].map((p) => path.join(tmpDir, p));
    const pageUrl = `${server.baseUrl}/page`;

    try {
      // Round 1 checks default text stdout, no automatic HTML output, and exclusive snapshot creation
      await writeFile(urlsFile, `HTTP://127.0.0.1:${server.port}/page#v1\n`, "utf8");
      const r1 = await runCli(["monitor", urlsFile, "--history", histDir]);
      assert.equal(r1.code, 0);
      assert.ok(r1.stdout.trim().length > 0 && !r1.stdout.trimStart().startsWith("<!DOCTYPE html>"));
      assert.equal((await readdir(histDir)).some((f) => f.endsWith(".html")), false);
      const snaps1 = await listJsonSnapshots(histDir);
      assert.equal(snaps1.length, 1);
      const firstSnapPath = path.join(histDir, "runs", snaps1[0]);
      const firstSnapRaw = await readFile(firstSnapPath, "utf8");
      assert.ok(typeof JSON.parse(firstSnapRaw) === "object" && firstSnapRaw.includes(pageUrl));

      // Round 2 removes <title> with a new fragment to verify normalized URL matching and --fail-on-regression exit 1
      phase = 2;
      await writeFile(urlsFile, `${pageUrl}#v2\n`, "utf8");
      const r2 = await runCli(["monitor", urlsFile, "--history", histDir, "--fail-on-regression", "-f", "json", "-o", outJson]);
      assert.equal(r2.code, 1);
      assert.equal(r2.stdout, "");
      const rep2 = JSON.parse(await readFile(outJson, "utf8"));
      assert.equal(rep2.schemaVersion, "0.8.0");
      assert.equal("score" in rep2, false);
      assert.equal(rep2.rounds.length, 2);
      const [p1, p2] = [rep2.rounds[0].pages[0], rep2.rounds[1].pages[0]];
      assert.ok(p1.comparable === null && p1.error === null && p1.counts !== null && p2.url === pageUrl && p2.comparable === true);
      assert.deepEqual(p2.regressed, ["page-title"]);
      assert.deepEqual(p2.improved, []);
      assert.equal(await readFile(firstSnapPath, "utf8"), firstSnapRaw);

      // Round 3 restores <title> (reusing -o), Round 4 drops <title> without flag, Round 5 redirects with noindex
      phase = 3;
      assert.equal((await runCli(["monitor", urlsFile, "--history", histDir, "--fail-on-regression", "-f", "json", "-o", outJson])).code, 0);
      const p3 = JSON.parse(await readFile(outJson, "utf8")).rounds[2].pages[0];
      assert.equal(p3.comparable, true);
      assert.deepEqual(p3.improved, ["page-title"]);
      assert.deepEqual(p3.regressed, []);

      phase = 4;
      assert.equal((await runCli(["monitor", urlsFile, "--history", histDir, "-f", "json", "-o", outJson])).code, 0);
      assert.deepEqual(JSON.parse(await readFile(outJson, "utf8")).rounds[3].pages[0].regressed, ["page-title"]);

      phase = 5;
      assert.equal((await runCli(["monitor", urlsFile, "--history", histDir, "--concurrency", "2", "--fail-on-regression", "-f", "json", "-o", outJson])).code, 0);
      const rep5 = JSON.parse(await readFile(outJson, "utf8"));
      const p5 = rep5.rounds[4].pages[0];
      assert.ok(p5.finalUrl === `${server.baseUrl}/moved` && p5.comparable === false && p5.warnings.length > 0);
      assert.deepEqual(p5.regressed, []);

      const snaps5 = await listJsonSnapshots(histDir);
      assert.equal(snaps5.length, 5);
      assert.equal(await readFile(firstSnapPath, "utf8"), firstSnapRaw);
      const times = rep5.rounds.map((r) => Date.parse(r.capturedAt));
      for (let i = 1; i < times.length; i++) {
        assert.ok(Number.isFinite(times[i - 1]) && Number.isFinite(times[i]) && times[i] >= times[i - 1]);
      }

      // Close server then verify offline history replay makes no writes and matches latest report
      await server.close();
      closed = true;
      const topBefore = (await readdir(histDir)).sort();
      const histJson = await runCli(["history", histDir, "-f", "json"]);
      assert.equal(histJson.code, 0);
      assert.deepEqual(JSON.parse(histJson.stdout), rep5);
      const histText = await runCli(["history", histDir]);
      assert.equal(histText.code, 0);
      assert.ok(histText.stdout.trim().length > 0 && !histText.stdout.trimStart().startsWith("<!DOCTYPE html>"));
      assert.deepEqual((await readdir(histDir)).sort(), topBefore);
      assert.deepEqual(await listJsonSnapshots(histDir), snaps5);
      assert.deepEqual(await readMonitorHistory(histDir), rep5);
    } finally {
      if (!closed) await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("retains failure rows without bridging across errors, distinguishes fetch errors from check failures, and replays offline", async () => {
    let phase = 1;
    let closed = false;
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/good") return sendHtml(res, buildPage("Stable Good Page Title"));
      if (req.url === "/flaky" && phase === 2) return sendHtml(res, "<html><body>Error</body></html>", 500);
      if (req.url === "/flaky") return sendHtml(res, buildPage(phase === 1 ? "Flaky Initial Page Title" : null));
      send404(res);
    });
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-flaky-"));
    const [urlsFile, histDir] = ["urls.txt", "history"].map((p) => path.join(tmpDir, p));
    try {
      await writeFile(urlsFile, `${server.baseUrl}/good\n${server.baseUrl}/flaky\n`, "utf8");
      assert.equal((await runCli(["monitor", urlsFile, "--history", histDir])).code, 0);

      phase = 2;
      const r2 = await runCli(["monitor", urlsFile, "--history", histDir, "-f", "json"]);
      assert.equal(r2.code, 1);
      const rep2 = JSON.parse(r2.stdout);
      assert.equal(rep2.rounds[1].pages.find((p) => p.url === `${server.baseUrl}/good`)?.comparable, true);
      const flaky2 = rep2.rounds[1].pages.find((p) => p.url === `${server.baseUrl}/flaky`);
      assert.ok(flaky2 && flaky2.error !== null && flaky2.counts === null && flaky2.finalUrl === null && flaky2.comparable !== true);
      assert.deepEqual(flaky2.regressed, []);

      // Round 3 has a failed technical check (missing title) and must not bridge back to Round 1
      phase = 3;
      const r3 = await runCli(["monitor", urlsFile, "--history", histDir, "--fail-on-regression", "-f", "json"]);
      assert.equal(r3.code, 0);
      const rep3 = JSON.parse(r3.stdout);
      const flaky3 = rep3.rounds[2].pages.find((p) => p.url === `${server.baseUrl}/flaky`);
      assert.ok(flaky3 && flaky3.error === null && flaky3.counts !== null && flaky3.counts.fail >= 1 && flaky3.comparable !== true);
      assert.deepEqual(flaky3.regressed, []);
      assert.deepEqual(flaky3.improved, []);

      await server.close();
      closed = true;
      const histRes = await runCli(["history", histDir, "-f", "json"]);
      assert.equal(histRes.code, 0);
      assert.deepEqual(JSON.parse(histRes.stdout), rep3);
    } finally {
      if (!closed) await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("escapes HTML output, enforces CLI usage and -o guards, and errors on missing, empty, or corrupt history", async () => {
    const server = await startFixtureServer((req, res) => (req.url === "/ok" ? sendHtml(res, buildPage("Guard Fixture Page Title")) : send404(res)));
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-guard-"));
    const [urlsFile, urlsLink, histDir] = ["urls.txt", "urls-link.txt", "history"].map((p) => path.join(tmpDir, p));
    const xss = '</title><script>alert(1)</script><img src=x onerror=alert(2)><svg onload=alert(3)>';
    try {
      const urlsContent = `${server.baseUrl}/ok\njavascript:${xss}\n`;
      await writeFile(urlsFile, urlsContent, "utf8");
      await symlink(urlsFile, urlsLink);
      assert.equal((await runCli(["monitor", urlsFile, "--history", histDir])).code, 1);

      const snapPath = path.join(histDir, "runs", (await listJsonSnapshots(histDir))[0]);
      const snapRaw = await readFile(snapPath, "utf8");
      const cliHtml = await runCli(["history", histDir, "-f", "html"]);
      assert.equal(cliHtml.code, 0);
      assertHtmlEscaped(cliHtml.stdout);
      assertHtmlEscaped(formatMonitor({
        schemaVersion: "0.8.0",
        rounds: [{ id: xss, capturedAt: "2026-12-13T10:00:00.000Z", pages: [{ url: xss, finalUrl: xss, counts: null, error: xss, comparable: false, warnings: [xss], regressed: [xss], improved: [xss] }] }],
      }, "html"));

      for (const args of [
        ["monitor"], ["monitor", urlsFile], ["monitor", urlsFile, "--history", histDir, "--concurrency", "0"],
        ["monitor", urlsFile, "--history", histDir, "--concurrency", "9"], ["monitor", urlsFile, "--history", histDir, "-f", "xml"],
        ["history"], ["history", histDir, "--fail-on-regression"], ["history", histDir, "--concurrency", "2"],
        ["monitor", urlsFile, "--history", histDir, "-o", urlsFile], ["monitor", urlsFile, "--history", histDir, "-o", urlsLink],
        ["monitor", urlsFile, "--history", histDir, "-o", snapPath], ["history", histDir, "-o", snapPath],
      ]) {
        assert.equal((await runCli(args)).code, 2, `Expected exit 2 for ${JSON.stringify(args)}`);
      }
      assert.equal(await readFile(urlsFile, "utf8"), urlsContent);
      assert.equal(await readFile(snapPath, "utf8"), snapRaw);

      const [emptyHist, corruptHist, invalidHist] = ["empty", "corrupt", "invalid"].map((d) => path.join(tmpDir, d));
      for (const dir of [emptyHist, corruptHist, invalidHist]) await mkdir(path.join(dir, "runs"), { recursive: true });
      await writeFile(path.join(corruptHist, "runs", "01.json"), "{bad json", "utf8");
      await writeFile(path.join(invalidHist, "runs", "01.json"), '{"invalid":true}', "utf8");
      for (const badDir of [path.join(tmpDir, "missing"), emptyHist, corruptHist, invalidHist]) {
        const res = await runCli(["history", badDir]);
        assert.ok(res.code !== 0 && res.stderr.trim().length > 0);
        await assert.rejects(() => readMonitorHistory(badDir));
      }
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("persists and replays failed rows with horizontal tabs alongside valid rows while still rejecting other control characters", async () => {
    let closed = false;
    const server = await startFixtureServer((req, res) => (req.url === "/ok" ? sendHtml(res, buildPage("Tab Fixture Page Title")) : send404(res)));
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-tab-"));
    const [urlsFile, histDir] = ["urls.txt", "history"].map((p) => path.join(tmpDir, p));
    const okUrl = `${server.baseUrl}/ok`;
    const tabUrl = "https://example.org/\tHome";
    try {
      await writeFile(urlsFile, `${okUrl}\n${tabUrl}\n`, "utf8");
      const res = await runCli(["monitor", urlsFile, "--history", histDir, "-f", "json"]);
      assert.equal(res.code, 1);
      const rep = JSON.parse(res.stdout);
      assert.equal(rep.rounds.length, 1);
      assert.equal(rep.rounds[0].pages.length, 2);

      const [okPage, tabPage] = rep.rounds[0].pages;
      assert.ok(okPage.url === okUrl && okPage.finalUrl === okUrl && okPage.error === null && okPage.counts !== null);
      assert.ok(tabPage.url === tabUrl && tabPage.finalUrl === null && tabPage.counts === null && tabPage.error !== null && tabPage.comparable === null);

      const snaps = await listJsonSnapshots(histDir);
      assert.equal(snaps.length, 1);
      const snap = JSON.parse(await readFile(path.join(histDir, "runs", snaps[0]), "utf8"));
      assert.equal(snap.batch.results.length, 2);
      assert.equal(snap.batch.results[0].url, okUrl);
      assert.equal(snap.batch.results[1].url, tabUrl);

      await server.close();
      closed = true;
      const histRes = await runCli(["history", histDir, "-f", "json"]);
      assert.equal(histRes.code, 0);
      assert.deepEqual(JSON.parse(histRes.stdout), rep);
      assert.deepEqual(await readMonitorHistory(histDir), rep);

      const badCtrlHist = path.join(tmpDir, "bad-ctrl");
      const badSuccTabHist = path.join(tmpDir, "bad-succ-tab");
      for (const dir of [badCtrlHist, badSuccTabHist]) await mkdir(path.join(dir, "runs"), { recursive: true });
      const badCtrlSnap = structuredClone(snap);
      badCtrlSnap.batch.results[1].url = "https://example.org/\u001bHome";
      await writeFile(path.join(badCtrlHist, "runs", "01.json"), JSON.stringify(badCtrlSnap), "utf8");
      const badSuccTabSnap = structuredClone(snap);
      badSuccTabSnap.batch.results[0].url = `\t${okUrl}`;
      await writeFile(path.join(badSuccTabHist, "runs", "01.json"), JSON.stringify(badSuccTabSnap), "utf8");
      await assert.rejects(() => readMonitorHistory(badCtrlHist));
      await assert.rejects(() => readMonitorHistory(badSuccTabHist));
    } finally {
      if (!closed) await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
