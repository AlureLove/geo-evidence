import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { parseCliArgs } from "../dist/cli-args.js";
import { formatMeasurement } from "../dist/formatters/measure.js";
import { UsageError } from "../dist/types.js";
import { CLI_PATH, runCli, startFixtureServer } from "./helpers.mjs";

const RUN_COLUMNS = [
  "campaign_id",
  "prompt_set_version",
  "prompt_id",
  "prompt_text",
  "prompt_type",
  "locale",
  "location_setting",
  "platform",
  "model",
  "product_surface",
  "search_mode",
  "personalization_condition",
  "new_session",
  "run_id",
  "run_at",
  "run_status",
  "search_or_ai_triggered",
  "brand_mentioned",
  "explicitly_recommended",
  "constraints_match",
  "official_site_cited",
  "third_party_cited",
  "expected_fact_slots",
  "correct_fact_slots",
  "correct_claims",
  "incorrect_claims",
  "unverifiable_claims",
  "answer_evidence_path",
  "citation_urls",
  "review_notes",
];

function csvEscape(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replaceAll('"', '""')}"`;
  }
  return str;
}

function buildRunsCsv(rows) {
  const lines = [RUN_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(RUN_COLUMNS.map((col) => csvEscape(row[col] ?? "")).join(","));
  }
  return `${lines.join("\n")}\n`;
}

function makeBaseRow(overrides = {}) {
  return {
    campaign_id: "camp-2026-06",
    prompt_set_version: "v1.0",
    prompt_id: "p-brand-1",
    prompt_text: "What is Acme Cloud?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "openai-api",
    model: "gpt-test-1",
    product_surface: "api",
    search_mode: "off",
    personalization_condition: "none",
    new_session: "yes",
    run_id: "run-1",
    run_at: "2026-06-02T10:00:00Z",
    run_status: "valid",
    search_or_ai_triggered: "yes",
    brand_mentioned: "yes",
    explicitly_recommended: "no",
    constraints_match: "N/A",
    official_site_cited: "yes",
    third_party_cited: "no",
    expected_fact_slots: "2",
    correct_fact_slots: "2",
    correct_claims: "3",
    incorrect_claims: "0",
    unverifiable_claims: "1",
    answer_evidence_path: "",
    citation_urls: "",
    review_notes: "",
    ...overrides,
  };
}

function makePlanRow(overrides = {}) {
  return makeBaseRow({
    run_at: "",
    run_status: "not_run",
    search_or_ai_triggered: "",
    brand_mentioned: "",
    explicitly_recommended: "",
    constraints_match: "",
    official_site_cited: "",
    third_party_cited: "",
    expected_fact_slots: "",
    correct_fact_slots: "",
    correct_claims: "",
    incorrect_claims: "",
    unverifiable_claims: "",
    answer_evidence_path: "",
    citation_urls: "",
    review_notes: "",
    ...overrides,
  });
}

function runCliWithEnv(args, envOverrides) {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [CLI_PATH, ...args],
      {
        encoding: "utf8",
        maxBuffer: 10 * 1024 * 1024,
        env: { ...process.env, ...envOverrides },
      },
      (error, stdout, stderr) => {
        if (!error) {
          resolve({ code: 0, stdout, stderr });
          return;
        }
        if (typeof error.code === "number") {
          resolve({ code: error.code, stdout, stderr });
          return;
        }
        reject(error);
      }
    );
  });
}

function makeSummaryFixture(overrides = {}) {
  const defaultMetric = {
    numerator: 1,
    denominator: 2,
    rate: 0.5,
    numeratorIds: ["r-1"],
    denominatorIds: ["r-1", "r-2"],
    unknownIds: [],
  };
  return {
    total: 3,
    uniquePrompts: 2,
    statuses: { valid: 2, error: 1, not_run: 0, incomparable: 0 },
    metrics: {
      mention: { ...defaultMetric },
      recommendation: { ...defaultMetric },
      wrongRecommendation: {
        numerator: 0,
        denominator: 0,
        rate: null,
        numeratorIds: [],
        denominatorIds: [],
        unknownIds: [],
      },
      officialCitation: { ...defaultMetric },
      accuracy: { ...defaultMetric },
      coverage: { ...defaultMetric },
    },
    unverifiableClaims: 1,
    excludedIds: ["r-err"],
    ...overrides,
  };
}

describe("geo-evidence v0.4 CLI flags & help", () => {
  it("documents collect and measure in --help and parses valid invocations", async () => {
    const helpRes = await runCli(["--help"]);
    assert.equal(helpRes.code, 0);
    assert.match(helpRes.stdout, /geo-evidence collect <plan\.csv> --endpoint <url> --output <new-dir>/);
    assert.match(helpRes.stdout, /geo-evidence measure <reviewed\.csv>/);
    assert.match(helpRes.stdout, /--endpoint/);
    assert.match(helpRes.stdout, /--baseline/);

    assert.deepEqual(
      parseCliArgs([
        "collect",
        "plan.csv",
        "--endpoint",
        "https://api.example.com/v1/chat/completions",
        "--output",
        "out-dir",
      ]),
      {
        kind: "collect",
        planPath: "plan.csv",
        endpoint: "https://api.example.com/v1/chat/completions",
        outputDir: "out-dir",
      }
    );

    assert.deepEqual(
      parseCliArgs([
        "collect",
        "plan.csv",
        "--endpoint=http://127.0.0.1:8080/v1",
        "-o",
        "runs-out",
      ]),
      {
        kind: "collect",
        planPath: "plan.csv",
        endpoint: "http://127.0.0.1:8080/v1",
        outputDir: "runs-out",
      }
    );

    assert.deepEqual(parseCliArgs(["measure", "reviewed.csv"]), {
      kind: "measure",
      reviewedPath: "reviewed.csv",
      baselinePath: null,
      format: "text",
      outputPath: null,
    });

    assert.deepEqual(
      parseCliArgs([
        "measure",
        "reviewed.csv",
        "--baseline",
        "old.csv",
        "-f",
        "html",
        "-o",
        "report.html",
      ]),
      {
        kind: "measure",
        reviewedPath: "reviewed.csv",
        baselinePath: "old.csv",
        format: "html",
        outputPath: "report.html",
      }
    );

    assert.deepEqual(
      parseCliArgs([
        "measure",
        "reviewed.csv",
        "--baseline=old.csv",
        "--format=json",
        "--output=report.json",
      ]),
      {
        kind: "measure",
        reviewedPath: "reviewed.csv",
        baselinePath: "old.csv",
        format: "json",
        outputPath: "report.json",
      }
    );
  });

  it("rejects CLI misuse, forbidden flags, API key flags, and wrong-command flags with exit code 2", async () => {
    const invalidCases = [
      // collect misuse
      ["collect"],
      ["collect", "plan.csv"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1"],
      ["collect", "plan.csv", "--output", "out-dir"],
      ["collect", "plan.csv", "extra.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir"],
      ["collect", "plan.csv", "--endpoint", "not-a-url", "--output", "out-dir"],
      ["collect", "plan.csv", "--endpoint", "https://bad host?token=private-value", "-o", "out-dir"],
      ["collect", "plan.csv", "--endpoint", "ftp://example.com/v1", "--output", "out-dir"],
      ["collect", "plan.csv", "--endpoint=", "--output", "out-dir"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output="],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--format", "json"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "-f", "text"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--format=html"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--api-key", "secret"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--baseline", "old.csv"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--concurrency", "2"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--wait-ms", "100"],
      ["collect", "plan.csv", "--endpoint", "https://api.example.com/v1", "--output", "out-dir", "--browser-path", "/bin/true"],
      // measure misuse
      ["measure"],
      ["measure", "a.csv", "b.csv"],
      ["measure", "a.csv", "--format", "xml"],
      ["measure", "a.csv", "--baseline"],
      ["measure", "a.csv", "--baseline="],
      ["measure", "a.csv", "--endpoint", "https://api.example.com/v1"],
      ["measure", "a.csv", "--concurrency", "2"],
      ["measure", "a.csv", "--wait-ms", "500"],
      ["measure", "a.csv", "--browser-path", "/bin/true"],
      // new flags rejected on existing commands
      ["audit", "http://127.0.0.1:8080/", "--endpoint", "https://api.example.com/v1"],
      ["audit", "http://127.0.0.1:8080/", "--baseline", "old.csv"],
      ["batch", "urls.txt", "--endpoint", "https://api.example.com/v1"],
      ["batch", "urls.txt", "--baseline", "old.csv"],
      ["diff", "a.json", "b.json", "--endpoint", "https://api.example.com/v1"],
      ["diff", "a.json", "b.json", "--baseline", "old.csv"],
      ["render", "http://127.0.0.1:8080/", "--endpoint", "https://api.example.com/v1"],
      ["render", "http://127.0.0.1:8080/", "--baseline", "old.csv"],
    ];

    for (const args of invalidCases) {
      const res = await runCli(args);
      assert.doesNotMatch(res.stderr, /private-value/);
      assert.equal(
        res.code,
        2,
        `Expected exit code 2 for ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
      );
      assert.match(res.stderr, /Usage error:/);
    }
  });
});

describe("geo-evidence measure & collect CLI execution", () => {
  it("runs measure offline in text/json/html, exits 0 even when noncomparable, and never fetches evidence URLs", async () => {
    const server = await startFixtureServer((_req, res) => {
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("should never be requested");
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-measure-"));
    const baselinePath = path.join(tmpDir, "baseline.csv");
    const currentPath = path.join(tmpDir, "current.csv");
    const noncompPath = path.join(tmpDir, "noncomp.csv");
    const outHtmlPath = path.join(tmpDir, "report.html");

    try {
      const evidenceUrl = `${server.baseUrl}/must-not-fetch`;
      const missingEvidencePath = path.join(tmpDir, "does-not-exist-evidence.txt");

      const baselineRows = [
        makeBaseRow({
          campaign_id: "camp-before",
          prompt_id: "p-brand-1",
          prompt_type: "brand",
          run_id: "base-1",
          run_at: "2026-05-01T10:00:00Z",
          brand_mentioned: "yes",
          explicitly_recommended: "no",
          constraints_match: "N/A",
          official_site_cited: "no",
          expected_fact_slots: "2",
          correct_fact_slots: "1",
          correct_claims: "1",
          incorrect_claims: "1",
          unverifiable_claims: "1",
          answer_evidence_path: missingEvidencePath,
          citation_urls: evidenceUrl,
        }),
        makeBaseRow({
          campaign_id: "camp-before",
          prompt_id: "p-disc-1",
          prompt_text: "Best CI tool for small teams?",
          prompt_type: "discovery",
          run_id: "base-2",
          run_at: "2026-05-01T10:05:00Z",
          brand_mentioned: "no",
          explicitly_recommended: "no",
          constraints_match: "N/A",
          official_site_cited: "no",
          expected_fact_slots: "N/A",
          correct_fact_slots: "N/A",
          correct_claims: "1",
          incorrect_claims: "0",
          unverifiable_claims: "0",
        }),
        makeBaseRow({
          campaign_id: "camp-before",
          prompt_id: "p-neg-1",
          prompt_text: "On-prem CI tool with air-gapped install?",
          prompt_type: "negative",
          run_id: "base-3",
          run_at: "2026-05-01T10:10:00Z",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "no",
          official_site_cited: "no",
          expected_fact_slots: "N/A",
          correct_fact_slots: "N/A",
          correct_claims: "0",
          incorrect_claims: "1",
          unverifiable_claims: "0",
        }),
      ];

      const currentRows = [
        makeBaseRow({
          campaign_id: "camp-after",
          prompt_id: "p-brand-1",
          prompt_type: "brand",
          run_id: "curr-1",
          run_at: "2026-06-01T10:00:00Z",
          brand_mentioned: "yes",
          explicitly_recommended: "no",
          constraints_match: "N/A",
          official_site_cited: "yes",
          expected_fact_slots: "2",
          correct_fact_slots: "2",
          correct_claims: "2",
          incorrect_claims: "0",
          unverifiable_claims: "0",
          answer_evidence_path: missingEvidencePath,
          citation_urls: evidenceUrl,
        }),
        makeBaseRow({
          campaign_id: "camp-after",
          prompt_id: "p-disc-1",
          prompt_text: "Best CI tool for small teams?",
          prompt_type: "discovery",
          run_id: "curr-2",
          run_at: "2026-06-01T10:05:00Z",
          brand_mentioned: "yes",
          explicitly_recommended: "yes",
          constraints_match: "yes",
          official_site_cited: "yes",
          expected_fact_slots: "N/A",
          correct_fact_slots: "N/A",
          correct_claims: "2",
          incorrect_claims: "0",
          unverifiable_claims: "1",
        }),
        makeBaseRow({
          campaign_id: "camp-after",
          prompt_id: "p-neg-1",
          prompt_text: "On-prem CI tool with air-gapped install?",
          prompt_type: "negative",
          run_id: "curr-3",
          run_at: "2026-06-01T10:10:00Z",
          brand_mentioned: "no",
          explicitly_recommended: "no",
          constraints_match: "N/A",
          official_site_cited: "no",
          expected_fact_slots: "N/A",
          correct_fact_slots: "N/A",
          correct_claims: "1",
          incorrect_claims: "0",
          unverifiable_claims: "0",
        }),
      ];

      const noncompRows = currentRows.map((row) => ({
        ...row,
        prompt_set_version: "v2.0",
        model: "gpt-different-model",
      }));

      await writeFile(baselinePath, buildRunsCsv(baselineRows), "utf8");
      await writeFile(currentPath, buildRunsCsv(currentRows), "utf8");
      await writeFile(noncompPath, buildRunsCsv(noncompRows), "utf8");

      // Single-snapshot JSON
      const singleJsonRes = await runCli(["measure", currentPath, "-f", "json"]);
      assert.equal(singleJsonRes.code, 0, singleJsonRes.stderr);
      const singleParsed = JSON.parse(singleJsonRes.stdout);
      assert.equal(singleParsed.schemaVersion, "0.4.0");
      assert.equal(singleParsed.baseline, null);
      assert.equal(singleParsed.comparable, null);
      assert.equal(singleParsed.deltaPp, null);

      // Comparable before/after comparison (text and HTML file output)
      const compTextRes = await runCli([
        "measure",
        currentPath,
        "--baseline",
        baselinePath,
      ]);
      assert.equal(compTextRes.code, 0, compTextRes.stderr);
      assert.match(compTextRes.stdout, /base-1/);
      assert.match(compTextRes.stdout, /curr-1/);
      assert.match(compTextRes.stdout, /do not establish causality/i);

      const compHtmlRes = await runCli([
        "measure",
        currentPath,
        "--baseline",
        baselinePath,
        "-f",
        "html",
        "-o",
        outHtmlPath,
      ]);
      assert.equal(compHtmlRes.code, 0, compHtmlRes.stderr);
      assert.equal(compHtmlRes.stdout, "");
      const htmlContent = await readFile(outHtmlPath, "utf8");
      assert.match(htmlContent, /^<!DOCTYPE html>/);
      assert.match(
        htmlContent,
        /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">/
      );
      assert.match(htmlContent, /base-1/);
      assert.match(htmlContent, /curr-1/);

      // Non-comparable comparison must still exit with code 0 and suppress percentage-point deltas
      const noncompJsonRes = await runCli([
        "measure",
        noncompPath,
        "--baseline",
        baselinePath,
        "-f",
        "json",
      ]);
      assert.equal(noncompJsonRes.code, 0, noncompJsonRes.stderr);
      const noncompParsed = JSON.parse(noncompJsonRes.stdout);
      assert.equal(noncompParsed.comparable, false);
      assert.ok(noncompParsed.warnings.length > 0);

      const noncompHtmlRes = await runCli([
        "measure",
        noncompPath,
        "--baseline",
        baselinePath,
        "-f",
        "html",
      ]);
      assert.equal(noncompHtmlRes.code, 0, noncompHtmlRes.stderr);
      assert.match(noncompHtmlRes.stdout, /NOT COMPARABLE/);

      // measure must run purely locally offline and never request any URL in citation_urls
      assert.equal(server.requests.length, 0);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("protects both measure inputs and collect plan against alias overwrite (exit 2) and maps bad files/validation/IO to exit 1", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-mguard-"));
    const subDir = path.join(tmpDir, "sub");
    const reviewedPath = path.join(tmpDir, "reviewed.csv");
    const baselinePath = path.join(tmpDir, "baseline.csv");
    const planPath = path.join(tmpDir, "plan.csv");
    const badCsvPath = path.join(tmpDir, "bad.csv");
    const unreviewedValidCsvPath = path.join(tmpDir, "unreviewed-valid.csv");

    const reviewedSymlink = path.join(tmpDir, "reviewed-link.csv");
    const baselineSymlink = path.join(tmpDir, "baseline-link.csv");
    const reviewedHardlink = path.join(tmpDir, "reviewed-hard.csv");
    const baselineHardlink = path.join(tmpDir, "baseline-hard.csv");
    const planSymlink = path.join(tmpDir, "plan-link.csv");

    try {
      await mkdir(subDir);

      const reviewedContent = buildRunsCsv([makeBaseRow({ run_id: "r-cur-1" })]);
      const baselineContent = buildRunsCsv([
        makeBaseRow({
          campaign_id: "camp-old",
          run_id: "r-old-1",
          run_at: "2026-05-01T10:00:00Z",
        }),
      ]);
      const planContent = buildRunsCsv([makePlanRow({ run_id: "plan-1" })]);

      await writeFile(reviewedPath, reviewedContent, "utf8");
      await writeFile(baselinePath, baselineContent, "utf8");
      await writeFile(planPath, planContent, "utf8");
      await writeFile(badCsvPath, "not_a_valid_header,foo\n1,2\n", "utf8");
      await writeFile(
        unreviewedValidCsvPath,
        buildRunsCsv([
          makeBaseRow({
            run_id: "r-missing-review",
            run_status: "valid",
            brand_mentioned: "",
          }),
        ]),
        "utf8"
      );

      await symlink(reviewedPath, reviewedSymlink);
      await symlink(baselinePath, baselineSymlink);
      await link(reviewedPath, reviewedHardlink);
      await link(baselinePath, baselineHardlink);
      await symlink(planPath, planSymlink);

      // measure must refuse to overwrite reviewed or baseline (direct path, relative path, .., symlink, hardlink)
      const overwriteTargets = [
        reviewedPath,
        baselinePath,
        path.relative(process.cwd(), reviewedPath),
        path.relative(process.cwd(), baselinePath),
        `${subDir}${path.sep}..${path.sep}reviewed.csv`,
        `${subDir}${path.sep}..${path.sep}baseline.csv`,
        reviewedSymlink,
        baselineSymlink,
        reviewedHardlink,
        baselineHardlink,
      ];

      for (const target of overwriteTargets) {
        const res = await runCli([
          "measure",
          reviewedPath,
          "--baseline",
          baselinePath,
          "-o",
          target,
        ]);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 when measure -o targets ${target}, got ${res.code} (stderr: ${res.stderr})`
        );
        assert.match(res.stderr, /Usage error:/);
        assert.equal(await readFile(reviewedPath, "utf8"), reviewedContent);
        assert.equal(await readFile(baselinePath, "utf8"), baselineContent);
      }

      // collect must forbid --output from pointing to plan.csv or any alias of it
      for (const target of [planPath, planSymlink]) {
        const res = await runCli([
          "collect",
          planPath,
          "--endpoint",
          "http://127.0.0.1:8080/v1",
          "--output",
          target,
        ]);
        assert.equal(res.code, 2, `Expected exit 2 for collect -o ${target}`);
        assert.match(res.stderr, /Usage error:/);
        assert.equal(await readFile(planPath, "utf8"), planContent);
      }

      // Missing file, invalid CSV, unreviewed valid rows, and unwritable output paths all return exit code 1
      const exit1Cases = [
        ["measure", path.join(tmpDir, "missing.csv")],
        ["measure", reviewedPath, "--baseline", path.join(tmpDir, "missing-base.csv")],
        ["measure", badCsvPath],
        ["measure", unreviewedValidCsvPath],
        ["measure", reviewedPath, "-o", path.join(tmpDir, "no-such-dir", "out.txt")],
        ["collect", path.join(tmpDir, "missing-plan.csv"), "--endpoint", "http://127.0.0.1:8080/v1", "--output", path.join(tmpDir, "new-dir-1")],
        ["collect", badCsvPath, "--endpoint", "http://127.0.0.1:8080/v1", "--output", path.join(tmpDir, "new-dir-2")],
      ];

      for (const args of exit1Cases) {
        const res = await runCli(args);
        assert.equal(
          res.code,
          1,
          `Expected exit code 1 for ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
        );
      }
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("collect exits 1 on failed endpoint calls without leaking GEO_API_KEY", async () => {
    const server = await startFixtureServer((_req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end('{"error":"upstream failure"}');
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-collect-"));
    const planPath = path.join(tmpDir, "plan.csv");
    const outDir = path.join(tmpDir, "collected");
    const secretKey = "geo-test-secret-key-must-never-appear";

    try {
      await writeFile(planPath, buildRunsCsv([makePlanRow({ run_id: "plan-fail-1" })]), "utf8");
      const res = await runCliWithEnv(
        [
          "collect",
          planPath,
          "--endpoint",
          `${server.baseUrl}/v1/chat/completions`,
          "-o",
          outDir,
        ],
        { GEO_API_KEY: secretKey }
      );

      assert.equal(res.code, 1);
      assert.equal(res.stdout.includes(secretKey), false);
      assert.equal(res.stderr.includes(secretKey), false);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("escapes malicious labels end-to-end when rendering measure HTML via CLI", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-mxss-"));
    const reviewedPath = path.join(tmpDir, "malicious.csv");
    const maliciousPlatform = 'api"><script>alert("xss-plat")</script>';
    const maliciousLocale = 'en-US<img src=x onerror=alert(1)>';

    try {
      await writeFile(
        reviewedPath,
        buildRunsCsv([
          makeBaseRow({
            run_id: "run-xss-1",
            platform: maliciousPlatform,
            locale: maliciousLocale,
          }),
        ]),
        "utf8"
      );

      const res = await runCli(["measure", reviewedPath, "-f", "html"]);
      assert.equal(res.code, 0, res.stderr);
      const html = res.stdout;
      assert.match(html, /Content-Security-Policy/);
      assert.equal(html.includes("<script>"), false);
      assert.equal(html.includes("</script>"), false);
      assert.equal(html.includes("<img src=x onerror="), false);

      const $ = load(html);
      assert.equal($("script, [onerror], [onload]").length, 0);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("formatMeasurement unit tests", () => {
  it("renders clean JSON, concise text, and escaped CSP HTML with traceable before/after IDs and prototype-safe labels", () => {
    const xssGroupLabel =
      '</title><script>alert("xss-group")</script><img src=x onerror=alert(1)>';
    const xssWarning = '"><svg onload=alert(2)> warning text';
    const xssBeforeId = 'base-id-<script>alert("b")</script>';
    const xssAfterId = 'curr-id-" onmouseover="alert(3)';

    const baselineSummary = makeSummaryFixture({
      total: 4,
      uniquePrompts: 2,
      statuses: { valid: 2, error: 1, not_run: 1, incomparable: 0 },
      unverifiableClaims: 2,
      excludedIds: ["base-err-1", "base-nr-1"],
      metrics: {
        mention: {
          numerator: 1,
          denominator: 2,
          rate: 0.5,
          numeratorIds: [xssBeforeId],
          denominatorIds: [xssBeforeId, "base-2"],
          unknownIds: ["base-unk-1"],
        },
        recommendation: {
          numerator: 0,
          denominator: 1,
          rate: 0,
          numeratorIds: [],
          denominatorIds: ["base-2"],
          unknownIds: [],
        },
        wrongRecommendation: {
          numerator: 0,
          denominator: 0,
          rate: null,
          numeratorIds: [],
          denominatorIds: [],
          unknownIds: [],
        },
        officialCitation: {
          numerator: 1,
          denominator: 2,
          rate: 0.5,
          numeratorIds: [xssBeforeId],
          denominatorIds: [xssBeforeId, "base-2"],
          unknownIds: [],
        },
        accuracy: {
          numerator: 2,
          denominator: 4,
          rate: 0.5,
          numeratorIds: [xssBeforeId],
          denominatorIds: [xssBeforeId, "base-2"],
          unknownIds: [],
        },
        coverage: {
          numerator: 1,
          denominator: 2,
          rate: 0.5,
          numeratorIds: [xssBeforeId],
          denominatorIds: [xssBeforeId],
          unknownIds: [],
        },
      },
    });

    const currentSummary = makeSummaryFixture({
      total: 4,
      uniquePrompts: 2,
      statuses: { valid: 3, error: 0, not_run: 0, incomparable: 1 },
      unverifiableClaims: 1,
      excludedIds: ["curr-inc-1"],
      metrics: {
        mention: {
          numerator: 3,
          denominator: 3,
          rate: 1,
          numeratorIds: [xssAfterId, "curr-2", "curr-3"],
          denominatorIds: [xssAfterId, "curr-2", "curr-3"],
          unknownIds: [],
        },
        recommendation: {
          numerator: 1,
          denominator: 1,
          rate: 1,
          numeratorIds: ["curr-2"],
          denominatorIds: ["curr-2"],
          unknownIds: [],
        },
        wrongRecommendation: {
          numerator: 0,
          denominator: 0,
          rate: null,
          numeratorIds: [],
          denominatorIds: [],
          unknownIds: [],
        },
        officialCitation: {
          numerator: 2,
          denominator: 3,
          rate: 2 / 3,
          numeratorIds: [xssAfterId, "curr-2"],
          denominatorIds: [xssAfterId, "curr-2", "curr-3"],
          unknownIds: ["curr-unk-cite"],
        },
        accuracy: {
          numerator: 4,
          denominator: 4,
          rate: 1,
          numeratorIds: [xssAfterId, "curr-2"],
          denominatorIds: [xssAfterId, "curr-2"],
          unknownIds: [],
        },
        coverage: {
          numerator: 2,
          denominator: 2,
          rate: 1,
          numeratorIds: [xssAfterId],
          denominatorIds: [xssAfterId],
          unknownIds: [],
        },
      },
    });

    const report = {
      schemaVersion: "0.4.0",
      current: currentSummary,
      groups: [
        { label: xssGroupLabel, summary: currentSummary },
        { label: "__proto__", summary: currentSummary },
        { label: "toString", summary: currentSummary },
      ],
      baseline: baselineSummary,
      baselineGroups: [
        { label: xssGroupLabel, summary: baselineSummary },
        { label: "baseline-only-group", summary: baselineSummary },
      ],
      comparable: true,
      warnings: [xssWarning],
      deltaPp: {
        mention: 50,
        recommendation: 100,
        wrongRecommendation: null,
        officialCitation: 16.6666,
        accuracy: 50,
        coverage: 50,
      },
    };

    // JSON
    const jsonOut = formatMeasurement(report, "json");
    assert.deepEqual(JSON.parse(jsonOut), report);

    // Text
    const textOut = formatMeasurement(report, "text");
    assert.match(textOut, /schema 0\.4\.0/);
    assert.match(textOut, /Warnings \(1\):/);
    assert.match(textOut, /do not establish causality/i);
    assert.match(textOut, /\+50\.0 pp/);
    assert.match(textOut, /0\/0 \(N\/A\)/);
    assert.match(textOut, /base-err-1/);
    assert.match(textOut, /curr-inc-1/);
    assert.match(textOut, /base-unk-1/);
    assert.match(textOut, /curr-unk-cite/);
    assert.ok(textOut.includes(xssBeforeId));
    assert.ok(textOut.includes(xssAfterId));
    assert.match(textOut, /baseline-only-group \[baseline only\]/);

    // HTML
    const htmlOut = formatMeasurement(report, "html");
    assert.match(htmlOut, /^<!DOCTYPE html>/);
    assert.match(
      htmlOut,
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">/
    );
    assert.equal(htmlOut.includes("<script>"), false);
    assert.equal(htmlOut.includes("</script>"), false);
    assert.equal(htmlOut.includes("<img src=x onerror="), false);
    assert.equal(htmlOut.includes("<svg onload="), false);
    assert.equal(htmlOut.includes("</title><script>"), false);
    assert.equal(htmlOut.includes('" onmouseover="alert(3)'), false);

    const $ = load(htmlOut);
    assert.equal($("script, [onerror], [onload], [onmouseover]").length, 0);
    assert.equal($(".warnings-panel li").length, 1);
    assert.equal($(".warnings-panel li").first().text(), xssWarning);
    assert.equal($(".group-card").length, 4);
    assert.equal($(".group-card h3").first().text(), xssGroupLabel);

    const codeTexts = $("code")
      .toArray()
      .map((el) => $(el).text());
    assert.ok(codeTexts.includes(xssBeforeId));
    assert.ok(codeTexts.includes(xssAfterId));
    assert.ok(codeTexts.includes("base-err-1"));
    assert.ok(codeTexts.includes("curr-inc-1"));
    assert.ok(codeTexts.includes("base-unk-1"));
    assert.ok(codeTexts.includes("curr-unk-cite"));

    // Non-comparable reports must suppress pp deltas and display N/A
    const nonComparableReport = {
      ...report,
      comparable: false,
      deltaPp: null,
    };
    const ncText = formatMeasurement(nonComparableReport, "text");
    assert.match(ncText, /Comparable: no \(pp deltas suppressed\)/);
    assert.doesNotMatch(ncText, /\+50\.0 pp/);

    const ncHtml = formatMeasurement(nonComparableReport, "html");
    assert.match(ncHtml, /NOT COMPARABLE/);
    assert.doesNotMatch(ncHtml, /\+50\.0 pp/);

    // Invalid format must throw UsageError
    assert.throws(() => formatMeasurement(report, "xml"), UsageError);
  });
});
