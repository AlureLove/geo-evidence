import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright-core";
import { importAnswers, parseConsumerPlan, renderRecorder, serializeRuns } from "../dist/index.js";

const executablePath = process.env.GEO_TEST_BROWSER_PATH;
test("offline recorder resumes, restores a backup and exports an importable cumulative round", {
  skip: !executablePath && "Set GEO_TEST_BROWSER_PATH to Chrome or Chromium",
}, async t => {
  const dir = await mkdtemp(join(tmpdir(), "geo-recorder-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const plan = await readFile(new URL("../examples/search/web-plan.csv", import.meta.url), "utf8");
  const rows = parseConsumerPlan(plan);
  const file = join(dir, "recorder.html");
  await writeFile(file, renderRecorder(rows));
  const browser = await chromium.launch({ executablePath, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  page.setDefaultTimeout(4500);
  const failures = [];
  page.on("pageerror", err => failures.push(err.message));
  page.on("request", req => { if (/^https?:/.test(req.url())) failures.push(req.url()); });
  const download = async id => {
    const [file] = await Promise.all([page.waitForEvent("download"), page.click(id)]);
    return await file.path();
  };
  await page.goto(pathToFileURL(file).href);
  assert.equal(await page.textContent("#q-prompt"), rows[0].prompt_text);
  await page.fill("#f-answer", "First answer");
  await page.fill("#f-urls", "https://example.org/page");
  await page.locator('[name=search][value=yes]').check();
  await page.click("#save");
  await page.locator('[name=outcome][value=error]').check();
  await page.fill("#f-reason", "Timeout");
  const backup = await download("#dl-backup");
  const first = await readFile(await download("#dl-answers"), "utf8");
  assert.equal(await importAnswers(plan, first, join(dir, "part"), { partial: true }), 1);
  await page.reload();
  assert.equal(await page.inputValue("#f-reason"), "Timeout");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  assert.equal(await page.inputValue("#f-answer"), "");
  await page.setInputFiles("#restore-file", backup);
  await page.waitForFunction(() => document.querySelector("#f-reason").value === "Timeout");
  await page.click("#save");
  const final = await readFile(await download("#dl-answers"), "utf8");
  assert.deepEqual(JSON.parse(final).map(r => r.run_status), ["valid","error"]);
  assert.equal(await importAnswers(serializeRuns(rows), final, join(dir, "full")), 2);
  await page.setViewportSize({ width: 375, height: 720 });
  await page.click("#menu");
  assert.ok(await page.isVisible("#flt-status"));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(failures, []);
});
