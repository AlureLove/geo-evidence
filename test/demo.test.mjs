import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runCli } from "./helpers.mjs";
import { measureRuns } from "../dist/index.js";

test("demo measures sanitized self-study rounds offline, suppresses deltas, and protects bundled inputs", async () => {
  const csv = name =>
    readFile(new URL("../examples/self-test/" + name + ".csv", import.meta.url), "utf8");
  const expected = measureRuns(await csv("round-b"), await csv("round-a"));

  const json = await runCli(["demo", "-f", "json"]);
  assert.equal(json.code, 0, json.stderr);
  const parsed = JSON.parse(json.stdout);
  assert.deepEqual(parsed, { ...expected, demo: true });
  assert.equal(parsed.demo, true);
  assert.equal(parsed.comparable, false);
  assert.equal(parsed.deltaPp, null);
  assert.equal(parsed.baseline.total, 30);
  assert.equal(parsed.baseline.statuses.valid, 30);
  assert.equal(parsed.baseline.statuses.error, 0);
  assert.equal(parsed.current.total, 30);
  assert.equal(parsed.current.statuses.valid, 27);
  assert.equal(parsed.current.statuses.error, 3);
  assert.equal(parsed.current.excludedIds.length, 3);
  assert.equal(parsed.baseline.metrics.mention.numerator, 0);
  assert.equal(parsed.baseline.metrics.mention.denominator, 30);
  assert.equal(parsed.current.metrics.mention.numerator, 11);
  assert.equal(parsed.current.metrics.mention.denominator, 27);
  assert.equal(parsed.baseline.metrics.recommendation.numerator, 0);
  assert.equal(parsed.baseline.metrics.recommendation.denominator, 15);
  assert.equal(parsed.current.metrics.recommendation.numerator, 8);
  assert.equal(parsed.current.metrics.recommendation.denominator, 12);
  assert.equal(parsed.baseline.metrics.wrongRecommendation.numerator, 0);
  assert.equal(parsed.baseline.metrics.wrongRecommendation.denominator, 6);
  assert.equal(parsed.current.metrics.wrongRecommendation.numerator, 0);
  assert.equal(parsed.current.metrics.wrongRecommendation.denominator, 6);
  assert.equal(parsed.baseline.metrics.officialCitation.numerator, 0);
  assert.equal(parsed.baseline.metrics.officialCitation.denominator, 30);
  assert.equal(parsed.current.metrics.officialCitation.numerator, 12);
  assert.equal(parsed.current.metrics.officialCitation.denominator, 27);
  assert.equal(parsed.baseline.metrics.coverage.numerator, 0);
  assert.equal(parsed.baseline.metrics.coverage.denominator, 15);
  assert.equal(parsed.current.metrics.coverage.numerator, 6);
  assert.equal(parsed.current.metrics.coverage.denominator, 15);

  const text = await runCli(["demo"]);
  assert.equal(text.code, 0, text.stderr);
  assert.match(text.stdout, /self-study/i);
  assert.match(text.stdout, /v0\.9\.0/);
  assert.match(text.stdout, /v0\.15\.2/);
  assert.match(text.stdout, /pp deltas suppressed/);
  assert.match(text.stdout, /Before 0\/30 .*After 11\/27 .*Delta N\/A/);
  assert.match(text.stdout, /Before 0\/15 .*After 8\/12 .*Delta N\/A/);
  assert.match(text.stdout, /Before 0\/30 .*After 12\/27 .*Delta N\/A/);
  assert.match(text.stdout, /Before 0\/15 .*After 6\/15 .*Delta N\/A/);
  assert.match(text.stdout, /audit https:\/\/geo-evidence-y1u\.pages\.dev\/ -f html -o first-audit\.html/);
  assert.match(text.stdout, /requires a source checkout/i);
  assert.match(text.stdout, /git clone https:\/\/github\.com\/AlureLove\/geo-evidence\.git && cd geo-evidence && npm ci && npm run build/);
  assert.match(text.stdout, /node dist\/cli\.js record examples\/first-run\/plan\.csv -o first-question\.html/);
  assert.doesNotMatch(text.stdout, /Pineleaf|Fictional/i);

  const html = await runCli(["demo", "-f", "html"]);
  assert.equal(html.code, 0, html.stderr);
  assert.match(html.stdout, /Offline self-study demo/);
  assert.match(html.stdout, /DELTAS SUPPRESSED/);
  assert.match(html.stdout, /audit https:\/\/geo-evidence-y1u\.pages\.dev\/ -f html -o first-audit\.html/);
  assert.match(html.stdout, /requires a source checkout/i);
  assert.match(html.stdout, /git clone https:\/\/github\.com\/AlureLove\/geo-evidence\.git &amp;&amp; cd geo-evidence &amp;&amp; npm ci &amp;&amp; npm run build/);
  assert.match(html.stdout, /node dist\/cli\.js record examples\/first-run\/plan\.csv -o first-question\.html/);
  assert.doesNotMatch(html.stdout, /Pineleaf|Fictional/i);

  const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-demo-test-"));
  try {
    const outPath = path.join(tmpDir, "demo.html");
    const outRes = await runCli(["demo", "-f", "html", "-o", outPath]);
    assert.equal(outRes.code, 0, outRes.stderr);
    assert.equal(outRes.stdout, "");
    const written = await readFile(outPath, "utf8");
    assert.match(written, /Offline self-study demo/);
    assert.doesNotMatch(written, /Pineleaf|Fictional/i);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }

  assert.equal((await runCli(["demo", "input.csv"])).code, 2);
  assert.equal((await runCli(["demo", "-o", "examples/self-test/round-a.csv"])).code, 2);
  assert.equal((await runCli(["demo", "-o", "examples/self-test/round-b.csv"])).code, 2);
});
