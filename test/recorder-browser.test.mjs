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
  const plan = await readFile(new URL("../test/fixtures/search/web-plan.csv", import.meta.url), "utf8");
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
  assert.ok(JSON.parse(final).every(r => /^[0-9a-f]{64}$/.test(r.run_hash)));
  assert.equal(await importAnswers(serializeRuns(rows), final, join(dir, "full")), 2);
  const changed = [{ ...rows[1], prompt_text: "A new question" }, rows[0]];
  await assert.rejects(importAnswers(serializeRuns(changed), final, join(dir, "wrong")), /run_hash mismatch.*A2/);

  await page.locator("button.item").first().click();
  await page.fill("#f-answer", "Revised answer");
  await download("#dl-backup");
  await page.reload();
  await page.locator("button.item").last().click();
  let downloads = 0;
  const countDownload = () => { downloads++; };
  page.on("download", countDownload);
  await page.click("#dl-answers");
  assert.match(await page.textContent("#toast"), /A1.*Save & next/);
  assert.equal(await page.inputValue("#f-answer"), "Revised answer");
  assert.equal(downloads, 0);
  page.off("download", countDownload);
  await page.click("#save");
  const updated = JSON.parse(await readFile(await download("#dl-answers"), "utf8"));
  assert.equal(updated.length, 2);
  assert.equal(updated[0].answer, "Revised answer");

  // Regenerating the page at the same location should recover only the unchanged question.
  const dialogs = [];
  page.on("dialog", dialog => { dialogs.push(dialog.message()); void dialog.accept(); });
  await writeFile(file, renderRecorder(changed));
  await page.reload();
  assert.match(dialogs[0], /1 run.*match/);
  assert.equal(await page.textContent("#q-prompt"), "A new question");
  assert.equal(await page.inputValue("#f-reason"), "");
  const recovered = JSON.parse(await readFile(await download("#dl-answers"), "utf8"));
  assert.deepEqual(recovered, [updated[0]]);

  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.fill("#f-answer", "New work");
  await page.setInputFiles("#restore-file", backup);
  await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("1 matched, 1 ignored"));
  assert.equal(await page.inputValue("#f-answer"), "New work");
  assert.deepEqual(JSON.parse(await readFile(await download("#dl-answers"), "utf8")), [JSON.parse(first)[0]]);

  const legacy = JSON.parse(await readFile(backup, "utf8"));
  legacy.version = 1;
  for (const entry of legacy.entries) { delete entry.run_hash; delete entry.needsResave; }
  const oldFile = { name: "legacy.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(legacy)) };
  await page.setInputFiles("#restore-file", oldFile);
  await page.waitForFunction(() => document.querySelector("#toast").textContent.includes("different plan"));
  await page.evaluate(() => localStorage.clear());
  await writeFile(file, renderRecorder(rows));
  await page.reload();
  await page.setInputFiles("#restore-file", oldFile);
  await page.waitForFunction(() => document.querySelector("#f-reason").value === "Timeout");
  assert.equal(JSON.parse(await readFile(await download("#dl-backup"), "utf8")).version, 2);
  await page.setViewportSize({ width: 375, height: 720 });
  await page.click("#menu");
  assert.ok(await page.isVisible("#flt-status"));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(failures, []);
});
