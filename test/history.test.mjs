import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseRuns, previewMatrix, trendRuns } from "../dist/index.js";

const read = (name) => readFile(new URL("../test/fixtures/field-notes/" + name, import.meta.url), "utf8");

test("the three-round example reproduces the reviewed evidence and opposing model changes", async () => {
  const plan = await read("plan.csv");
  const preview = previewMatrix(plan, await read("history/targets.json"));
  assert.equal(preview.total, 10);
  const sources = new Map();
  for (const file of ["before.csv", "after.csv"]) {
    for (const row of parseRuns(await read(file), "reviewed")) {
      sources.set("../" + row.answer_evidence_path, row);
    }
  }

  const rounds = await Promise.all(["01", "08", "15"].map(day => read("history/2026-11-" + day + ".csv")));
  for (const csv of rounds) {
    const rows = parseRuns(csv, "reviewed");
    assert.equal(rows.length, preview.total);
    for (const target of preview.targets) {
      const subset = rows.filter(r => r.platform === target.platform && r.model === target.model);
      assert.equal(subset.length, target.requests);
    }
    for (const row of rows) {
      const source = sources.get(row.answer_evidence_path);
      assert.ok(source, row.answer_evidence_path);
      for (const field of ["prompt_id", "prompt_text", "prompt_type", "brand_mentioned",
        "explicitly_recommended", "constraints_match", "official_site_cited",
        "expected_fact_slots", "correct_fact_slots", "correct_claims", "incorrect_claims"]) {
        assert.equal(row[field], source[field], row.campaign_id + "/" + row.run_id + "/" + field);
      }
    }
  }

  const report = trendRuns(rounds);
  const rates = (points) => points.map(({ summary }) => {
    const m = summary.metrics.recommendation;
    return [m.numerator, m.denominator];
  });
  assert.deepEqual(rates(report.overall), [[3, 6], [3, 6], [4, 6]]);
  assert.equal(report.overall[1].deltaPp.recommendation, 0);
  assert.deepEqual(report.overall[1].summary.metrics.wrongRecommendation.numeratorIds, ["t1-A5"]);
  const series = Object.fromEntries(report.models.map(({ model, points }) => [model, rates(points)]));
  assert.deepEqual(series.cedar, [[1, 3], [2, 3], [2, 3]]);
  assert.deepEqual(series.birch, [[2, 3], [1, 3], [2, 3]]);
});
