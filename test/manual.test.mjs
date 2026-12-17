import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "csv-parse/sync";
import { importAnswers, measureRuns, parseRuns, prepareReview, serializeRuns, trendRuns } from "../dist/index.js";
import { runCli } from "./helpers.mjs";

const sample = async file => readFile(new URL("../examples/search/" + file, import.meta.url), "utf8");
const plan = await sample("web-plan.csv");
const rows = parseRuns(plan, "plan");
const answers = JSON.parse(await sample("web-answers.json"));

async function temporary(t) {
  const dir = await mkdtemp(join(tmpdir(), "geo-record-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test("partial import keeps the full plan, original numbering and failure evidence", async t => {
  const dir = await temporary(t);
  const planned = Array.from({ length: 75 }, (_, i) => ({ ...rows[1], run_id: "r" + i }));
  const csv = serializeRuns(planned);
  const records = [
    { ...answers[1], run_id: "r1", run_status: "error", reason: "Timeout", answer: "Service unavailable" },
    { run_id: "r2", run_at: answers[0].run_at, run_status: "incomparable", reason: "Wrong model" },
    { ...answers[1], run_id: "r74" },
  ];
  const dest = join(dir, "part");
  await writeFile(join(dir, "plan.csv"), csv);
  await writeFile(join(dir, "obs.json"), JSON.stringify(records));
  const args = ["import", join(dir, "plan.csv"), join(dir, "obs.json"), "-o", dest];
  assert.match((await runCli(args)).stderr, /--partial/);
  const result = await runCli([...args, "--partial"]);
  assert.equal(result.code, 0, result.stderr);
  assert.match(result.stdout, /Imported 3/);
  assert.deepEqual((await readdir(join(dest, "answers"))).sort(), ["0002.json", "0003.json", "0075.json"]);
  const evidence = JSON.parse(await readFile(join(dest, "answers/0002.json"), "utf8"));
  assert.equal(evidence.reason, "Timeout");
  assert.equal(evidence.answer, "Service unavailable");
  const raw = await readFile(join(dest, "runs.csv"), "utf8");
  assert.throws(() => measureRuns(raw), /valid row requires/);
  const output = parse(raw, { columns: true });
  assert.equal(output[0].answer_evidence_path, "");
  assert.equal(output[0].run_at, "");
  assert.equal(output[1].run_status, "error");
  assert.equal(output[2].run_status, "incomparable");
  assert.equal(output[74].run_status, "valid");
  assert.deepEqual(parseRuns(await prepareReview(dest, "Sample product facts"), "plan").map(r => r.run_id), ["r74"]);
  Object.assign(output[74], { brand_mentioned: "yes", explicitly_recommended: "yes", constraints_match: "yes", official_site_cited: "no" });
  const reviewed = serializeRuns(output);
  const report = measureRuns(reviewed, reviewed);
  assert.deepEqual(report.current.statuses, { valid: 1, error: 1, incomparable: 1, not_run: 72 });
  assert.equal(report.current.metrics.recommendation.denominator, 1);
  assert.equal(report.comparable, false);
  assert.equal(report.deltaPp, null);
  await assert.rejects(importAnswers(csv, JSON.stringify(records), dest, { partial: true }));
});

test("partial mode still rejects invalid observations before writing", async t => {
  const dir = await temporary(t);
  for (const records of [[answers[0], answers[0]], [{ ...answers[0], run_id: "other" }],
    [{ ...answers[0], run_status: "error" }], [{ ...answers[0], run_status: "skipped" }],
    [{ ...answers[0], run_status: "incomparable", reason: " " }]]) {
    await assert.rejects(importAnswers(plan, JSON.stringify(records), join(dir, "capture"), { partial: true }));
  }
  assert.deepEqual(await readdir(dir), []);
  assert.equal(await importAnswers(plan, JSON.stringify([answers[0], {
    run_id: "A2", run_status: "error", run_at: answers[1].run_at, reason: "Timeout",
  }]), join(dir, "capture")), 2);
});

test("record keeps untrusted prompts inert, omits private extra fields and never overwrites files", async t => {
  const dir = await temporary(t);
  const input = join(dir, "plan.csv");
  const output = join(dir, "recorder.html");
  const unsafe = plan.replace("Which operating systems", "</script><script>alert(1)</script> Which operating systems")
    .trim().split("\n").map((line, i) => line + (i ? ",private_note_xyz" : ",extra")).join("\n");
  await writeFile(input, unsafe);
  const args = ["record", input, "-o", output];
  const result = await runCli(args);
  assert.equal(result.code, 0, result.stderr);
  assert.doesNotMatch(await readFile(output, "utf8"), /<script>alert|private_note_xyz/);
  assert.notEqual((await runCli(args)).code, 0);
  assert.notEqual((await runCli([...args, "--partial"])).code, 0);
  await writeFile(input, plan.replaceAll(",web,", ",api,"));
  assert.notEqual((await runCli(["record", input, "-o", join(dir, "new.html")])).code, 0);
});

test("measure and trend reject mixed surfaces within either input", async () => {
  const web = await sample("web-reviewed.csv");
  for (const surface of ["api", "app"]) {
    const mixed = web.replace(",web,", "," + surface + ",");
    assert.throws(() => measureRuns(mixed), /Mixed product_surface/);
    assert.throws(() => measureRuns(web, mixed), /Mixed product_surface/);
    assert.throws(() => trendRuns([mixed, web.replaceAll("demo-web-01", "second")]), /Mixed product_surface/);
  }
});
