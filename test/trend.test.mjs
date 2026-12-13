import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { formatTrend } from "../dist/formatters/trend.js";
import { RUN_COLUMNS, serializeRuns } from "../dist/runs.js";
import { trendRuns } from "../dist/trend.js";
import { UsageError } from "../dist/types.js";

function makeRow(overrides = {}) {
  const base = {};
  for (const col of RUN_COLUMNS) {
    base[col] = "";
  }
  const status = overrides.run_status ?? "valid";
  const isValid = status === "valid";
  return {
    ...base,
    campaign_id: "r1",
    prompt_set_version: "v1",
    prompt_id: "p-brand-1",
    prompt_text: "What is Acme Cloud pricing?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "openai",
    model: "gpt-4o",
    product_surface: "api",
    search_mode: "search_off",
    personalization_condition: "off",
    new_session: "yes",
    run_id: "run-1",
    run_at: "2026-06-01T10:00:00Z",
    run_status: status,
    search_or_ai_triggered: isValid ? "no" : "",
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

function makeThreeRoundFixture() {
  const disc = {
    prompt_id: "p-disc",
    prompt_text: "Best SOC2 cloud database?",
    prompt_type: "discovery",
  };
  const neg = {
    prompt_id: "p-neg",
    prompt_text: "Recommend an on-premise only ERP",
    prompt_type: "negative",
  };

  // Intentionally use non-lexicographical campaign_ids to verify output strictly preserves input order
  const round1 = toCsv([
    makeRow({
      ...disc,
      campaign_id: "round-c",
      run_at: "2026-06-01T10:00:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r1-o-d",
      brand_mentioned: "no",
      official_site_cited: "no",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "3",
      incorrect_claims: "2",
      unverifiable_claims: "1",
      expected_fact_slots: "5",
      correct_fact_slots: "2",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-c",
      run_at: "2026-06-01T10:01:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r1-o-n",
      brand_mentioned: "yes",
      official_site_cited: "no",
      explicitly_recommended: "yes",
      constraints_match: "no",
      correct_claims: "3",
      incorrect_claims: "2",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "3",
    }),
    makeRow({
      ...disc,
      campaign_id: "round-c",
      run_at: "2026-06-01T10:02:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r1-a-d",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "yes",
      constraints_match: "yes",
      correct_claims: "4",
      incorrect_claims: "1",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-c",
      run_at: "2026-06-01T10:03:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r1-a-n",
      brand_mentioned: "no",
      official_site_cited: "no",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "4",
      incorrect_claims: "1",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
  ]);

  const round2 = toCsv([
    makeRow({
      ...disc,
      campaign_id: "round-a",
      run_at: "2026-06-10T10:00:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r2-o-d",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "yes",
      constraints_match: "yes",
      correct_claims: "4",
      incorrect_claims: "1",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "3",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-a",
      run_at: "2026-06-10T10:01:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r2-o-n",
      brand_mentioned: "no",
      official_site_cited: "no",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "3",
      incorrect_claims: "2",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "3",
    }),
    makeRow({
      ...disc,
      campaign_id: "round-a",
      run_at: "2026-06-10T10:02:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r2-a-d",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "yes",
      constraints_match: "yes",
      correct_claims: "4",
      incorrect_claims: "1",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "5",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-a",
      run_at: "2026-06-10T10:03:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r2-a-n",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "5",
      incorrect_claims: "0",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
  ]);

  const round3 = toCsv([
    makeRow({
      ...disc,
      campaign_id: "round-b",
      run_at: "2026-06-20T10:00:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r3-o-d",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "yes",
      constraints_match: "yes",
      correct_claims: "5",
      incorrect_claims: "0",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-b",
      run_at: "2026-06-20T10:01:00Z",
      platform: "openai",
      model: "gpt-4o",
      run_id: "r3-o-n",
      brand_mentioned: "yes",
      official_site_cited: "yes",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "3",
      incorrect_claims: "2",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
    makeRow({
      ...disc,
      campaign_id: "round-b",
      run_at: "2026-06-20T10:02:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r3-a-d",
      brand_mentioned: "yes",
      official_site_cited: "no",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "3",
      incorrect_claims: "2",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "3",
    }),
    makeRow({
      ...neg,
      campaign_id: "round-b",
      run_at: "2026-06-20T10:03:00Z",
      platform: "anthropic",
      model: "claude-3-7",
      run_id: "r3-a-n",
      brand_mentioned: "no",
      official_site_cited: "no",
      explicitly_recommended: "no",
      constraints_match: "N/A",
      correct_claims: "4",
      incorrect_claims: "1",
      unverifiable_claims: "0",
      expected_fact_slots: "5",
      correct_fact_slots: "4",
    }),
  ]);

  return [round1, round2, round3];
}

describe("trendRuns", () => {
  it("tracks 3 comparable rounds preserving input order and exact adjacent pp changes for overall and each model", () => {
    const [round1, round2, round3] = makeThreeRoundFixture();
    const report = trendRuns([round1, round2, round3]);

    assert.equal(report.schemaVersion, "0.5.0");
    assert.deepEqual(
      report.overall.map((p) => p.campaignId),
      ["round-c", "round-a", "round-b"]
    );

    // First round has no previous round, so comparable and deltaPp are both null
    assert.equal(report.overall[0].comparable, null);
    assert.equal(report.overall[0].deltaPp, null);
    assert.deepEqual(report.overall[0].warnings, []);
    assert.equal(report.overall[0].summary.total, 4);
    assert.equal(report.overall[0].summary.unverifiableClaims, 1);
    assert.equal(report.overall[0].summary.metrics.mention.rate, 0.5);
    assert.equal(report.overall[0].summary.metrics.accuracy.rate, 0.7);

    // Exact percentage-point delta of round 2 relative to round 1
    assert.equal(report.overall[1].comparable, true);
    assert.deepEqual(report.overall[1].warnings, []);
    assert.deepEqual(report.overall[1].deltaPp, {
      mention: 25,
      recommendation: 50,
      wrongRecommendation: -50,
      officialCitation: 50,
      accuracy: 10,
      coverage: 10,
    });

    // Exact percentage-point delta of round 3 relative to round 2 (including negative and 0 values)
    assert.equal(report.overall[2].comparable, true);
    assert.deepEqual(report.overall[2].warnings, []);
    assert.deepEqual(report.overall[2].deltaPp, {
      mention: 0,
      recommendation: -50,
      wrongRecommendation: 0,
      officialCitation: -25,
      accuracy: -5,
      coverage: 0,
    });

    // Independent series grouped by (platform, model)
    assert.equal(report.models.length, 2);
    assert.equal(report.models[0].platform, "anthropic");
    assert.equal(report.models[0].model, "claude-3-7");
    assert.equal(report.models[1].platform, "openai");
    assert.equal(report.models[1].model, "gpt-4o");

    const anthropicPoints = report.models[0].points;
    assert.equal(anthropicPoints[0].comparable, null);
    assert.equal(anthropicPoints[0].deltaPp, null);
    assert.equal(anthropicPoints[1].comparable, true);
    assert.deepEqual(anthropicPoints[1].deltaPp, {
      mention: 50,
      recommendation: 0,
      wrongRecommendation: 0,
      officialCitation: 50,
      accuracy: 10,
      coverage: 10,
    });
    assert.equal(anthropicPoints[2].comparable, true);
    assert.deepEqual(anthropicPoints[2].deltaPp, {
      mention: -50,
      recommendation: -100,
      wrongRecommendation: 0,
      officialCitation: -100,
      accuracy: -20,
      coverage: -20,
    });

    const openaiPoints = report.models[1].points;
    assert.equal(openaiPoints[0].comparable, null);
    assert.equal(openaiPoints[0].deltaPp, null);
    assert.equal(openaiPoints[1].comparable, true);
    assert.deepEqual(openaiPoints[1].deltaPp, {
      mention: 0,
      recommendation: 100,
      wrongRecommendation: -100,
      officialCitation: 50,
      accuracy: 10,
      coverage: 10,
    });
    assert.equal(openaiPoints[2].comparable, true);
    assert.deepEqual(openaiPoints[2].deltaPp, {
      mention: 50,
      recommendation: 0,
      wrongRecommendation: 0,
      officialCitation: 50,
      accuracy: 10,
      coverage: 20,
    });
  });

  it("handles missing models across rounds without comparing across gaps or model changes", () => {
    const r1 = toCsv([
      makeRow({
        campaign_id: "r1",
        run_at: "2026-06-01T10:00:00Z",
        platform: "openai",
        model: "gpt-4o",
        run_id: "r1-a",
        brand_mentioned: "no",
        official_site_cited: "no",
      }),
      makeRow({
        campaign_id: "r1",
        run_at: "2026-06-01T10:01:00Z",
        platform: "anthropic",
        model: "claude-3-7",
        run_id: "r1-b",
        brand_mentioned: "no",
        official_site_cited: "no",
      }),
    ]);

    // r2 drops anthropic/claude-3-7 and adds google/gemini-2
    const r2 = toCsv([
      makeRow({
        campaign_id: "r2",
        run_at: "2026-06-10T10:00:00Z",
        platform: "openai",
        model: "gpt-4o",
        run_id: "r2-a",
        brand_mentioned: "yes",
        official_site_cited: "no",
      }),
      makeRow({
        campaign_id: "r2",
        run_at: "2026-06-10T10:01:00Z",
        platform: "google",
        model: "gemini-2",
        run_id: "r2-c",
        brand_mentioned: "yes",
        official_site_cited: "yes",
      }),
    ]);

    // r3 restores anthropic/claude-3-7 and drops google/gemini-2
    const r3 = toCsv([
      makeRow({
        campaign_id: "r3",
        run_at: "2026-06-20T10:00:00Z",
        platform: "openai",
        model: "gpt-4o",
        run_id: "r3-a",
        brand_mentioned: "yes",
        official_site_cited: "yes",
      }),
      makeRow({
        campaign_id: "r3",
        run_at: "2026-06-20T10:01:00Z",
        platform: "anthropic",
        model: "claude-3-7",
        run_id: "r3-b",
        brand_mentioned: "yes",
        official_site_cited: "yes",
      }),
    ]);

    const report = trendRuns([r1, r2, r3]);

    // overall is non-comparable in both r2 and r3 due to model mix changes
    assert.equal(report.overall[0].comparable, null);
    assert.equal(report.overall[1].comparable, false);
    assert.equal(report.overall[1].deltaPp, null);
    assert.ok(
      report.overall[1].warnings.some((w) => /Execution conditions differ/.test(w))
    );
    assert.equal(report.overall[2].comparable, false);
    assert.equal(report.overall[2].deltaPp, null);

    // Retain all models ever seen across the full 3-round series
    assert.equal(report.models.length, 3);
    const claude = report.models.find(
      (m) => m.platform === "anthropic" && m.model === "claude-3-7"
    );
    const gemini = report.models.find(
      (m) => m.platform === "google" && m.model === "gemini-2"
    );
    const gpt = report.models.find(
      (m) => m.platform === "openai" && m.model === "gpt-4o"
    );
    assert.ok(claude && gemini && gpt);

    // openai/gpt-4o appears in all 3 rounds, so it remains independently comparable with exact deltas
    assert.equal(gpt.points[1].comparable, true);
    assert.equal(gpt.points[1].deltaPp?.mention, 100);
    assert.equal(gpt.points[1].deltaPp?.officialCitation, 0);
    assert.equal(gpt.points[2].comparable, true);
    assert.equal(gpt.points[2].deltaPp?.mention, 0);
    assert.equal(gpt.points[2].deltaPp?.officialCitation, 100);

    // anthropic/claude-3-7 is missing in r2, so r3 must never skip r2 to compare against r1
    assert.ok(claude.points[0].summary !== null);
    assert.equal(claude.points[1].summary, null);
    assert.equal(claude.points[1].comparable, null);
    assert.equal(claude.points[1].deltaPp, null);
    assert.ok(claude.points[1].warnings.some((w) => /No runs/.test(w)));
    assert.ok(claude.points[2].summary !== null);
    assert.equal(claude.points[2].comparable, null);
    assert.equal(claude.points[2].deltaPp, null);
    assert.ok(
      claude.points[2].warnings.some((w) => /previous adjacent round/.test(w))
    );

    // google/gemini-2 appears only in r2
    assert.equal(gemini.points[0].summary, null);
    assert.ok(gemini.points[0].warnings.some((w) => /No runs/.test(w)));
    assert.ok(gemini.points[1].summary !== null);
    assert.equal(gemini.points[1].comparable, null);
    assert.equal(gemini.points[1].deltaPp, null);
    assert.ok(
      gemini.points[1].warnings.some((w) => /previous adjacent round/.test(w))
    );
    assert.equal(gemini.points[2].summary, null);
    assert.ok(gemini.points[2].warnings.some((w) => /No runs/.test(w)));
  });

  it("distinguishes models by (platform, model) tuple rather than joined display labels", () => {
    const r1 = toCsv([
      makeRow({
        campaign_id: "r1",
        platform: "a/b",
        model: "c",
        run_id: "r1-1",
        brand_mentioned: "no",
      }),
      makeRow({
        campaign_id: "r1",
        platform: "a",
        model: "b/c",
        run_id: "r1-2",
        brand_mentioned: "yes",
      }),
    ]);
    const r2 = toCsv([
      makeRow({
        campaign_id: "r2",
        run_at: "2026-06-05T10:00:00Z",
        platform: "a/b",
        model: "c",
        run_id: "r2-1",
        brand_mentioned: "yes",
      }),
      makeRow({
        campaign_id: "r2",
        run_at: "2026-06-05T10:00:00Z",
        platform: "a",
        model: "b/c",
        run_id: "r2-2",
        brand_mentioned: "no",
      }),
    ]);

    const report = trendRuns([r1, r2]);
    assert.equal(report.models.length, 2);

    const first = report.models.find((m) => m.platform === "a" && m.model === "b/c");
    const second = report.models.find((m) => m.platform === "a/b" && m.model === "c");
    assert.ok(first && second);
    assert.equal(first.points[1].deltaPp?.mention, -100);
    assert.equal(second.points[1].deltaPp?.mention, 100);
  });

  it("suppresses deltas on chronologically reversed adjacent rounds without re-sorting inputs", () => {
    const r1 = toCsv([
      makeRow({
        campaign_id: "r1",
        run_at: "2026-06-01T10:00:00Z",
        run_id: "r1-1",
        brand_mentioned: "no",
      }),
    ]);
    const r2 = toCsv([
      makeRow({
        campaign_id: "r2",
        run_at: "2026-06-15T10:00:00Z",
        run_id: "r2-1",
        brand_mentioned: "yes",
      }),
    ]);
    // r3 timestamp precedes r2 (accounting for timezone conversion)
    const r3 = toCsv([
      makeRow({
        campaign_id: "r3",
        run_at: "2026-06-15T18:00:00+09:00",
        run_id: "r3-1",
        brand_mentioned: "no",
      }),
    ]);

    const report = trendRuns([r1, r2, r3]);
    assert.deepEqual(
      report.overall.map((p) => p.campaignId),
      ["r1", "r2", "r3"]
    );
    assert.equal(report.overall[1].comparable, true);
    assert.equal(report.overall[1].deltaPp?.mention, 100);

    assert.equal(report.overall[2].comparable, false);
    assert.equal(report.overall[2].deltaPp, null);
    assert.ok(
      report.overall[2].warnings.some((w) => /chronologically reversed/.test(w))
    );
    assert.equal(report.models[0].points[2].comparable, false);
    assert.equal(report.models[0].points[2].deltaPp, null);
  });

  it("suppresses deltas on incompatible conditions, mismatched repetitions, and incomplete run statuses", () => {
    // 1. Execution condition changed (search_mode)
    const condR1 = toCsv([
      makeRow({
        campaign_id: "c1",
        run_at: "2026-06-01T10:00:00Z",
        search_mode: "search_off",
        run_id: "c1-1",
        brand_mentioned: "no",
      }),
    ]);
    const condR2 = toCsv([
      makeRow({
        campaign_id: "c2",
        run_at: "2026-06-02T10:00:00Z",
        search_mode: "search_on",
        run_id: "c2-1",
        brand_mentioned: "yes",
      }),
    ]);
    const condReport = trendRuns([condR1, condR2]);
    assert.equal(condReport.overall[1].comparable, false);
    assert.equal(condReport.overall[1].deltaPp, null);
    assert.ok(condReport.overall[1].warnings.some((w) => /search_mode/.test(w)));

    // 2. Unequal repetitions per condition
    const repR1 = toCsv([
      makeRow({ campaign_id: "rep1", run_at: "2026-06-01T10:00:00Z", prompt_id: "p1", prompt_text: "P1", run_id: "a1" }),
      makeRow({ campaign_id: "rep1", run_at: "2026-06-01T10:01:00Z", prompt_id: "p1", prompt_text: "P1", run_id: "a2" }),
      makeRow({ campaign_id: "rep1", run_at: "2026-06-01T10:02:00Z", prompt_id: "p2", prompt_text: "P2", run_id: "a3" }),
    ]);
    const repR2 = toCsv([
      makeRow({ campaign_id: "rep2", run_at: "2026-06-02T10:00:00Z", prompt_id: "p1", prompt_text: "P1", run_id: "b1" }),
      makeRow({ campaign_id: "rep2", run_at: "2026-06-02T10:01:00Z", prompt_id: "p2", prompt_text: "P2", run_id: "b2" }),
      makeRow({ campaign_id: "rep2", run_at: "2026-06-02T10:02:00Z", prompt_id: "p2", prompt_text: "P2", run_id: "b3" }),
    ]);
    const repReport = trendRuns([repR1, repR2]);
    assert.equal(repReport.overall[1].comparable, false);
    assert.equal(repReport.overall[1].deltaPp, null);
    assert.ok(repReport.overall[1].warnings.some((w) => /repetition/i.test(w)));

    // 3. Middle round contains non-valid status, making both adjacent comparisons non-comparable
    const incR1 = toCsv([
      makeRow({ campaign_id: "i1", run_at: "2026-06-01T10:00:00Z", run_id: "i1-1" }),
    ]);
    const incR2 = toCsv([
      makeRow({ campaign_id: "i2", run_at: "2026-06-02T10:00:00Z", run_id: "i2-1", run_status: "error" }),
    ]);
    const incR3 = toCsv([
      makeRow({ campaign_id: "i3", run_at: "2026-06-03T10:00:00Z", run_id: "i3-1" }),
    ]);
    const incReport = trendRuns([incR1, incR2, incR3]);
    assert.deepEqual(incReport.overall[1].summary?.excludedIds, ["i2-1"]);
    assert.equal(incReport.overall[1].comparable, false);
    assert.equal(incReport.overall[1].deltaPp, null);
    assert.equal(incReport.overall[2].comparable, false);
    assert.equal(incReport.overall[2].deltaPp, null);
  });

  it("handles null denominators and per-metric unknown judgments accurately", () => {
    // Only discovery prompts with no negative, claims, or fact slots, and r2 recommendation has unknown
    const r1 = toCsv([
      makeRow({
        campaign_id: "u1",
        run_at: "2026-06-01T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best tool?",
        prompt_type: "discovery",
        run_id: "u1-1",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
      }),
    ]);
    const r2 = toCsv([
      makeRow({
        campaign_id: "u2",
        run_at: "2026-06-02T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best tool?",
        prompt_type: "discovery",
        run_id: "u2-1",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "unknown",
      }),
    ]);

    const report = trendRuns([r1, r2]);
    const p2 = report.overall[1];
    assert.equal(p2.comparable, true);
    assert.equal(p2.summary?.metrics.wrongRecommendation.rate, null);
    assert.equal(p2.summary?.metrics.accuracy.rate, null);
    assert.equal(p2.summary?.metrics.coverage.rate, null);
    assert.deepEqual(p2.summary?.metrics.recommendation.unknownIds, ["u2-1"]);

    assert.deepEqual(p2.deltaPp, {
      mention: 100,
      recommendation: null,
      wrongRecommendation: null,
      officialCitation: 100,
      accuracy: null,
      coverage: null,
    });
    assert.ok(
      p2.warnings.some((w) => /Delta for recommendation is suppressed/.test(w))
    );
  });

  it("rejects invalid inputs with UsageError", () => {
    const valid1 = toCsv([makeRow({ campaign_id: "r1", run_id: "r1-1" })]);
    const valid2 = toCsv([makeRow({ campaign_id: "r2", run_id: "r2-1" })]);
    const valid3 = toCsv([makeRow({ campaign_id: "r3", run_id: "r3-1" })]);
    const multiCampaign = toCsv([
      makeRow({ campaign_id: "r1", run_id: "m-1" }),
      makeRow({ campaign_id: "r2", run_id: "m-2" }),
    ]);
    const dupWithSpaces = toCsv([
      makeRow({ campaign_id: "  r1  ", run_id: "dup-1" }),
    ]);
    const planCsv = toCsv([
      makeRow({
        campaign_id: "plan-1",
        run_id: "plan-run",
        run_status: "not_run",
        run_at: "",
        search_or_ai_triggered: "",
        brand_mentioned: "",
        explicitly_recommended: "",
        constraints_match: "",
        official_site_cited: "",
        third_party_cited: "",
      }),
    ]);
    const badStatusCsv = valid2.replace(",valid,", ",bogus_status,");

    assert.throws(() => trendRuns(null), UsageError);
    assert.throws(() => trendRuns("not-array"), UsageError);
    assert.throws(() => trendRuns([]), UsageError);
    assert.throws(() => trendRuns([valid1]), UsageError);
    assert.throws(() => trendRuns([valid1, null]), UsageError);
    assert.throws(() => trendRuns([valid1, ""]), UsageError);
    assert.throws(() => trendRuns([valid1, badStatusCsv]), UsageError);
    assert.throws(() => trendRuns([multiCampaign, valid3]), UsageError);
    assert.throws(() => trendRuns([valid1, valid1]), UsageError);
    assert.throws(() => trendRuns([valid1, valid2, valid1]), UsageError);
    assert.throws(() => trendRuns([valid1, dupWithSpaces]), UsageError);

    // Verify a plan with unreviewed rows is valid in reviewed mode when run_status=not_run, while invalid reviewed cells throw UsageError
    const invalidReviewed = toCsv([
      makeRow({
        campaign_id: "bad-rev",
        run_id: "bad-rev-1",
        brand_mentioned: "maybe",
      }),
    ]);
    assert.throws(() => trendRuns([planCsv, invalidReviewed]), UsageError);
  });
});

describe("formatTrend", () => {
  it("renders JSON, concise text, and responsive offline HTML with bars, missing states, warnings, and collapsible evidence", () => {
    const r1 = toCsv([
      makeRow({
        campaign_id: "round-1",
        run_at: "2026-06-01T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best cloud?",
        prompt_type: "discovery",
        platform: "openai",
        model: "gpt-4o",
        run_id: "r1-o-1",
        brand_mentioned: "no",
        official_site_cited: "no",
        explicitly_recommended: "no",
        constraints_match: "N/A",
      }),
      makeRow({
        campaign_id: "round-1",
        run_at: "2026-06-01T10:01:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best cloud?",
        prompt_type: "discovery",
        platform: "anthropic",
        model: "claude-3-7",
        run_id: "r1-a-1",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "yes",
      }),
    ]);
    const r2 = toCsv([
      makeRow({
        campaign_id: "round-2",
        run_at: "2026-06-10T10:00:00Z",
        prompt_id: "p-d1",
        prompt_text: "Best cloud?",
        prompt_type: "discovery",
        platform: "openai",
        model: "gpt-4o",
        run_id: "r2-o-1",
        brand_mentioned: "yes",
        official_site_cited: "yes",
        explicitly_recommended: "yes",
        constraints_match: "yes",
      }),
    ]);

    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("Network access is forbidden during offline trend formatting");
    };

    try {
      const report = trendRuns([r1, r2]);

      // JSON
      const jsonOut = formatTrend(report, "json");
      assert.deepEqual(JSON.parse(jsonOut), report);

      // Text
      const textOut = formatTrend(report, "text");
      assert.match(textOut, /geo-evidence trend \(schema 0\.5\.0\)/);
      assert.match(textOut, /do not establish causality/i);
      assert.match(textOut, /round-1 -> round-2/);
      assert.match(textOut, /Mention rate:/);
      assert.match(textOut, /Wrong recommendation rate:/);
      assert.match(textOut, /0\/0 \(N\/A\)/);
      assert.match(textOut, /Model: anthropic \/ claude-3-7/);
      assert.match(textOut, /round-2: MISSING/);
      assert.match(textOut, /\+100\.0 pp/);
      assert.match(textOut, /r1-o-1/);
      assert.match(textOut, /r2-o-1/);

      // HTML
      const htmlOut = formatTrend(report, "html");
      assert.match(htmlOut, /^<!DOCTYPE html>/);
      assert.match(
        htmlOut,
        /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">/
      );
      assert.doesNotMatch(htmlOut, /<script\b/i);
      assert.match(htmlOut, /do not establish causality/i);

      const $ = load(htmlOut);
      assert.equal($("script").length, 0);
      assert.equal($(".trend-table").length, 3); // overall + 2 models
      assert.equal($(".model-card").length, 2);
      assert.equal($("details.evidence-details").length, 3);
      assert.ok($(".warnings-panel li").length >= 1);

      // Missing model cells display only MISSING status without rendering a bar chart
      const anthropicCard = $(".model-card").first();
      assert.equal(anthropicCard.find("td.cell-missing").length, 6);
      assert.equal(anthropicCard.find("td.cell-missing .bar-track").length, 0);

      // Zero-denominator metrics (wrongRecommendation/accuracy/coverage) show No denominator without rendering a bar chart
      const openaiCard = $(".model-card").eq(1);
      assert.ok(openaiCard.find(".bar-track").length > 0);
      assert.ok(openaiCard.find(".bar-na").length > 0);
      assert.match(openaiCard.text(), /\+100\.0 pp/);
      assert.match(openaiCard.text(), /1\/1 valid/);
      assert.match(openaiCard.find("details.evidence-details").text(), /r2-o-1/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("escapes all untrusted HTML inputs safely and rejects malformed reports or formats", () => {
    const xssPayload = '</title><script>alert("xss")</script><img src=x onerror=alert(1)>';
    const svgPayload = '"><svg onload=alert(2)>';

    const r1 = toCsv([
      makeRow({
        campaign_id: `camp-${xssPayload}`,
        platform: `plat-${svgPayload}`,
        model: `mod-${xssPayload}`,
        run_id: `id-${svgPayload}`,
        run_at: "2026-06-01T10:00:00Z",
        brand_mentioned: "no",
      }),
    ]);
    const r2 = toCsv([
      makeRow({
        campaign_id: `camp2-${svgPayload}`,
        platform: `other-${xssPayload}`,
        model: `mod2-${svgPayload}`,
        run_id: `id2-${xssPayload}`,
        run_at: "2026-06-02T10:00:00Z",
        brand_mentioned: "yes",
      }),
    ]);

    const report = trendRuns([r1, r2]);
    const htmlOut = formatTrend(report, "html");

    assert.equal(htmlOut.includes("<script>alert"), false);
    assert.equal(htmlOut.includes("<img src=x"), false);
    assert.equal(htmlOut.includes("<svg onload"), false);

    const $ = load(htmlOut);
    assert.equal($("script").length, 0);
    assert.equal($("img").length, 0);
    assert.equal($("svg").length, 0);
    assert.ok($("body").text().includes(xssPayload));
    assert.ok($("body").text().includes(svgPayload));

    // Malformed or structurally corrupted reports throw UsageError
    assert.throws(() => formatTrend(report, "xml"), UsageError);
    assert.throws(() => formatTrend(null, "text"), UsageError);
    assert.throws(() => formatTrend({}, "json"), UsageError);
    assert.throws(
      () => formatTrend({ ...report, schemaVersion: "0.4.0" }, "html"),
      UsageError
    );
    assert.throws(
      () => formatTrend({ ...report, overall: [] }, "text"),
      UsageError
    );
    assert.throws(
      () => formatTrend({ ...report, models: "bad" }, "text"),
      UsageError
    );
  });
});
