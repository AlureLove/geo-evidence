import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parse } from "csv-parse/sync";
import { load } from "cheerio";
import { measureRuns, parseRuns, serializeRuns, formatMeasurement } from "../dist/index.js";

const fixture = (file) => readFile(new URL("../test/fixtures/field-notes/" + file, import.meta.url), "utf8");
const [before, after, plan, source] = await Promise.all(
  ["before.csv", "after.csv", "plan.csv", "answers.csv"].map(fixture)
);

test("public labels match the source answers and reproduce the field notes", () => {
  const answers = parse(source, { columns: true });
  const combined = [before, after].flatMap((csv) => parseRuns(csv, "reviewed"));
  assert.equal(parseRuns(plan, "plan").length, 5);
  assert.equal(combined.length, answers.length);
  for (const row of combined) {
    const evidence = answers.find((answer) => answer.run_id === row.run_id);
    assert.equal(row.prompt_text, evidence.prompt_text);
    assert.equal(row.prompt_type, evidence.prompt_type);
    assert.equal(row.official_site_cited === "yes", Boolean(evidence.source_ids));
  }

  const result = measureRuns(after, before);
  assert.equal(result.comparable, true);
  const expected = {
    mention: [2, 5, 5, 5],
    recommendation: [1, 3, 2, 3],
    wrongRecommendation: [0, 1, 1, 1],
    officialCitation: [1, 5, 3, 5],
    accuracy: [2, 2, 4, 5],
    coverage: [1, 2, 2, 2],
  };
  for (const [key, counts] of Object.entries(expected)) {
    const a = result.baseline.metrics[key];
    const b = result.current.metrics[key];
    assert.deepEqual([a.numerator, a.denominator, b.numerator, b.denominator], counts, key);
    assert.ok(Math.abs(result.deltaPp[key] - 100 * (b.rate - a.rate)) < 0.01, key);
  }
  assert.deepEqual(result.current.metrics.wrongRecommendation.numeratorIds, ["B5"]);
  assert.deepEqual(result.current.metrics.recommendation.numeratorIds, ["B2", "B3"]);
  assert.ok(result.current.metrics.officialCitation.numeratorIds.includes("B5"));
  assert.equal(result.groups.length, 3);
  const html = load(formatMeasurement(result, "html"));
  assert.equal(html("script").length, 0);
  assert.match(html.text(), /B5/);
});

test("unresolved recommendation eligibility suppresses overall and group changes", () => {
  const rows = parseRuns(after, "reviewed");
  rows[1].constraints_match = "unknown";
  const result = measureRuns(serializeRuns(rows), before);
  const metric = result.current.metrics.recommendation;
  assert.deepEqual([metric.numerator, metric.denominator, metric.unknownIds], [1, 3, ["B2"]]);
  assert.equal(result.deltaPp?.recommendation ?? null, null);
  for (const format of ["text", "html"]) {
    const report = formatMeasurement(result, format);
    const text = format === "html" ? load(report)("body").text() : report;
    for (const line of text.split("\n").filter((s) => s.includes("Valid recommendation rate"))) {
      assert.doesNotMatch(line, /\d+\.\d+ pp/);
    }
  }
});
