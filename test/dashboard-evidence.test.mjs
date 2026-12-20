import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { loadAudits, loadRounds } from "../dashboard/evidence.mjs";
import { measureRuns } from "../dist/measure.js";
import { RUN_COLUMNS, serializeRuns } from "../dist/runs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIELD_NOTES_DIR = path.resolve(__dirname, "../test/fixtures/field-notes");
const BEFORE_CSV_PATH = path.join(FIELD_NOTES_DIR, "before.csv");
const AFTER_CSV_PATH = path.join(FIELD_NOTES_DIR, "after.csv");

const CORE_METRIC_KEYS = [
  "mention",
  "recommendation",
  "wrongRecommendation",
  "officialCitation",
  "accuracy",
  "coverage",
];

function makeRow(overrides = {}) {
  const base = {};
  for (const col of RUN_COLUMNS) {
    base[col] = "";
  }
  const status = overrides.run_status ?? "valid";
  const isValid = status === "valid";
  return {
    ...base,
    campaign_id: "field-notes-test",
    prompt_set_version: "v1",
    prompt_id: "Q1",
    prompt_text: "Does Pineleaf Notes support macOS?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "fixture",
    model: "demo-model",
    product_surface: "api",
    search_mode: "off",
    personalization_condition: "none",
    new_session: "yes",
    run_id: "R1",
    run_at: "2026-11-01T10:00:00Z",
    run_status: status,
    search_or_ai_triggered: isValid ? "yes" : "",
    brand_mentioned: isValid ? "yes" : "",
    explicitly_recommended: isValid ? "no" : "",
    constraints_match: isValid ? "N/A" : "",
    official_site_cited: isValid ? "no" : "",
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

function assertMetricEquals(actual, expected, label) {
  assert.ok(actual && typeof actual === "object", `${label} metric must exist`);
  assert.equal(actual.numerator, expected.numerator, `${label}.numerator`);
  assert.equal(actual.denominator, expected.denominator, `${label}.denominator`);
  assert.equal(actual.rate, expected.rate, `${label}.rate`);
}

function toDomainMap(domains) {
  const map = new Map();
  for (const entry of domains) {
    assert.equal(typeof entry.domain, "string");
    assert.equal(typeof entry.count, "number");
    map.set(entry.domain, entry.count);
  }
  return map;
}

function makeAuditReport(url, checks) {
  const counts = {
    total: checks.length,
    pass: 0,
    warn: 0,
    fail: 0,
    info: 0,
  };
  for (const check of checks) {
    counts[check.status] += 1;
  }
  const parsed = new URL(url);
  return {
    schemaVersion: "0.2.0",
    tool: { name: "geo-evidence", version: "0.11.0" },
    auditedAt: "2026-11-01T08:00:00.000Z",
    scopeNote: "Static HTML snapshot only.",
    target: {
      inputUrl: url,
      finalUrl: url,
      finalOrigin: parsed.origin,
      status: 200,
      contentType: "text/html; charset=utf-8",
      redirectChain: [],
      bytesRead: 2048,
      fetchDurationMs: 42,
    },
    probes: {
      robots: {
        kind: "robots",
        url: `${parsed.origin}/robots.txt`,
        finalUrl: `${parsed.origin}/robots.txt`,
        status: 200,
        contentType: "text/plain",
        classification: "valid",
        bytesRead: 120,
        error: null,
      },
      sitemap: {
        kind: "sitemap",
        url: `${parsed.origin}/sitemap.xml`,
        finalUrl: `${parsed.origin}/sitemap.xml`,
        status: 200,
        contentType: "application/xml",
        classification: "valid",
        bytesRead: 340,
        error: null,
      },
      llms: {
        kind: "llms",
        url: `${parsed.origin}/llms.txt`,
        finalUrl: null,
        status: 404,
        contentType: null,
        classification: "not-found",
        bytesRead: 0,
        error: null,
      },
    },
    counts,
    checks,
  };
}

async function withOfflineFetchGuard(fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("Network access is forbidden during offline dashboard evidence loading");
  };
  try {
    return await fn();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

describe("dashboard/evidence.mjs", () => {
  it("loads fictional field-notes before.csv and after.csv oldest first with exact measureRuns agreement and no leaked data", async () => {
    const [beforeCsv, afterCsv] = await Promise.all([
      readFile(BEFORE_CSV_PATH, "utf8"),
      readFile(AFTER_CSV_PATH, "utf8"),
    ]);
    const expectedBefore = measureRuns(beforeCsv);
    const expectedAfter = measureRuns(afterCsv, beforeCsv);

    // Pass rounds in reverse date order to verify oldest-first sorting before baseline comparison.
    const rounds = await withOfflineFetchGuard(() =>
      loadRounds([
        {
          csv: AFTER_CSV_PATH,
          label: "After",
          date: "2026-11-08",
        },
        {
          csv: BEFORE_CSV_PATH,
          label: "Before",
          date: "2026-11-01",
        },
      ])
    );

    assert.equal(rounds.length, 2);
    const [before, after] = rounds;

    assert.equal(before.date, "2026-11-01");
    assert.equal(before.label, "Before");
    assert.equal(before.campaign, "field-notes-A");
    assert.equal(before.version, "1-en");
    assert.equal(before.models.length, 1);
    assert.ok(before.models[0].includes("demo-model"));
    assert.equal(typeof before.surface, "string");
    assert.ok(before.surface.includes("api"));
    assert.equal(before.total, expectedBefore.current.total);
    assert.equal(before.valid, expectedBefore.current.statuses.valid);
    assert.equal(before.comparable, null);
    assert.equal(before.deltaPp, null);
    assert.ok(Array.isArray(before.warnings));

    for (const key of CORE_METRIC_KEYS) {
      assertMetricEquals(before.metrics[key], expectedBefore.current.metrics[key], `before.${key}`);
    }
    assertMetricEquals(before.metrics.recognition, { numerator: 1, denominator: 1, rate: 1 }, "before.recognition");
    assertMetricEquals(before.metrics.search, { numerator: 5, denominator: 5, rate: 1 }, "before.search");

    assert.equal(before.citations, 1);
    assert.equal(before.distinctUrls, 1);
    assert.deepEqual(toDomainMap(before.domains), new Map([["pineleaf.example", 1]]));

    assert.equal(before.prompts.length, 5);
    const beforeById = new Map(before.prompts.map((p) => [p.id, p]));
    assert.equal(beforeById.get("Q1")?.type, "brand");
    assert.equal(
      beforeById.get("Q1")?.text,
      "Which operating systems does Pineleaf Notes support? Can it export Markdown?"
    );
    assert.equal(beforeById.get("Q1")?.valid, 1);
    assert.equal(beforeById.get("Q1")?.mentioned, 1);
    assert.equal(beforeById.get("Q1")?.recommended, 0);
    assert.equal(beforeById.get("Q1")?.cited, 1);
    assert.equal(beforeById.get("Q2")?.type, "discovery");
    assert.equal(beforeById.get("Q2")?.mentioned, 1);
    assert.equal(beforeById.get("Q2")?.recommended, 1);
    assert.equal(beforeById.get("Q2")?.cited, 0);
    assert.equal(beforeById.get("Q5")?.type, "negative");
    assert.equal(beforeById.get("Q5")?.mentioned, 0);
    assert.equal(beforeById.get("Q5")?.recommended, 0);
    assert.equal(beforeById.get("Q5")?.cited, 0);

    assert.equal(before.breakdown.length, 1);
    assert.ok(before.breakdown[0].model.includes("demo-model"));
    assert.equal(before.breakdown[0].valid, 5);
    for (const key of CORE_METRIC_KEYS) {
      assertMetricEquals(
        before.breakdown[0].metrics[key],
        expectedBefore.current.metrics[key],
        `before.breakdown[0].${key}`
      );
    }

    assert.equal(after.date, "2026-11-08");
    assert.equal(after.label, "After");
    assert.equal(after.campaign, "field-notes-B");
    assert.equal(after.version, "1-en");
    assert.equal(after.total, expectedAfter.current.total);
    assert.equal(after.valid, expectedAfter.current.statuses.valid);
    assert.equal(after.comparable, true);
    assert.ok(after.deltaPp !== null && typeof after.deltaPp === "object");

    for (const key of CORE_METRIC_KEYS) {
      assertMetricEquals(after.metrics[key], expectedAfter.current.metrics[key], `after.${key}`);
      assert.equal(after.deltaPp[key], expectedAfter.deltaPp[key], `after.deltaPp.${key}`);
    }
    assertMetricEquals(after.metrics.recognition, { numerator: 1, denominator: 1, rate: 1 }, "after.recognition");
    assertMetricEquals(after.metrics.search, { numerator: 5, denominator: 5, rate: 1 }, "after.search");

    assert.equal(after.citations, 4);
    assert.equal(after.distinctUrls, 2);
    assert.deepEqual(toDomainMap(after.domains), new Map([["pineleaf.example", 4]]));

    assert.equal(after.prompts.length, 5);
    const afterById = new Map(after.prompts.map((p) => [p.id, p]));
    assert.equal(afterById.get("Q1")?.cited, 1);
    assert.equal(afterById.get("Q2")?.recommended, 1);
    assert.equal(afterById.get("Q2")?.cited, 1);
    assert.equal(afterById.get("Q3")?.recommended, 1);
    assert.equal(afterById.get("Q3")?.cited, 0);
    assert.equal(afterById.get("Q4")?.mentioned, 1);
    assert.equal(afterById.get("Q4")?.recommended, 0);
    assert.equal(afterById.get("Q5")?.mentioned, 1);
    assert.equal(afterById.get("Q5")?.cited, 1);
    assert.equal(typeof afterById.get("Q5")?.recommended, "number");

    // Verify raw URLs, evidence paths, review notes, and local CSV file paths are not embedded.
    const serialized = JSON.stringify(rounds);
    const forbiddenSubstrings = [
      "https://pineleaf.example/product",
      "https://pineleaf.example/help/export",
      "answers.csv#A1",
      "answers.csv#B1",
      "answers.csv#B5",
      "Mention only",
      "Windows contradicts S1",
      BEFORE_CSV_PATH,
      AFTER_CSV_PATH,
    ];
    for (const token of forbiddenSubstrings) {
      assert.equal(
        serialized.includes(token),
        false,
        `Round output must not leak "${token}"`
      );
    }
  });

  it("computes recognition strictly on valid brand prompts, search trigger rate on valid runs, and per-model breakdown", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-evidence-"));
    const mixedCsvPath = path.join(tmpDir, "mixed.csv");
    const noBrandCsvPath = path.join(tmpDir, "no-brand.csv");

    try {
      const mixedCsv = serializeRuns([
        makeRow({
          run_id: "B1",
          prompt_id: "P-B1",
          prompt_text: "Does Pineleaf Notes support macOS?",
          prompt_type: "brand",
          model: "model-alpha",
          run_status: "valid",
          search_or_ai_triggered: "yes",
          brand_mentioned: "yes",
          official_site_cited: "yes",
          expected_fact_slots: "2",
          correct_fact_slots: "2",
          correct_claims: "2",
          incorrect_claims: "0",
          unverifiable_claims: "0",
        }),
        makeRow({
          run_id: "B2",
          prompt_id: "P-B2",
          prompt_text: "Can Pineleaf Notes export Markdown?",
          prompt_type: "brand",
          model: "model-alpha",
          run_status: "valid",
          search_or_ai_triggered: "no",
          brand_mentioned: "no",
          official_site_cited: "no",
          expected_fact_slots: "2",
          correct_fact_slots: "0",
          correct_claims: "0",
          incorrect_claims: "1",
          unverifiable_claims: "0",
        }),
        makeRow({
          run_id: "B3",
          prompt_id: "P-B1",
          prompt_text: "Does Pineleaf Notes support macOS?",
          prompt_type: "brand",
          model: "model-beta",
          run_status: "valid",
          search_or_ai_triggered: "unknown",
          brand_mentioned: "unknown",
          official_site_cited: "no",
          expected_fact_slots: "2",
          correct_fact_slots: "0",
          correct_claims: "0",
          incorrect_claims: "0",
          unverifiable_claims: "1",
        }),
        makeRow({
          run_id: "B4",
          prompt_id: "P-B2",
          prompt_text: "Can Pineleaf Notes export Markdown?",
          prompt_type: "brand",
          model: "model-beta",
          run_status: "error",
          expected_fact_slots: "2",
        }),
        makeRow({
          run_id: "D1",
          prompt_id: "P-D1",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          model: "model-alpha",
          run_status: "valid",
          search_or_ai_triggered: "yes",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "yes",
          official_site_cited: "no",
        }),
        makeRow({
          run_id: "D2",
          prompt_id: "P-D1",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          model: "model-beta",
          run_status: "valid",
          search_or_ai_triggered: "yes",
          brand_mentioned: "yes",
          explicitly_recommended: "no",
          constraints_match: "N/A",
          official_site_cited: "no",
        }),
      ]);

      const noBrandCsv = serializeRuns([
        makeRow({
          run_id: "NB1",
          prompt_id: "P-D1",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          run_status: "valid",
          search_or_ai_triggered: "no",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "yes",
          official_site_cited: "no",
        }),
      ]);

      await Promise.all([
        writeFile(mixedCsvPath, mixedCsv, "utf8"),
        writeFile(noBrandCsvPath, noBrandCsv, "utf8"),
      ]);

      const expectedMixed = measureRuns(mixedCsv);
      const [mixedRound] = await withOfflineFetchGuard(() =>
        loadRounds([
          {
            csv: mixedCsvPath,
            label: "Brand recognition check",
            date: "2026-11-05",
          },
        ])
      );

      assert.equal(mixedRound.total, 6);
      assert.equal(mixedRound.valid, 5);
      for (const key of CORE_METRIC_KEYS) {
        assertMetricEquals(mixedRound.metrics[key], expectedMixed.current.metrics[key], `mixed.${key}`);
      }
      // Discovery mentions (D1, D2) count in mention (3/5) but must not inflate brand-only recognition (1/3).
      assertMetricEquals(mixedRound.metrics.mention, { numerator: 3, denominator: 5, rate: 3 / 5 }, "mixed.mention");
      assertMetricEquals(
        mixedRound.metrics.recognition,
        { numerator: 1, denominator: 3, rate: 1 / 3 },
        "mixed.recognition"
      );
      assertMetricEquals(mixedRound.metrics.search, { numerator: 3, denominator: 5, rate: 3 / 5 }, "mixed.search");

      assert.equal(mixedRound.models.length, 2);
      assert.equal(mixedRound.breakdown.length, 2);
      const alpha = mixedRound.breakdown.find((entry) => entry.model.includes("model-alpha"));
      const beta = mixedRound.breakdown.find((entry) => entry.model.includes("model-beta"));
      assert.ok(alpha, "model-alpha breakdown missing");
      assert.ok(beta, "model-beta breakdown missing");

      assert.equal(alpha.valid, 3);
      assertMetricEquals(alpha.metrics.mention, { numerator: 2, denominator: 3, rate: 2 / 3 }, "alpha.mention");
      assertMetricEquals(alpha.metrics.recognition, { numerator: 1, denominator: 2, rate: 0.5 }, "alpha.recognition");
      assertMetricEquals(alpha.metrics.search, { numerator: 2, denominator: 3, rate: 2 / 3 }, "alpha.search");

      assert.equal(beta.valid, 2);
      assertMetricEquals(beta.metrics.mention, { numerator: 1, denominator: 2, rate: 0.5 }, "beta.mention");
      assertMetricEquals(beta.metrics.recognition, { numerator: 0, denominator: 1, rate: 0 }, "beta.recognition");
      assertMetricEquals(beta.metrics.search, { numerator: 1, denominator: 2, rate: 0.5 }, "beta.search");

      const [noBrandRound] = await withOfflineFetchGuard(() =>
        loadRounds([
          {
            csv: noBrandCsvPath,
            label: "Discovery only",
            date: "2026-11-06",
          },
        ])
      );
      assertMetricEquals(
        noBrandRound.metrics.recognition,
        { numerator: 0, denominator: 0, rate: null },
        "noBrand.recognition"
      );
      assertMetricEquals(noBrandRound.metrics.search, { numerator: 0, denominator: 1, rate: 0 }, "noBrand.search");
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("suppresses deltas and emits warnings when a later round is not comparable to the earlier round", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-evidence-"));
    const round1Path = path.join(tmpDir, "round-1.csv");
    const round2Path = path.join(tmpDir, "round-2.csv");

    try {
      const round1Csv = serializeRuns([
        makeRow({
          campaign_id: "cmp-a",
          prompt_set_version: "v1",
          model: "demo-model",
          run_id: "A1",
          run_at: "2026-11-01T10:00:00Z",
          prompt_id: "Q1",
          prompt_text: "What platforms does Pineleaf Notes support?",
          prompt_type: "brand",
          brand_mentioned: "no",
          official_site_cited: "no",
        }),
        makeRow({
          campaign_id: "cmp-a",
          prompt_set_version: "v1",
          model: "demo-model",
          run_id: "A2",
          run_at: "2026-11-01T10:01:00Z",
          prompt_id: "Q2",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          brand_mentioned: "no",
          explicitly_recommended: "no",
          official_site_cited: "no",
        }),
      ]);

      // Changed prompt_set_version and model breaks comparability with round 1.
      const round2Csv = serializeRuns([
        makeRow({
          campaign_id: "cmp-b",
          prompt_set_version: "v2",
          model: "demo-model-next",
          run_id: "B1",
          run_at: "2026-11-10T10:00:00Z",
          prompt_id: "Q1",
          prompt_text: "What platforms does Pineleaf Notes support?",
          prompt_type: "brand",
          brand_mentioned: "yes",
          official_site_cited: "yes",
        }),
        makeRow({
          campaign_id: "cmp-b",
          prompt_set_version: "v2",
          model: "demo-model-next",
          run_id: "B2",
          run_at: "2026-11-10T10:01:00Z",
          prompt_id: "Q2",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "yes",
          official_site_cited: "yes",
        }),
      ]);

      await Promise.all([
        writeFile(round1Path, round1Csv, "utf8"),
        writeFile(round2Path, round2Csv, "utf8"),
      ]);

      const expectedReport = measureRuns(round2Csv, round1Csv);
      assert.equal(expectedReport.comparable, false);
      assert.equal(expectedReport.deltaPp, null);

      const rounds = await withOfflineFetchGuard(() =>
        loadRounds([
          { csv: round1Path, label: "Round 1", date: "2026-11-01" },
          { csv: round2Path, label: "Round 2", date: "2026-11-10" },
        ])
      );

      assert.equal(rounds.length, 2);
      assert.equal(rounds[0].comparable, null);
      assert.equal(rounds[0].deltaPp, null);

      assert.equal(rounds[1].comparable, false);
      assert.equal(rounds[1].deltaPp, null);
      assert.ok(rounds[1].warnings.length > 0, "Noncomparable round must include warnings");

      for (const key of CORE_METRIC_KEYS) {
        assertMetricEquals(rounds[1].metrics[key], expectedReport.current.metrics[key], `noncomparable.${key}`);
      }
      assertMetricEquals(rounds[1].metrics.recognition, { numerator: 1, denominator: 1, rate: 1 }, "noncomparable.recognition");
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("uses optional resolved sources CSV over raw citation_urls, separates duplicate occurrences from distinct destinations, excludes non-cited rows, and leaks no private data", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-evidence-"));
    const roundCsvPath = path.join(tmpDir, "round.csv");
    const sourcesCsvPath = path.join(tmpDir, "sources.csv");

    try {
      const roundCsv = serializeRuns([
        makeRow({
          campaign_id: "sources-round",
          run_id: "R1",
          prompt_id: "Q1",
          prompt_text: "Does Pineleaf Notes support macOS?",
          prompt_type: "brand",
          brand_mentioned: "yes",
          official_site_cited: "yes",
          answer_evidence_path: "/private/workspace-secret/answers/R1.txt",
          citation_urls: "https://raw-redirect.example/vertex?secret_key=RAW_TOKEN_999",
          review_notes: "CONFIDENTIAL_REVIEW_NOTE_R1",
        }),
        makeRow({
          campaign_id: "sources-round",
          run_id: "R2",
          prompt_id: "Q2",
          prompt_text: "Recommend an offline Mac note app.",
          prompt_type: "discovery",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "yes",
          official_site_cited: "yes",
          answer_evidence_path: "/private/workspace-secret/answers/R2.txt",
          citation_urls: "https://raw-only.example/article?session=RAW_SESSION_888",
          review_notes: "CONFIDENTIAL_REVIEW_NOTE_R2",
        }),
        makeRow({
          campaign_id: "sources-round",
          run_id: "R3",
          prompt_id: "Q3",
          prompt_text: "Recommend a Windows-only note app.",
          prompt_type: "negative",
          brand_mentioned: "no",
          explicitly_recommended: "no",
          official_site_cited: "no",
          answer_evidence_path: "/private/workspace-secret/answers/R3.txt",
          citation_urls: "",
          review_notes: "CONFIDENTIAL_REVIEW_NOTE_R3",
        }),
      ]);

      const sourcesCsv = [
        "run_id,prompt_id,destination,domain,cited",
        "R1,Q1,https://docs.pineleaf.example/guide,docs.pineleaf.example,True",
        "R2,Q2,https://docs.pineleaf.example/guide,docs.pineleaf.example,True",
        "R2,Q2,https://docs.pineleaf.example/pricing?utm_source=QUERY_LEAK_777&token=ABC,docs.pineleaf.example,True",
        "R3,Q3,https://community.example/thread/42?ref=QUERY_LEAK_888,community.example,True",
        "R3,Q3,https://uncited-candidate.example/result?secret=UNCITED_LEAK_666,uncited-candidate.example,False",
        "R1,Q1,https://docs.pineleaf.example/guide,docs.pineleaf.example,False",
      ].join("\n") + "\n";

      await Promise.all([
        writeFile(roundCsvPath, roundCsv, "utf8"),
        writeFile(sourcesCsvPath, sourcesCsv, "utf8"),
      ]);

      const expectedMeasure = measureRuns(roundCsv);
      const [round] = await withOfflineFetchGuard(() =>
        loadRounds([
          {
            csv: roundCsvPath,
            sources: sourcesCsvPath,
            label: "Resolved sources round",
            date: "2026-11-15",
          },
        ])
      );

      // Official citation metric stays aligned with reviewed CSV; citation counts/domains come from cited=True rows in sources.csv.
      assertMetricEquals(
        round.metrics.officialCitation,
        expectedMeasure.current.metrics.officialCitation,
        "sources.officialCitation"
      );
      assert.equal(round.citations, 4);
      assert.equal(round.distinctUrls, 3);

      const domainMap = toDomainMap(round.domains);
      assert.equal(domainMap.size, 2);
      assert.equal(domainMap.get("docs.pineleaf.example"), 3);
      assert.equal(domainMap.get("community.example"), 1);
      assert.equal(domainMap.has("uncited-candidate.example"), false);
      assert.equal(domainMap.has("raw-redirect.example"), false);
      assert.equal(domainMap.has("raw-only.example"), false);

      // Verify URLs, query strings, raw CSV paths, evidence paths, and review notes never leak into the serialized Round.
      const serialized = JSON.stringify(round);
      const forbiddenTokens = [
        "https://docs.pineleaf.example/guide",
        "https://docs.pineleaf.example/pricing",
        "https://community.example/thread/42",
        "https://uncited-candidate.example/result",
        "raw-redirect.example",
        "raw-only.example",
        "uncited-candidate.example",
        "utm_source",
        "QUERY_LEAK_777",
        "QUERY_LEAK_888",
        "UNCITED_LEAK_666",
        "RAW_TOKEN_999",
        "RAW_SESSION_888",
        "workspace-secret",
        "answers/R1.txt",
        "CONFIDENTIAL_REVIEW_NOTE_R1",
        "CONFIDENTIAL_REVIEW_NOTE_R2",
        "CONFIDENTIAL_REVIEW_NOTE_R3",
        roundCsvPath,
        sourcesCsvPath,
        tmpDir,
      ];
      for (const token of forbiddenTokens) {
        assert.equal(
          serialized.includes(token),
          false,
          `Serialized round must not leak "${token}"`
        );
      }
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("loads batch JSON audits oldest first, aggregates warn/fail check counts separately from failed pages, whitelists findings, and handles empty lists", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-dashboard-evidence-"));
    const olderAuditPath = path.join(tmpDir, "audit-older.json");
    const newerAuditPath = path.join(tmpDir, "audit-newer.json");

    try {
      const olderBatch = {
        schemaVersion: "0.3.0",
        total: 3,
        succeeded: 2,
        failed: 1,
        results: [
          {
            line: 1,
            url: "https://pineleaf.example/",
            report: makeAuditReport("https://pineleaf.example/", [
              {
                id: "title-present",
                title: "Title tag present",
                category: "metadata",
                status: "pass",
                summary: "Title found.",
                evidence: { secretMarker: "INTERNAL_EVIDENCE_SECRET_1" },
                suggestion: "",
              },
              {
                id: "main-text",
                title: "Main content readable",
                category: "content",
                status: "pass",
                summary: "Main HTML text is present.",
                evidence: {},
                suggestion: "",
              },
              {
                id: "meta-description",
                title: "Meta description missing",
                category: "metadata",
                status: "warn",
                summary: "No meta description tag.",
                evidence: { secretMarker: "INTERNAL_EVIDENCE_SECRET_2" },
                suggestion: "Add a concise meta description.",
              },
              {
                id: "canonical-link",
                title: "Canonical link missing",
                category: "indexing",
                status: "warn",
                summary: "No canonical link found.",
                evidence: {},
                suggestion: "Declare a canonical link.",
              },
              {
                id: "robots-noindex",
                title: "Page blocks indexing",
                category: "indexing",
                status: "fail",
                summary: "X-Robots-Tag contains noindex.",
                evidence: { header: "INTERNAL_EVIDENCE_SECRET_3" },
                suggestion: "Remove noindex from public product pages.",
              },
              {
                id: "llms-txt",
                title: "llms.txt not found",
                category: "discovery",
                status: "info",
                summary: "Optional llms.txt not found.",
                evidence: {},
                suggestion: "Add llms.txt only if maintained.",
              },
            ]),
            error: null,
          },
          {
            line: 2,
            url: "https://pineleaf.example/docs",
            report: makeAuditReport("https://pineleaf.example/docs", [
              {
                id: "title-present",
                title: "Title tag present",
                category: "metadata",
                status: "pass",
                summary: "Title found.",
                evidence: {},
                suggestion: "",
              },
              {
                id: "meta-description",
                title: "Meta description too short",
                category: "metadata",
                status: "warn",
                summary: "Meta description is shorter than recommended.",
                evidence: {},
                suggestion: "Expand meta description with core facts.",
              },
              {
                id: "json-ld-invalid",
                title: "Invalid JSON-LD block",
                category: "structured-data",
                status: "fail",
                summary: "Malformed JSON-LD script.",
                evidence: {},
                suggestion: "Fix JSON syntax in structured data.",
              },
            ]),
            error: null,
          },
          {
            line: 3,
            url: "https://pineleaf.example/broken",
            report: null,
            error: "HTTP 500 Internal Server Error",
          },
        ],
      };

      const newerBatch = {
        schemaVersion: "0.3.0",
        total: 2,
        succeeded: 2,
        failed: 0,
        results: [
          {
            line: 1,
            url: "https://pineleaf.example/",
            report: makeAuditReport("https://pineleaf.example/", [
              {
                id: "title-present",
                title: "Title tag present",
                category: "metadata",
                status: "pass",
                summary: "Title found.",
                evidence: {},
                suggestion: "",
              },
              {
                id: "llms-txt",
                title: "llms.txt not found",
                category: "discovery",
                status: "info",
                summary: "Optional llms.txt not found.",
                evidence: {},
                suggestion: "Add llms.txt only if maintained.",
              },
            ]),
            error: null,
          },
          {
            line: 2,
            url: "https://pineleaf.example/docs",
            report: makeAuditReport("https://pineleaf.example/docs", [
              {
                id: "title-present",
                title: "Title tag present",
                category: "metadata",
                status: "pass",
                summary: "Title found.",
                evidence: {},
                suggestion: "",
              },
              {
                id: "meta-description",
                title: "Meta description too short",
                category: "metadata",
                status: "warn",
                summary: "Meta description is shorter than recommended.",
                evidence: {},
                suggestion: "Expand meta description with core facts.",
              },
            ]),
            error: null,
          },
        ],
      };

      await Promise.all([
        writeFile(olderAuditPath, JSON.stringify(olderBatch), "utf8"),
        writeFile(newerAuditPath, JSON.stringify(newerBatch), "utf8"),
      ]);

      // Pass audits in reverse chronological order to verify oldest-first ordering.
      const audits = await withOfflineFetchGuard(() =>
        loadAudits([
          { file: newerAuditPath, label: "After fix", date: "2026-11-08" },
          { file: olderAuditPath, label: "Before fix", date: "2026-11-01" },
        ])
      );

      assert.equal(audits.length, 2);
      const [older, newer] = audits;

      assert.equal(older.date, "2026-11-01");
      assert.equal(older.label, "Before fix");
      assert.equal(older.total, 3);
      assert.equal(older.succeeded, 2);
      assert.equal(older.failed, 1);
      // warn (2 + 1) and fail (1 + 1) are aggregated check counts, distinct from failed page count (1).
      assert.equal(older.warn, 3);
      assert.equal(older.fail, 2);
      assert.equal(older.pages.length, 3);

      const homePage = older.pages.find((p) => p.url === "https://pineleaf.example/");
      assert.ok(homePage, "Home page audit entry missing");
      assert.equal(homePage.status, "ok");
      assert.equal(homePage.pass, 2);
      assert.equal(homePage.warn, 2);
      assert.equal(homePage.fail, 1);
      assert.equal(homePage.info, 1);

      const findingById = new Map(homePage.findings.map((f) => [f.id, f]));
      assert.equal(findingById.has("title-present"), false);
      assert.equal(findingById.has("main-text"), false);
      assert.deepEqual(findingById.get("meta-description"), {
        id: "meta-description",
        status: "warn",
        title: "Meta description missing",
        suggestion: "Add a concise meta description.",
      });
      assert.deepEqual(findingById.get("canonical-link"), {
        id: "canonical-link",
        status: "warn",
        title: "Canonical link missing",
        suggestion: "Declare a canonical link.",
      });
      assert.deepEqual(findingById.get("robots-noindex"), {
        id: "robots-noindex",
        status: "fail",
        title: "Page blocks indexing",
        suggestion: "Remove noindex from public product pages.",
      });
      for (const finding of homePage.findings) {
        assert.deepEqual(
          Object.keys(finding).sort(),
          ["id", "status", "suggestion", "title"]
        );
      }

      const brokenPage = older.pages.find((p) => p.url === "https://pineleaf.example/broken");
      assert.ok(brokenPage, "Broken page audit entry missing");
      assert.equal(brokenPage.status, "error");
      assert.equal(brokenPage.pass, 0);
      assert.equal(brokenPage.warn, 0);
      assert.equal(brokenPage.fail, 0);
      assert.equal(brokenPage.info, 0);
      assert.ok(Array.isArray(brokenPage.findings));

      assert.equal(newer.date, "2026-11-08");
      assert.equal(newer.label, "After fix");
      assert.equal(newer.total, 2);
      assert.equal(newer.succeeded, 2);
      assert.equal(newer.failed, 0);
      assert.equal(newer.warn, 1);
      assert.equal(newer.fail, 0);

      // Raw check evidence and local file paths must not leak into Audit output.
      const serialized = JSON.stringify(audits);
      for (const token of [
        "INTERNAL_EVIDENCE_SECRET_1",
        "INTERNAL_EVIDENCE_SECRET_2",
        "INTERNAL_EVIDENCE_SECRET_3",
        olderAuditPath,
        newerAuditPath,
        tmpDir,
      ]) {
        assert.equal(
          serialized.includes(token),
          false,
          `Audit output must not leak "${token}"`
        );
      }

      assert.deepEqual(await loadRounds([]), []);
      assert.deepEqual(await loadAudits([]), []);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
