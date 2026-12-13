import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { estimateMatrixBudget } from "../dist/budget.js";
import { estimateMatrixBudget as estimateMatrixBudgetFromIndex } from "../dist/index.js";
import { UsageError } from "../dist/types.js";
import { runCli, startFixtureServer } from "./helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SELF_TEST_PLAN_PATH = path.resolve(__dirname, "../examples/self-test/plan.csv");
const SAMPLE_PROMPT_SNIPPET = "What open-source license does GEO Evidence use";

function makeTargets(overrides = {}) {
  const openaiBase = {
    platform: "openai",
    model: "gpt-5.4-mini",
    endpoint: "https://openai.example/v1/responses",
    keyEnv: "GEO_BUDGET_TEST_OPENAI_API_KEY",
    provider: "openai",
    search: true,
    inputUsdPerMillion: 0.75,
    outputUsdPerMillion: 4.5,
    ...(overrides.openai ?? {}),
  };
  const geminiBase = {
    platform: "gemini",
    model: "gemini-3.1-flash-lite",
    endpoint: "https://gemini.example/v1beta/models/gemini-3.1-flash-lite:generateContent",
    keyEnv: "GEO_BUDGET_TEST_GEMINI_API_KEY",
    provider: "gemini",
    search: true,
    inputUsdPerMillion: 0.25,
    outputUsdPerMillion: 1.5,
    ...(overrides.gemini ?? {}),
  };
  return [openaiBase, geminiBase];
}

function makeBudget(overrides = {}) {
  return {
    maxRequests: 60,
    maxEstimatedUsd: 2,
    targets: [
      {
        platform: "openai",
        model: "gpt-5.4-mini",
        inputTokensPerRequest: 8000,
        outputTokensPerRequest: 1000,
        searchUnitsPerRequest: 1,
        searchUsdPerThousand: 10,
      },
      {
        platform: "gemini",
        model: "gemini-3.1-flash-lite",
        inputTokensPerRequest: 8000,
        outputTokensPerRequest: 1000,
        searchUnitsPerRequest: 1,
        searchUsdPerThousand: 14,
      },
    ],
    ...overrides,
  };
}

describe("estimateMatrixBudget API", () => {
  it("computes exact 60-request $1.14 estimate on self-test plan, allows exact equality, handles shuffled order, and avoids rounding down", async () => {
    const planCsv = await readFile(SELF_TEST_PLAN_PATH, "utf8");
    const rowCount = planCsv.trim().split(/\r?\n/).length - 1;
    assert.equal(rowCount, 30);
    assert.equal(estimateMatrixBudgetFromIndex, estimateMatrixBudget);

    const targetsJson = JSON.stringify(makeTargets());
    const report = estimateMatrixBudget(planCsv, targetsJson, JSON.stringify(makeBudget()));

    assert.deepEqual(report, {
      totalRequests: 60,
      estimatedUsd: 1.14,
      maxRequests: 60,
      maxEstimatedUsd: 2,
      withinBudget: true,
      targets: [
        {
          platform: "openai",
          model: "gpt-5.4-mini",
          requests: 30,
          inputUsd: 0.18,
          outputUsd: 0.135,
          searchUsd: 0.3,
          estimatedUsd: 0.615,
        },
        {
          platform: "gemini",
          model: "gemini-3.1-flash-lite",
          requests: 30,
          inputUsd: 0.06,
          outputUsd: 0.045,
          searchUsd: 0.42,
          estimatedUsd: 0.525,
        },
      ],
    });

    // Exact equality on both maxRequests (60) and maxEstimatedUsd ($1.14) must pass.
    const exactEquality = estimateMatrixBudget(
      planCsv,
      targetsJson,
      JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.14 }))
    );
    assert.equal(exactEquality.totalRequests, 60);
    assert.equal(exactEquality.estimatedUsd, 1.14);
    assert.equal(exactEquality.withinBudget, true);

    // Shuffled budget target order (and surrounding whitespace) must match by platform+model and preserve targets.json order.
    const baseBudget = makeBudget({ maxEstimatedUsd: 1.14 });
    const shuffled = estimateMatrixBudget(
      planCsv,
      targetsJson,
      JSON.stringify({
        ...baseBudget,
        targets: [
          { ...baseBudget.targets[1], platform: " gemini ", model: " gemini-3.1-flash-lite " },
          { ...baseBudget.targets[0], platform: " openai ", model: " gpt-5.4-mini " },
        ],
      })
    );
    assert.deepEqual(shuffled, exactEquality);

    // Over-limit checks must never round down before deciding limits.
    const slightlyUnderUsd = estimateMatrixBudget(
      planCsv,
      targetsJson,
      JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.139999 }))
    );
    assert.equal(slightlyUnderUsd.estimatedUsd, 1.14);
    assert.equal(slightlyUnderUsd.withinBudget, false);

    const tinyOverUsdBudget = makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.14 });
    tinyOverUsdBudget.targets[0].inputTokensPerRequest = 8001;
    const tinyOverUsd = estimateMatrixBudget(
      planCsv,
      targetsJson,
      JSON.stringify(tinyOverUsdBudget)
    );
    assert.ok(tinyOverUsd.estimatedUsd > 1.14);
    assert.equal(tinyOverUsd.withinBudget, false);

    const overRequests = estimateMatrixBudget(
      planCsv,
      targetsJson,
      JSON.stringify(makeBudget({ maxRequests: 59, maxEstimatedUsd: 2 }))
    );
    assert.equal(overRequests.totalRequests, 60);
    assert.equal(overRequests.withinBudget, false);

    // Returned report must not contain endpoints, keyEnv names, or prompts.
    const serialized = JSON.stringify(report);
    for (const forbidden of [
      "openai.example",
      "gemini.example",
      "GEO_BUDGET_TEST_OPENAI_API_KEY",
      "GEO_BUDGET_TEST_GEMINI_API_KEY",
      SAMPLE_PROMPT_SNIPPET,
    ]) {
      assert.equal(serialized.includes(forbidden), false);
    }
  });

  it("handles search disabled (0/0) and search enabled with zero rate allowance, while rejecting mismatches", async () => {
    const planCsv = await readFile(SELF_TEST_PLAN_PATH, "utf8");

    // Search disabled: explicit false and omitted search (defaults to false for explicit provider targets).
    const searchOffTargets = [
      {
        platform: "openai",
        model: "gpt-5.4-mini",
        endpoint: "https://openai.example/v1/responses",
        provider: "openai",
        search: false,
        inputUsdPerMillion: 0.75,
        outputUsdPerMillion: 4.5,
      },
      {
        platform: "gemini",
        model: "gemini-3.1-flash-lite",
        endpoint: "https://gemini.example/v1beta/models/gemini-3.1-flash-lite:generateContent",
        provider: "gemini",
        inputUsdPerMillion: 0.25,
        outputUsdPerMillion: 1.5,
      },
    ];
    const searchOffBudget = makeBudget({
      maxEstimatedUsd: 0.42,
      targets: [
        {
          platform: "openai",
          model: "gpt-5.4-mini",
          inputTokensPerRequest: 8000,
          outputTokensPerRequest: 1000,
          searchUnitsPerRequest: 0,
          searchUsdPerThousand: 0,
        },
        {
          platform: "gemini",
          model: "gemini-3.1-flash-lite",
          inputTokensPerRequest: 8000,
          outputTokensPerRequest: 1000,
          searchUnitsPerRequest: 0,
          searchUsdPerThousand: 0,
        },
      ],
    });

    const offReport = estimateMatrixBudget(
      planCsv,
      JSON.stringify(searchOffTargets),
      JSON.stringify(searchOffBudget)
    );
    assert.equal(offReport.totalRequests, 60);
    assert.equal(offReport.estimatedUsd, 0.42);
    assert.equal(offReport.withinBudget, true);
    assert.equal(offReport.targets[0].searchUsd, 0);
    assert.equal(offReport.targets[0].estimatedUsd, 0.315);
    assert.equal(offReport.targets[1].searchUsd, 0);
    assert.equal(offReport.targets[1].estimatedUsd, 0.105);

    // Search enabled with zero rate is allowed to model free search allowance.
    const allowanceBudget = makeBudget({
      maxEstimatedUsd: 0.42,
      targets: [
        {
          platform: "openai",
          model: "gpt-5.4-mini",
          inputTokensPerRequest: 8000,
          outputTokensPerRequest: 1000,
          searchUnitsPerRequest: 1,
          searchUsdPerThousand: 0,
        },
        {
          platform: "gemini",
          model: "gemini-3.1-flash-lite",
          inputTokensPerRequest: 8000,
          outputTokensPerRequest: 1000,
          searchUnitsPerRequest: 2,
          searchUsdPerThousand: 0,
        },
      ],
    });
    const allowanceReport = estimateMatrixBudget(
      planCsv,
      JSON.stringify(makeTargets()),
      JSON.stringify(allowanceBudget)
    );
    assert.equal(allowanceReport.estimatedUsd, 0.42);
    assert.equal(allowanceReport.withinBudget, true);
    assert.equal(allowanceReport.targets[0].searchUsd, 0);
    assert.equal(allowanceReport.targets[1].searchUsd, 0);

    // Search disabled rejects nonzero units or nonzero search rate.
    const offNonZeroUnits = structuredClone(searchOffBudget);
    offNonZeroUnits.targets[0].searchUnitsPerRequest = 1;
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(searchOffTargets),
          JSON.stringify(offNonZeroUnits)
        ),
      UsageError
    );

    const offNonZeroRate = structuredClone(searchOffBudget);
    offNonZeroRate.targets[1].searchUsdPerThousand = 14;
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(searchOffTargets),
          JSON.stringify(offNonZeroRate)
        ),
      UsageError
    );

    // Search enabled rejects zero search units (with zero or nonzero rate).
    const onZeroUnitsZeroRate = makeBudget();
    onZeroUnitsZeroRate.targets[0].searchUnitsPerRequest = 0;
    onZeroUnitsZeroRate.targets[0].searchUsdPerThousand = 0;
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(makeTargets()),
          JSON.stringify(onZeroUnitsZeroRate)
        ),
      UsageError
    );

    const onZeroUnitsWithRate = makeBudget();
    onZeroUnitsWithRate.targets[1].searchUnitsPerRequest = 0;
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(makeTargets()),
          JSON.stringify(onZeroUnitsWithRate)
        ),
      UsageError
    );
  });

  it("rejects unknown, duplicate, or missing targets, missing target pricing, invalid rates/fields, and never leaks secrets", async () => {
    const planCsv = await readFile(SELF_TEST_PLAN_PATH, "utf8");
    const targetsJson = JSON.stringify(makeTargets());
    const validBudget = makeBudget();

    const invalidBudgetCases = [
      // Malformed JSON and non-object roots
      { raw: '{"maxRequests":"sk-malformed-budget-secret"', forbidden: ["sk-malformed-budget-secret"] },
      { raw: "[]", forbidden: [] },
      { raw: "null", forbidden: [] },
      // Unknown top-level and target fields
      {
        raw: JSON.stringify({ ...validBudget, secretExtra: "sk-top-secret-leak" }),
        forbidden: ["secretExtra", "sk-top-secret-leak"],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], inputUsdPerMillion: 0.75 },
            validBudget.targets[1],
          ],
        }),
        forbidden: ["inputUsdPerMillion"],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], apiKey: "sk-row-secret-leak" },
            validBudget.targets[1],
          ],
        }),
        forbidden: ["apiKey", "sk-row-secret-leak"],
      },
      // Missing, duplicate, and unknown targets
      {
        raw: JSON.stringify({ ...validBudget, targets: [validBudget.targets[0]] }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [validBudget.targets[0], validBudget.targets[0]],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            validBudget.targets[0],
            { ...validBudget.targets[0], platform: " openai ", model: " gpt-5.4-mini " },
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            ...validBudget.targets,
            {
              platform: "other",
              model: "extra-model",
              inputTokensPerRequest: 1000,
              outputTokensPerRequest: 500,
              searchUnitsPerRequest: 0,
              searchUsdPerThousand: 0,
            },
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            validBudget.targets[0],
            {
              platform: "unknown-plat",
              model: "unknown-model",
              inputTokensPerRequest: 8000,
              outputTokensPerRequest: 1000,
              searchUnitsPerRequest: 1,
              searchUsdPerThousand: 14,
            },
          ],
        }),
        forbidden: [],
      },
      { raw: JSON.stringify({ ...validBudget, targets: [] }), forbidden: [] },
      // Invalid maxRequests
      { raw: JSON.stringify({ ...validBudget, maxRequests: 0 }), forbidden: [] },
      { raw: JSON.stringify({ ...validBudget, maxRequests: -5 }), forbidden: [] },
      { raw: JSON.stringify({ ...validBudget, maxRequests: 60.5 }), forbidden: [] },
      {
        raw: JSON.stringify({ ...validBudget, maxRequests: Number.MAX_SAFE_INTEGER + 1 }),
        forbidden: [],
      },
      { raw: JSON.stringify({ ...validBudget, maxRequests: "60" }), forbidden: [] },
      // Invalid maxEstimatedUsd
      { raw: JSON.stringify({ ...validBudget, maxEstimatedUsd: 0 }), forbidden: [] },
      { raw: JSON.stringify({ ...validBudget, maxEstimatedUsd: -2 }), forbidden: [] },
      { raw: JSON.stringify({ ...validBudget, maxEstimatedUsd: "2" }), forbidden: [] },
      {
        raw: `{"maxRequests":60,"maxEstimatedUsd":1e309,"targets":${JSON.stringify(validBudget.targets)}}`,
        forbidden: [],
      },
      // Invalid per-target token counts and search fields
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], inputTokensPerRequest: 0 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], inputTokensPerRequest: 8000.5 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], outputTokensPerRequest: 0 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], outputTokensPerRequest: -10 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], searchUnitsPerRequest: -1 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], searchUnitsPerRequest: 1.5 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], searchUsdPerThousand: -0.01 },
            validBudget.targets[1],
          ],
        }),
        forbidden: [],
      },
      {
        raw: `{"maxRequests":60,"maxEstimatedUsd":2,"targets":[${JSON.stringify(validBudget.targets[0]).replace('"searchUsdPerThousand":10', '"searchUsdPerThousand":1e309')},${JSON.stringify(validBudget.targets[1])}]}`,
        forbidden: [],
      },
      {
        raw: JSON.stringify({
          ...validBudget,
          targets: [
            { ...validBudget.targets[0], platform: "bad\nsecret-platform" },
            validBudget.targets[1],
          ],
        }),
        forbidden: ["secret-platform"],
      },
    ];

    for (const item of invalidBudgetCases) {
      assert.throws(
        () => estimateMatrixBudget(planCsv, targetsJson, item.raw),
        (err) => {
          assert.ok(err instanceof UsageError);
          for (const secret of [
            ...item.forbidden,
            "openai.example",
            "gemini.example",
            "GEO_BUDGET_TEST_OPENAI_API_KEY",
            "GEO_BUDGET_TEST_GEMINI_API_KEY",
          ]) {
            assert.equal(err.message.includes(secret), false);
          }
          return true;
        }
      );
    }

    // Missing token prices on explicit provider target must fail closed (no silent missing costs).
    const unpricedTargets = makeTargets();
    delete unpricedTargets[0].inputUsdPerMillion;
    delete unpricedTargets[0].outputUsdPerMillion;
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(unpricedTargets),
          JSON.stringify(validBudget)
        ),
      (err) =>
        err instanceof UsageError &&
        !err.message.includes("openai.example") &&
        !err.message.includes("GEO_BUDGET_TEST_OPENAI_API_KEY")
    );

    // Legacy target without explicit provider must also fail closed when budgeting.
    const legacyTargets = [
      {
        platform: "openai",
        model: "gpt-5.4-mini",
        endpoint: "https://legacy-secret.example/v1/chat/completions",
      },
      makeTargets()[1],
    ];
    assert.throws(
      () =>
        estimateMatrixBudget(
          planCsv,
          JSON.stringify(legacyTargets),
          JSON.stringify(validBudget)
        ),
      (err) => err instanceof UsageError && !err.message.includes("legacy-secret.example")
    );

    // Invalid plan CSV is rejected via previewMatrix validation.
    assert.throws(
      () => estimateMatrixBudget("bad,csv\n1,2\n", targetsJson, JSON.stringify(validBudget)),
      UsageError
    );
  });
});

describe("matrix CLI --budget integration", () => {
  it("supports dry-run with both --budget syntaxes, passes exact equality, fails over-limit and invalid budgets, and leaves omitted --budget unchanged", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-budget-dry-"));
    const targetsPath = path.join(tmpDir, "targets.json");
    const unpricedTargetsPath = path.join(tmpDir, "targets-unpriced.json");
    const passBudgetPath = path.join(tmpDir, "budget-pass.json");
    const overUsdBudgetPath = path.join(tmpDir, "budget-over-usd.json");
    const overReqBudgetPath = path.join(tmpDir, "budget-over-req.json");
    const badBudgetPath = path.join(tmpDir, "budget-bad.json");

    try {
      const targets = makeTargets();
      const unpricedTargets = makeTargets().map((t) => {
        const copy = { ...t };
        delete copy.inputUsdPerMillion;
        delete copy.outputUsdPerMillion;
        return copy;
      });

      await writeFile(targetsPath, JSON.stringify(targets, null, 2), "utf8");
      await writeFile(unpricedTargetsPath, JSON.stringify(unpricedTargets, null, 2), "utf8");
      await writeFile(
        passBudgetPath,
        JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.14 }), null, 2),
        "utf8"
      );
      await writeFile(
        overUsdBudgetPath,
        JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.13 }), null, 2),
        "utf8"
      );
      await writeFile(
        overReqBudgetPath,
        JSON.stringify(makeBudget({ maxRequests: 59, maxEstimatedUsd: 2 }), null, 2),
        "utf8"
      );
      await writeFile(
        badBudgetPath,
        JSON.stringify({ ...makeBudget(), unexpectedSecret: "sk-cli-bad-budget" }),
        "utf8"
      );

      // Omitting --budget preserves existing matrix --dry-run even without token prices.
      const withoutBudget = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        "--targets",
        unpricedTargetsPath,
        "--dry-run",
      ]);
      assert.equal(withoutBudget.code, 0);
      assert.match(withoutBudget.stdout, /\b60\b/);
      assert.match(withoutBudget.stdout, /openai/);
      assert.match(withoutBudget.stdout, /gemini/);

      // Both --budget <file> and --budget=<file> succeed on exact $1.14 / 60 equality and print preview + breakdown.
      for (const budgetArgs of [
        ["--budget", passBudgetPath],
        [`--budget=${passBudgetPath}`],
      ]) {
        const res = await runCli([
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          targetsPath,
          ...budgetArgs,
          "--dry-run",
        ]);
        assert.equal(res.code, 0, `Unexpected exit ${res.code}: ${res.stderr}`);
        assert.match(res.stdout, /\b60\b/);
        assert.match(res.stdout, /\b30\b/);
        assert.match(res.stdout, /openai/);
        assert.match(res.stdout, /gpt-5\.4-mini/);
        assert.match(res.stdout, /gemini/);
        assert.match(res.stdout, /gemini-3\.1-flash-lite/);
        assert.match(res.stdout, /1\.14/);
        assert.match(res.stdout, /0\.615/);
        assert.match(res.stdout, /0\.525/);
        for (const forbidden of [
          "openai.example",
          "gemini.example",
          "GEO_BUDGET_TEST_OPENAI_API_KEY",
          "GEO_BUDGET_TEST_GEMINI_API_KEY",
          SAMPLE_PROMPT_SNIPPET,
        ]) {
          assert.equal(res.stdout.includes(forbidden), false);
          assert.equal(res.stderr.includes(forbidden), false);
        }
      }

      // Over-limit dry runs exit 1 while still printing preview and budget details without leaks.
      for (const overPath of [overUsdBudgetPath, overReqBudgetPath]) {
        const res = await runCli([
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          targetsPath,
          "--budget",
          overPath,
          "--dry-run",
        ]);
        assert.equal(res.code, 1);
        assert.match(res.stdout, /1\.14/);
        assert.match(res.stdout, /openai/);
        assert.match(res.stdout, /gemini/);
        assert.ok(res.stderr.trim().length > 0);
        for (const forbidden of [
          "openai.example",
          "gemini.example",
          "GEO_BUDGET_TEST_OPENAI_API_KEY",
          "GEO_BUDGET_TEST_GEMINI_API_KEY",
          SAMPLE_PROMPT_SNIPPET,
        ]) {
          assert.equal(res.stdout.includes(forbidden), false);
          assert.equal(res.stderr.includes(forbidden), false);
        }
      }

      // Invalid budget JSON exits 1 without leaking unknown keys or secret values.
      const badRes = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        "--targets",
        targetsPath,
        `--budget=${badBudgetPath}`,
        "--dry-run",
      ]);
      assert.equal(badRes.code, 1);
      assert.equal(badRes.stderr.includes("sk-cli-bad-budget"), false);
      assert.equal(badRes.stderr.includes("unexpectedSecret"), false);
      assert.equal(badRes.stderr.includes("openai.example"), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("blocks over-limit and invalid live runs before keys, folder creation, or loopback requests, and executes within-budget live runs", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-budget-live-"));
    const keyedTargetsPath = path.join(tmpDir, "targets-keyed.json");
    const openTargetsPath = path.join(tmpDir, "targets-open.json");
    const overBudgetPath = path.join(tmpDir, "budget-over.json");
    const badBudgetPath = path.join(tmpDir, "budget-invalid.json");
    const exactBudgetPath = path.join(tmpDir, "budget-exact.json");
    const blockedOutA = path.join(tmpDir, "blocked-a");
    const blockedOutB = path.join(tmpDir, "blocked-b");
    const blockedOutInvalid = path.join(tmpDir, "blocked-invalid");
    const liveOut = path.join(tmpDir, "live-ok");

    const server = await startFixtureServer((req, res) => {
      req.resume();
      req.on("end", () => {
        if (req.url === "/v1/responses") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              status: "completed",
              model: "gpt-5.4-mini",
              output: [
                {
                  type: "message",
                  role: "assistant",
                  status: "completed",
                  content: [{ type: "output_text", text: "Mock OpenAI answer." }],
                },
              ],
              usage: { input_tokens: 100, output_tokens: 50 },
            })
          );
          return;
        }
        if (req.url === "/v1beta/models/gemini-3.1-flash-lite:generateContent") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              modelVersion: "gemini-3.1-flash-lite",
              candidates: [
                {
                  finishReason: "STOP",
                  content: { parts: [{ text: "Mock Gemini answer." }] },
                },
              ],
              usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 40 },
            })
          );
          return;
        }
        res.writeHead(404);
        res.end();
      });
    });

    try {
      const keyedTargets = makeTargets({
        openai: {
          endpoint: `${server.baseUrl}/v1/responses`,
          keyEnv: "GEO_BUDGET_UNSET_OPENAI_API_KEY",
        },
        gemini: {
          endpoint: `${server.baseUrl}/v1beta/models/gemini-3.1-flash-lite:generateContent`,
          keyEnv: "GEO_BUDGET_UNSET_GEMINI_API_KEY",
        },
      });
      const openTargets = keyedTargets.map((t) => {
        const copy = { ...t };
        delete copy.keyEnv;
        return copy;
      });

      await writeFile(keyedTargetsPath, JSON.stringify(keyedTargets, null, 2), "utf8");
      await writeFile(openTargetsPath, JSON.stringify(openTargets, null, 2), "utf8");
      await writeFile(
        overBudgetPath,
        JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.139 }), null, 2),
        "utf8"
      );
      await writeFile(badBudgetPath, '{"maxRequests":0,"maxEstimatedUsd":2,"targets":[]}', "utf8");
      await writeFile(
        exactBudgetPath,
        JSON.stringify(makeBudget({ maxRequests: 60, maxEstimatedUsd: 1.14 }), null, 2),
        "utf8"
      );

      // Over-limit live runs with both CLI syntaxes fail closed (exit 1) BEFORE env keys, folder creation, or requests.
      const overA = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        "--targets",
        keyedTargetsPath,
        "--budget",
        overBudgetPath,
        "-o",
        blockedOutA,
      ]);
      assert.equal(overA.code, 1);
      assert.match(overA.stdout, /1\.14/);
      assert.ok(overA.stderr.trim().length > 0);
      assert.equal(overA.stderr.includes("GEO_BUDGET_UNSET_OPENAI_API_KEY"), false);
      assert.equal(overA.stdout.includes(server.baseUrl), false);
      assert.equal(overA.stderr.includes(server.baseUrl), false);
      assert.equal(overA.stdout.includes(SAMPLE_PROMPT_SNIPPET), false);

      const overB = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        `--targets=${keyedTargetsPath}`,
        `--budget=${overBudgetPath}`,
        `--output=${blockedOutB}`,
      ]);
      assert.equal(overB.code, 1);
      assert.match(overB.stdout, /1\.14/);
      assert.equal(overB.stderr.includes("GEO_BUDGET_UNSET_OPENAI_API_KEY"), false);

      // Invalid budget also fails closed (exit 1) before keys, folder creation, or requests.
      const badLive = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        "--targets",
        keyedTargetsPath,
        "--budget",
        badBudgetPath,
        "-o",
        blockedOutInvalid,
      ]);
      assert.equal(badLive.code, 1);
      assert.equal(badLive.stderr.includes("GEO_BUDGET_UNSET_OPENAI_API_KEY"), false);

      assert.equal(server.requests.length, 0);
      await assert.rejects(() => stat(blockedOutA), { code: "ENOENT" });
      await assert.rejects(() => stat(blockedOutB), { code: "ENOENT" });
      await assert.rejects(() => stat(blockedOutInvalid), { code: "ENOENT" });

      // Within-budget live run prints pre-run estimate, executes all 60 local requests, and writes artifacts.
      const okLive = await runCli([
        "matrix",
        SELF_TEST_PLAN_PATH,
        "--targets",
        openTargetsPath,
        `--budget=${exactBudgetPath}`,
        "-o",
        liveOut,
      ]);
      assert.equal(okLive.code, 0, `Unexpected exit ${okLive.code}: ${okLive.stderr}`);
      assert.equal(server.requests.length, 60);
      assert.match(okLive.stdout, /1\.14/);
      assert.match(okLive.stdout, /\b60\b/);
      assert.match(okLive.stdout, /openai/);
      assert.match(okLive.stdout, /gemini/);
      assert.equal(okLive.stdout.includes(server.baseUrl), false);
      assert.equal(okLive.stdout.includes(SAMPLE_PROMPT_SNIPPET), false);

      const runsCsv = await readFile(path.join(liveOut, "runs.csv"), "utf8");
      assert.equal(runsCsv.includes(server.baseUrl), false);
      const answerFiles = await readdir(path.join(liveOut, "answers"));
      assert.equal(answerFiles.length, 60);

      // CLI usage errors exit 2 without touching the server.
      const usageCases = [
        ["matrix", SELF_TEST_PLAN_PATH, "--targets", openTargetsPath, "--budget"],
        ["matrix", SELF_TEST_PLAN_PATH, "--targets", openTargetsPath, "--budget="],
        [
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          openTargetsPath,
          "--budget",
          exactBudgetPath,
          "--dry-run",
          "-o",
          path.join(tmpDir, "both-flags"),
        ],
        [
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          openTargetsPath,
          "--budget",
          exactBudgetPath,
        ],
        [
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          openTargetsPath,
          "--budget",
          exactBudgetPath,
          "--budget",
          overBudgetPath,
          "--dry-run",
        ],
        ["probe", "--targets", openTargetsPath, "--budget", exactBudgetPath],
        [
          "matrix",
          SELF_TEST_PLAN_PATH,
          "--targets",
          openTargetsPath,
          "--budget",
          exactBudgetPath,
          "-o",
          exactBudgetPath,
        ],
      ];

      for (const args of usageCases) {
        const res = await runCli(args);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 for ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
        );
      }
      assert.equal(server.requests.length, 60);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
