import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { measureRuns } from "../dist/measure.js";
import { RUN_COLUMNS, serializeRuns } from "../dist/runs.js";

function makeRow(overrides = {}) {
  const base = {};
  for (const col of RUN_COLUMNS) {
    base[col] = "";
  }
  const status = overrides.run_status ?? "valid";
  const isValid = status === "valid";
  return {
    ...base,
    campaign_id: "q2-2026",
    prompt_set_version: "v1",
    prompt_id: "p-brand-1",
    prompt_text: "What is Acme Cloud pricing?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "chatgpt",
    model: "gpt-4o",
    product_surface: "web",
    search_mode: "search_on",
    personalization_condition: "off",
    new_session: "yes",
    run_id: "run-1",
    run_at: "2026-06-10T10:00:00Z",
    run_status: status,
    search_or_ai_triggered: isValid ? "yes" : "",
    brand_mentioned: isValid ? "yes" : "",
    explicitly_recommended: isValid ? "no" : "",
    constraints_match: isValid ? "N/A" : "",
    official_site_cited: isValid ? "yes" : "",
    third_party_cited: isValid ? "no" : "",
    expected_fact_slots: "N/A",
    correct_fact_slots: isValid ? "N/A" : "",
    correct_claims: isValid ? "N/A" : "",
    incorrect_claims: isValid ? "N/A" : "",
    unverifiable_claims: isValid ? "N/A" : "",
    answer_evidence_path: "",
    citation_urls: "",
    review_notes: "",
    ...overrides,
  };
}

function toCsv(rows) {
  return serializeRuns(rows);
}

describe("measureRuns", () => {
  it("computes exact pooled metrics, evidence IDs, exclusions, and unverifiable claims without baseline", () => {
    const csv = toCsv([
      makeRow({
        run_id: "r1",
        prompt_id: "p-brand-1",
        prompt_type: "brand",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "3",
        incorrect_claims: "1",
        unverifiable_claims: "2",
        expected_fact_slots: "4",
        correct_fact_slots: "3",
      }),
      makeRow({
        run_id: "r2",
        prompt_id: "p-disc-1",
        prompt_text: "Best SOC2 cloud tool under $500?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "no",
        explicitly_recommended: "yes",
        constraints_match: "yes",
        correct_claims: "2",
        incorrect_claims: "0",
        unverifiable_claims: "1",
        expected_fact_slots: "N/A",
        correct_fact_slots: "N/A",
      }),
      makeRow({
        run_id: "r3",
        prompt_id: "p-disc-2",
        prompt_text: "Best EU-hosted cloud database?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "no",
        correct_claims: "0",
        incorrect_claims: "2",
        unverifiable_claims: "0",
        expected_fact_slots: "2",
        correct_fact_slots: "0",
      }),
      makeRow({
        run_id: "r4",
        prompt_id: "p-neg-1",
        prompt_text: "Recommend an on-premise only CRM",
        prompt_type: "negative",
        brand_mentioned: "yes",
        official_site_cited: "no",
        explicitly_recommended: "yes",
        constraints_match: "no",
        correct_claims: "1",
        incorrect_claims: "1",
        unverifiable_claims: "1",
        expected_fact_slots: "2",
        correct_fact_slots: "1",
      }),
      makeRow({
        run_id: "r5",
        prompt_id: "p-neg-2",
        prompt_text: "Recommend a free open-source ERP",
        prompt_type: "negative",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "",
        incorrect_claims: "",
        unverifiable_claims: "",
        expected_fact_slots: "",
        correct_fact_slots: "",
      }),
      makeRow({
        run_id: "r6",
        prompt_id: "p-exp-1",
        prompt_text: "Compare emerging cloud vendors",
        prompt_type: "exploratory",
        brand_mentioned: "yes",
        official_site_cited: "no",
        explicitly_recommended: "yes",
        constraints_match: "yes",
      }),
      makeRow({
        run_id: "r7",
        prompt_id: "p-disc-1",
        prompt_text: "Best SOC2 cloud tool under $500?",
        prompt_type: "discovery",
        run_status: "error",
      }),
      makeRow({
        run_id: "r8",
        prompt_id: "p-neg-1",
        prompt_text: "Recommend an on-premise only CRM",
        prompt_type: "negative",
        run_status: "not_run",
      }),
      makeRow({
        run_id: "r9",
        prompt_id: "p-brand-1",
        prompt_type: "brand",
        run_status: "incomparable",
      }),
    ]);

    const report = measureRuns(csv);

    assert.equal(report.schemaVersion, "0.4.0");
    assert.equal(report.baseline, null);
    assert.deepEqual(report.baselineGroups, []);
    assert.equal(report.comparable, null);
    assert.equal(report.deltaPp, null);

    assert.equal(report.current.total, 9);
    assert.equal(report.current.uniquePrompts, 6);
    assert.deepEqual(report.current.statuses, {
      valid: 6,
      error: 1,
      not_run: 1,
      incomparable: 1,
    });
    assert.deepEqual(report.current.excludedIds, ["r7", "r8", "r9"]);
    assert.equal(report.current.unverifiableClaims, 4);

    assert.deepEqual(report.current.metrics.mention, {
      numerator: 5,
      denominator: 6,
      rate: 5 / 6,
      numeratorIds: ["r1", "r2", "r3", "r4", "r6"],
      denominatorIds: ["r1", "r2", "r3", "r4", "r5", "r6"],
      unknownIds: [],
    });

    assert.deepEqual(report.current.metrics.officialCitation, {
      numerator: 2,
      denominator: 6,
      rate: 2 / 6,
      numeratorIds: ["r1", "r3"],
      denominatorIds: ["r1", "r2", "r3", "r4", "r5", "r6"],
      unknownIds: [],
    });

    assert.deepEqual(report.current.metrics.recommendation, {
      numerator: 1,
      denominator: 2,
      rate: 0.5,
      numeratorIds: ["r2"],
      denominatorIds: ["r2", "r3"],
      unknownIds: [],
    });

    assert.deepEqual(report.current.metrics.wrongRecommendation, {
      numerator: 1,
      denominator: 2,
      rate: 0.5,
      numeratorIds: ["r4"],
      denominatorIds: ["r4", "r5"],
      unknownIds: [],
    });

    assert.deepEqual(report.current.metrics.accuracy, {
      numerator: 6,
      denominator: 10,
      rate: 0.6,
      numeratorIds: ["r1", "r2", "r4"],
      denominatorIds: ["r1", "r2", "r3", "r4"],
      unknownIds: [],
    });

    assert.deepEqual(report.current.metrics.coverage, {
      numerator: 4,
      denominator: 8,
      rate: 0.5,
      numeratorIds: ["r1", "r4"],
      denominatorIds: ["r1", "r3", "r4"],
      unknownIds: [],
    });

    assert.ok(
      report.warnings.some(
        (w) =>
          w.includes("excludes 3 of 9") &&
          w.includes("error=1") &&
          w.includes("not_run=1") &&
          w.includes("incomparable=1")
      )
    );
  });

  it("retains unknown judgments in denominators without counting them as positives and emits warnings", () => {
    const csv = toCsv([
      makeRow({
        run_id: "u1",
        prompt_id: "p-d1",
        prompt_text: "Discovery 1",
        prompt_type: "discovery",
        brand_mentioned: "unknown",
        official_site_cited: "unknown",
        explicitly_recommended: "unknown",
        constraints_match: "unknown",
        expected_fact_slots: "3",
        correct_fact_slots: "0",
      }),
      makeRow({
        run_id: "u2",
        prompt_id: "p-d2",
        prompt_text: "Discovery 2",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "unknown",
        constraints_match: "N/A",
        expected_fact_slots: "3",
        correct_fact_slots: "3",
      }),
      makeRow({
        run_id: "u3",
        prompt_id: "p-n1",
        prompt_text: "Negative 1",
        prompt_type: "negative",
        brand_mentioned: "yes",
        official_site_cited: "no",
        explicitly_recommended: "yes",
        constraints_match: "unknown",
      }),
      makeRow({
        run_id: "u4",
        prompt_id: "p-n2",
        prompt_text: "Negative 2",
        prompt_type: "negative",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "unknown",
      }),
    ]);

    const report = measureRuns(csv);
    const { metrics } = report.current;

    assert.equal(metrics.mention.numerator, 2);
    assert.equal(metrics.mention.denominator, 4);
    assert.equal(metrics.mention.rate, 0.5);
    assert.deepEqual(metrics.mention.unknownIds, ["u1"]);

    assert.equal(metrics.officialCitation.numerator, 1);
    assert.equal(metrics.officialCitation.denominator, 4);
    assert.deepEqual(metrics.officialCitation.unknownIds, ["u1"]);

    assert.equal(metrics.recommendation.numerator, 0);
    assert.equal(metrics.recommendation.denominator, 2);
    assert.equal(metrics.recommendation.rate, 0);
    assert.deepEqual(metrics.recommendation.unknownIds, ["u1", "u2"]);

    // u4 is explicitly not recommended (explicitly_recommended=no), so it is not an unknown wrong recommendation even when constraints_match=unknown
    assert.equal(metrics.wrongRecommendation.numerator, 0);
    assert.equal(metrics.wrongRecommendation.denominator, 2);
    assert.deepEqual(metrics.wrongRecommendation.unknownIds, ["u3"]);

    assert.equal(metrics.coverage.numerator, 3);
    assert.equal(metrics.coverage.denominator, 6);
    assert.equal(metrics.coverage.rate, 0.5);
    assert.deepEqual(metrics.coverage.denominatorIds, ["u1", "u2"]);
    assert.deepEqual(metrics.coverage.numeratorIds, ["u2"]);
    assert.deepEqual(metrics.coverage.unknownIds, []);

    assert.ok(report.warnings.some((w) => w.includes("mention") && w.includes("u1")));
    assert.ok(report.warnings.some((w) => w.includes("recommendation") && w.includes("u1, u2")));
    assert.ok(report.warnings.some((w) => w.includes("wrongRecommendation") && w.includes("u3")));
    assert.throws(() => measureRuns(toCsv([makeRow({ expected_fact_slots: "3", correct_fact_slots: "" })])), /correct_fact_slots/);
  });

  it("splits groups within one surface by campaign, platform, model, locale, search_mode, and prompt_type", () => {
    const csv = toCsv([
      makeRow({
        run_id: "g1",
        campaign_id: "cmp-a",
        platform: "chatgpt",
        model: "gpt-4o",
        locale: "en-US",
        product_surface: "web",
        search_mode: "search_on",
        prompt_type: "brand",
        brand_mentioned: "yes",
      }),
      makeRow({
        run_id: "g2",
        campaign_id: "cmp-a",
        platform: "chatgpt",
        model: "gpt-4o",
        locale: "en-US",
        product_surface: "web",
        search_mode: "search_on",
        prompt_type: "brand",
        brand_mentioned: "no",
      }),
      makeRow({
        run_id: "g3",
        campaign_id: "cmp-a",
        platform: "chatgpt",
        model: "gpt-4o",
        locale: "en-US",
        product_surface: "web",
        search_mode: "search_off",
        prompt_type: "brand",
        brand_mentioned: "yes",
      }),
      makeRow({
        run_id: "g4",
        prompt_id: "p-discovery-1",
        prompt_text: "Which cloud service should I try?",
        campaign_id: "cmp-a",
        platform: "perplexity",
        model: "sonar",
        locale: "ja-JP",
        product_surface: "web",
        search_mode: "search_on",
        prompt_type: "discovery",
        explicitly_recommended: "yes",
        constraints_match: "yes",
      }),
      makeRow({
        run_id: "g5",
        campaign_id: "cmp-b",
        platform: "chatgpt",
        model: "gpt-4o",
        locale: "en-US",
        product_surface: "web",
        search_mode: "search_on",
        prompt_type: "brand",
      }),
    ]);

    const report = measureRuns(csv);
    assert.equal(report.groups.length, 4);

    const webBrand = report.groups.find(
      (g) =>
        g.label.includes("cmp-a") &&
        g.label.includes("chatgpt") &&
        g.label.includes("gpt-4o") &&
        g.label.includes("en-US") &&
        g.label.includes("web") &&
        g.label.includes("search_on") &&
        g.label.includes("brand")
    );
    assert.ok(webBrand);
    assert.equal(webBrand.summary.total, 2);
    assert.equal(webBrand.summary.metrics.mention.rate, 0.5);

    const offlineBrand = report.groups.find(
      (g) => g.label.includes("web") && g.label.includes("search_off")
    );
    assert.ok(offlineBrand);
    assert.equal(offlineBrand.summary.total, 1);

    const jpDisc = report.groups.find(
      (g) =>
        g.label.includes("perplexity") &&
        g.label.includes("sonar") &&
        g.label.includes("ja-JP") &&
        g.label.includes("discovery")
    );
    assert.ok(jpDisc);
    assert.equal(jpDisc.summary.metrics.recommendation.rate, 1);

    const cmpB = report.groups.find((g) => g.label.includes("cmp-b"));
    assert.ok(cmpB);
    assert.equal(cmpB.summary.total, 1);
  });

  it("compares a valid older baseline with different run IDs and computes exact percentage-point deltas", () => {
    const baselineRows = [
      makeRow({
        run_id: "base-1",
        run_at: "2026-06-01T09:00:00Z",
        prompt_id: "p-b1",
        prompt_text: "What does Acme support?",
        prompt_type: "brand",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "3",
        incorrect_claims: "2",
        unverifiable_claims: "0",
        expected_fact_slots: "5",
        correct_fact_slots: "3",
      }),
      makeRow({
        run_id: "base-2",
        run_at: "2026-06-01T09:05:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best managed Postgres host?",
        prompt_type: "discovery",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "3",
        incorrect_claims: "2",
        unverifiable_claims: "0",
        expected_fact_slots: "5",
        correct_fact_slots: "2",
      }),
      makeRow({
        run_id: "base-3",
        run_at: "2026-06-01T09:10:00Z",
        prompt_id: "p-d2",
        prompt_text: "Best HIPAA cloud host?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "yes",
        correct_claims: "N/A",
        incorrect_claims: "N/A",
        expected_fact_slots: "N/A",
        correct_fact_slots: "N/A",
      }),
      makeRow({
        run_id: "base-4",
        run_at: "2026-06-01T09:15:00Z",
        prompt_id: "p-b2",
        prompt_text: "Acme SLA terms?",
        prompt_type: "brand",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "N/A",
        incorrect_claims: "N/A",
        expected_fact_slots: "",
        correct_fact_slots: "",
      }),
    ];

    // Deliberately shuffle row order with new run_ids while verifying 0.7 - 0.6 = 10pp without floating-point error and null wrongRecommendation on empty denominator
    const currentRows = [
      makeRow({
        run_id: "curr-4",
        run_at: "2026-06-15T10:15:00Z",
        prompt_id: "p-b2",
        prompt_text: "Acme SLA terms?",
        prompt_type: "brand",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "N/A",
        incorrect_claims: "N/A",
        expected_fact_slots: "N/A",
        correct_fact_slots: "N/A",
      }),
      makeRow({
        run_id: "curr-1",
        run_at: "2026-06-15T10:00:00Z",
        prompt_id: "p-b1",
        prompt_text: "What does Acme support?",
        prompt_type: "brand",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "no",
        constraints_match: "N/A",
        correct_claims: "4",
        incorrect_claims: "1",
        unverifiable_claims: "0",
        expected_fact_slots: "5",
        correct_fact_slots: "4",
      }),
      makeRow({
        run_id: "curr-3",
        run_at: "2026-06-15T10:10:00Z",
        prompt_id: "p-d2",
        prompt_text: "Best HIPAA cloud host?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "yes",
        correct_claims: "N/A",
        incorrect_claims: "N/A",
        expected_fact_slots: "N/A",
        correct_fact_slots: "N/A",
      }),
      makeRow({
        run_id: "curr-2",
        run_at: "2026-06-15T10:05:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best managed Postgres host?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "no",
        explicitly_recommended: "yes",
        constraints_match: "yes",
        correct_claims: "3",
        incorrect_claims: "2",
        unverifiable_claims: "0",
        expected_fact_slots: "5",
        correct_fact_slots: "2",
      }),
    ];

    const report = measureRuns(toCsv(currentRows), toCsv(baselineRows));

    assert.equal(report.comparable, true);
    assert.deepEqual(report.warnings, []);
    assert.ok(report.baseline !== null);
    assert.equal(report.baselineGroups.length, 2);
    assert.equal(report.groups.length, 2);

    // mention: 3/4 (75%) - 2/4 (50%) = +25 pp
    // recommendation: 2/2 (100%) - 1/2 (50%) = +50 pp
    // wrongRecommendation: 0/0 vs 0/0 -> null
    // officialCitation: 2/4 (50%) - 2/4 (50%) = 0 pp
    // accuracy: 7/10 (70%) - 6/10 (60%) = +10 pp (exact without floating-point drift)
    // coverage: 6/10 (60%) - 5/10 (50%) = +10 pp
    assert.deepEqual(report.deltaPp, {
      mention: 25,
      recommendation: 50,
      wrongRecommendation: null,
      officialCitation: 0,
      accuracy: 10,
      coverage: 10,
    });
  });

  it("suppresses only the affected metric delta when comparable runs have relevant unknown judgments", () => {
    const baseline = toCsv([
      makeRow({
        run_id: "b1",
        run_at: "2026-06-01T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best tool?",
        prompt_type: "discovery",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
      }),
    ]);

    const current = toCsv([
      makeRow({
        run_id: "c1",
        run_at: "2026-06-02T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best tool?",
        prompt_type: "discovery",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "unknown",
      }),
    ]);

    const report = measureRuns(current, baseline);
    assert.equal(report.comparable, true);
    assert.ok(report.deltaPp !== null);
    assert.equal(report.deltaPp.mention, 100);
    assert.equal(report.deltaPp.officialCitation, 100);
    assert.equal(report.deltaPp.recommendation, null);
    assert.ok(
      report.warnings.some((w) => w.includes("Delta for recommendation is suppressed"))
    );
  });

  it("suppresses all deltas with warnings on mismatched conditions, repetitions, expected slots, incomplete status, or reversed chronology", () => {
    const basePair = [
      makeRow({
        run_id: "b1",
        run_at: "2026-06-01T10:00:00Z",
        prompt_id: "p1",
        prompt_text: "Prompt one",
        prompt_type: "discovery",
        expected_fact_slots: "3",
        correct_fact_slots: "2",
      }),
      makeRow({
        run_id: "b2",
        run_at: "2026-06-01T10:05:00Z",
        prompt_id: "p2",
        prompt_text: "Prompt two",
        prompt_type: "brand",
        expected_fact_slots: "2",
        correct_fact_slots: "2",
      }),
    ];
    const baseCsv = toCsv(basePair);

    const makeCurr = (patchFirst = {}, patchSecond = {}) =>
      toCsv([
        makeRow({
          run_id: "c1",
          run_at: "2026-06-10T10:00:00Z",
          prompt_id: "p1",
          prompt_text: "Prompt one",
          prompt_type: "discovery",
          expected_fact_slots: "3",
          correct_fact_slots: "3",
          ...patchFirst,
        }),
        makeRow({
          run_id: "c2",
          run_at: "2026-06-10T10:05:00Z",
          prompt_id: "p2",
          prompt_text: "Prompt two",
          prompt_type: "brand",
          expected_fact_slots: "2",
          correct_fact_slots: "2",
          ...patchSecond,
        }),
      ]);

    const mismatchCases = [
      ["multi-round campaign_id", makeCurr({ campaign_id: "q2-2026" }, { campaign_id: "q3-2026" }), /campaign_id/],
      ["prompt_set_version", makeCurr({ prompt_set_version: "v2" }, { prompt_set_version: "v2" }), /prompt_set_version/],
      ["prompt_id", makeCurr({ prompt_id: "p3" }), /Prompt set differs/],
      ["prompt_text", makeCurr({ prompt_text: "Prompt one edited" }), /prompt_text or prompt_type/],
      ["prompt_type", makeCurr({ prompt_type: "negative" }), /prompt_text or prompt_type/],
      ["platform", makeCurr({ platform: "claude" }, { platform: "claude" }), /platform/],
      ["model", makeCurr({ model: "gpt-5" }, { model: "gpt-5" }), /model/],
      ["locale", makeCurr({ locale: "en-GB" }, { locale: "en-GB" }), /locale/],
      ["location_setting", makeCurr({ location_setting: "UK" }, { location_setting: "UK" }), /location_setting/],
      ["product_surface", makeCurr({ product_surface: "api" }, { product_surface: "api" }), /product_surface/],
      ["search_mode", makeCurr({ search_mode: "search_off" }, { search_mode: "search_off" }), /search_mode/],
      ["personalization_condition", makeCurr({ personalization_condition: "on" }, { personalization_condition: "on" }), /personalization_condition/],
      ["new_session", makeCurr({ new_session: "no" }, { new_session: "no" }), /new_session/],
      ["expected_fact_slots", makeCurr({ expected_fact_slots: "4" }), /expected_fact_slots/],
      ["incomplete status", makeCurr({ run_status: "error", correct_fact_slots: "" }), /Incomplete or non-valid/],
      [
        "reversed chronology across timezones",
        makeCurr(
          { run_at: "2026-06-01T18:00:00+09:00" }, // = 09:00Z, earlier than baseline 10:00Z
          { run_at: "2026-06-01T18:05:00+09:00" }
        ),
        /chronologically reversed/,
      ],
    ];

    for (const [label, currCsv, pattern] of mismatchCases) {
      const report = measureRuns(currCsv, baseCsv);
      assert.equal(report.comparable, false, `Expected comparable=false for ${label}`);
      assert.equal(report.deltaPp, null, `Expected deltaPp=null for ${label}`);
      assert.ok(
        report.warnings.some((w) => pattern.test(w)),
        `Expected warning matching ${pattern} for ${label}, got: ${JSON.stringify(report.warnings)}`
      );
    }

    // Unequal repetitions per condition: same total rows and prompt set, but swapped P1/P2 repeat counts (2+1 vs 1+2)
    const baseReps = toCsv([
      makeRow({ run_id: "b1", run_at: "2026-06-01T10:00:00Z", prompt_id: "p1", prompt_text: "P1" }),
      makeRow({ run_id: "b2", run_at: "2026-06-01T10:01:00Z", prompt_id: "p1", prompt_text: "P1" }),
      makeRow({ run_id: "b3", run_at: "2026-06-01T10:02:00Z", prompt_id: "p2", prompt_text: "P2" }),
    ]);
    const currReps = toCsv([
      makeRow({ run_id: "c1", run_at: "2026-06-02T10:00:00Z", prompt_id: "p1", prompt_text: "P1" }),
      makeRow({ run_id: "c2", run_at: "2026-06-02T10:01:00Z", prompt_id: "p2", prompt_text: "P2" }),
      makeRow({ run_id: "c3", run_at: "2026-06-02T10:02:00Z", prompt_id: "p2", prompt_text: "P2" }),
    ]);
    const repReport = measureRuns(currReps, baseReps);
    assert.equal(repReport.comparable, false);
    assert.equal(repReport.deltaPp, null);
    assert.ok(repReport.warnings.some((w) => /repetition/i.test(w)));

    // Single-round comparison allows different campaign_ids between baseline and current, normalizing group labels for comparison
    const roundPairBase = toCsv([
      makeRow({ run_id: "b1", campaign_id: "round-1", run_at: "2026-06-01T10:00:00Z", brand_mentioned: "no" }),
    ]);
    const roundPairCurr = toCsv([
      makeRow({ run_id: "c1", campaign_id: "round-2", run_at: "2026-06-02T10:00:00Z", brand_mentioned: "yes" }),
    ]);
    const roundPairReport = measureRuns(roundPairCurr, roundPairBase);
    assert.equal(roundPairReport.comparable, true);
    assert.equal(roundPairReport.deltaPp?.mention, 100);
    assert.equal(roundPairReport.groups[0]?.label, roundPairReport.baselineGroups[0]?.label);
    assert.ok(roundPairReport.groups[0]?.label.includes("round-1 → round-2"));

    // Missing run_at must not be misclassified as reverse chronological order
    const noDateBase = toCsv([
      makeRow({ run_id: "b1", run_at: "", brand_mentioned: "no" }),
    ]);
    const noDateCurr = toCsv([
      makeRow({ run_id: "c1", run_at: "", brand_mentioned: "yes" }),
    ]);
    const noDateReport = measureRuns(noDateCurr, noDateBase);
    assert.equal(noDateReport.comparable, true);
    assert.equal(noDateReport.deltaPp?.mention, 100);
  });

  it("stays strictly offline, ignores evidence paths/URLs, handles prototype keys, and rejects invalid count bounds", () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("Network access is forbidden during offline measurement");
    };

    try {
      const csv = toCsv([
        makeRow({
          campaign_id: "__proto__",
          prompt_id: "constructor",
          run_id: "toString",
          answer_evidence_path: "/nonexistent/secret/../../etc/passwd",
          citation_urls: "https://nonexistent.invalid/evidence https://127.0.0.1:1/bad",
          brand_mentioned: "yes",
          official_site_cited: "yes",
        }),
      ]);

      const report = measureRuns(csv);
      assert.equal(report.current.total, 1);
      assert.equal(report.current.metrics.mention.rate, 1);
      assert.deepEqual(report.current.metrics.mention.numeratorIds, ["toString"]);
      assert.equal(report.groups.length, 1);
      assert.ok(report.groups[0].label.includes("__proto__"));
    } finally {
      globalThis.fetch = originalFetch;
    }

    const overflowSlotsCsv = toCsv([
      makeRow({
        run_id: "bad-slots",
        expected_fact_slots: "2",
        correct_fact_slots: "3",
      }),
    ]);
    assert.throws(() => measureRuns(overflowSlotsCsv), Error);

    const unexpectedSlotsCsv = toCsv([
      makeRow({
        run_id: "bad-na-slots",
        expected_fact_slots: "N/A",
        correct_fact_slots: "1",
      }),
    ]);
    assert.throws(() => measureRuns(unexpectedSlotsCsv), Error);
  });
});
