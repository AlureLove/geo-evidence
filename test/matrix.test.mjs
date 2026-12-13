import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { collectMatrix, previewMatrix } from "../dist/collect.js";
import { RUN_COLUMNS, parseRuns, serializeRuns } from "../dist/runs.js";
import { UsageError } from "../dist/types.js";

function makeMatrixPlanRow(overrides = {}) {
  const row = {};
  for (const col of RUN_COLUMNS) {
    row[col] = "";
  }
  return {
    ...row,
    campaign_id: "camp-2026-matrix",
    prompt_set_version: "v1",
    prompt_id: "p-001",
    prompt_text: "What does Acme Corp build?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "template-platform",
    model: "template-model",
    product_surface: "api",
    search_mode: "off",
    personalization_condition: "none",
    new_session: "yes",
    run_id: "r-001",
    ...overrides,
  };
}

async function startMockServer(handler) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      const record = {
        method: req.method ?? "",
        url: req.url ?? "",
        headers: req.headers,
        body,
      };
      requests.push(record);
      Promise.resolve(handler(req, res, record)).catch((err) => {
        if (!res.headersSent) {
          res.writeHead(500);
        }
        if (!res.writableEnded) {
          res.end(String(err));
        }
      });
    });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolve();
    });
  });

  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind mock HTTP server.");
  }

  return {
    endpoint: `http://127.0.0.1:${addr.port}/v1/chat/completions`,
    requests,
    async close() {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

describe("previewMatrix", () => {
  it("computes matrix request counts without requiring env keys or performing I/O", () => {
    const planCsv = serializeRuns([
      makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1", prompt_text: "Prompt one" }),
      makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2", prompt_text: "Prompt two" }),
    ]);

    const targetsJson = JSON.stringify([
      {
        platform: " alpha ",
        model: " model-a ",
        endpoint: "https://alpha.example/v1/chat/completions",
        keyEnv: "GEO_UNSET_PREVIEW_ALPHA_API_KEY",
      },
      {
        platform: "beta",
        model: "model-b",
        endpoint: "http://127.0.0.1:9999/v1/chat/completions",
      },
    ]);

    const preview = previewMatrix(planCsv, targetsJson);
    assert.deepEqual(preview, {
      total: 4,
      targets: [
        { platform: "alpha", model: "model-a", requests: 2 },
        { platform: "beta", model: "model-b", requests: 2 },
      ],
    });
  });

  it("rejects invalid plan constraints and invalid targets without echoing secrets, URLs, or target JSON", () => {
    const validPlan = serializeRuns([
      makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1" }),
      makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2" }),
    ]);
    const validTargets = JSON.stringify([
      {
        platform: "alpha",
        model: "model-a",
        endpoint: "https://alpha.example/v1/chat/completions",
      },
    ]);

    // Plan table constraints: single campaign, single prompt_set_version, single input (platform, model), new_session=yes, product_surface=api
    const badPlans = [
      serializeRuns([makeMatrixPlanRow({ new_session: "no" })]),
      serializeRuns([makeMatrixPlanRow({ product_surface: "web" })]),
      serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", campaign_id: "camp-a" }),
        makeMatrixPlanRow({ run_id: "r2", campaign_id: "camp-b" }),
      ]),
      serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", prompt_set_version: "v1" }),
        makeMatrixPlanRow({ run_id: "r2", prompt_set_version: "v2" }),
      ]),
      serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", platform: "plat-a" }),
        makeMatrixPlanRow({ run_id: "r2", platform: "plat-b" }),
      ]),
      serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", model: "mod-a" }),
        makeMatrixPlanRow({ run_id: "r2", model: "mod-b" }),
      ]),
    ];

    for (const badPlan of badPlans) {
      assert.throws(() => previewMatrix(badPlan, validTargets), UsageError);
    }

    // Target configuration validation and anti-echo checks
    const badTargetCases = [
      {
        raw: '{"bad":"sk-malformed-json-secret"',
        forbidden: ["sk-malformed-json-secret"],
      },
      { raw: "[]", forbidden: [] },
      { raw: "{}", forbidden: [] },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            apiKey: "sk-literal-api-key-secret",
          },
        ]),
        forbidden: ["sk-literal-api-key-secret", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            extraSecretField: "never-echo-extra-val",
          },
        ]),
        forbidden: ["never-echo-extra-val", "extraSecretField", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            keyEnv: "GEO_API_KEY",
          },
        ]),
        forbidden: ["GEO_API_KEY", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            keyEnv: "OPENAI_API_KEY",
          },
        ]),
        forbidden: ["OPENAI_API_KEY"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            keyEnv: "sk-literal-in-keyenv-secret",
          },
        ]),
        forbidden: ["sk-literal-in-keyenv-secret"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
            keyEnv: null,
          },
        ]),
        forbidden: ["alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
          },
          {
            platform: " alpha ",
            model: "model-a ",
            endpoint: "https://beta.example/v1",
          },
        ]),
        forbidden: ["alpha.example", "beta.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "   ",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
          },
        ]),
        forbidden: ["alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha\nline",
            model: "model-a",
            endpoint: "https://alpha.example/v1",
          },
        ]),
        forbidden: ["alpha\nline", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model\tctrl",
            endpoint: "https://alpha.example/v1",
          },
        ]),
        forbidden: ["model\tctrl", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "http://remote.example/v1/chat/completions",
          },
        ]),
        forbidden: ["remote.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://user:embeddedpass@alpha.example/v1",
          },
        ]),
        forbidden: ["embeddedpass", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1?api_key=querysecret",
          },
        ]),
        forbidden: ["querysecret", "alpha.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1#fragsecret",
          },
        ]),
        forbidden: ["fragsecret", "alpha.example"],
      },
    ];

    for (const item of badTargetCases) {
      assert.throws(
        () => previewMatrix(validPlan, item.raw),
        (err) => {
          assert.ok(err instanceof UsageError);
          for (const secret of item.forbidden) {
            assert.equal(err.message.includes(secret), false);
          }
          return true;
        }
      );
    }
  });
});

describe("collectMatrix", () => {
  it("routes sequentially across two mocked services with strict per-target key isolation, no GEO_API_KEY fallback, and platform evidence", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-ok-"));
    const outDir = path.join(tmpDir, "matrix-output");
    const alphaKey = "sk-alpha-only-secret";
    const betaKey = "sk-beta-only-secret";
    const globalKey = "sk-global-geo-api-key-never-inherit";
    const multilinePrompt = 'Compare "Acme"\n- Plan A\n- Plan B  ';

    let inFlight = 0;
    let maxInFlight = 0;
    const callOrder = [];
    let midRunCsvSnapshot = "";

    const serverA = await startMockServer(async (req, res, record) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        const payload = JSON.parse(record.body);
        assert.deepEqual(Object.keys(payload).sort(), ["messages", "model"]);
        assert.equal(payload.messages.length, 1);
        assert.equal(payload.messages[0].role, "user");
        assert.equal(req.headers.authorization, `Bearer ${alphaKey}`);

        if (callOrder.length === 1) {
          midRunCsvSnapshot = await readFile(path.join(outDir, "runs.csv"), "utf8");
        }

        callOrder.push({
          service: "A",
          model: payload.model,
          prompt: payload.messages[0].content,
          auth: req.headers.authorization,
        });

        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: `${payload.model}-2026-01`,
            choices: [
              {
                finish_reason: "stop",
                message: {
                  role: "assistant",
                  content: `Alpha answer for ${payload.messages[0].content}`,
                },
              },
            ],
            citations: ["https://acme.example/alpha"],
          })
        );
      } finally {
        inFlight--;
      }
    });

    const serverB = await startMockServer(async (req, res, record) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        const payload = JSON.parse(record.body);
        assert.deepEqual(Object.keys(payload).sort(), ["messages", "model"]);
        callOrder.push({
          service: "B",
          model: payload.model,
          prompt: payload.messages[0].content,
          auth: req.headers.authorization,
        });

        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [
              {
                finish_reason: "stop",
                message: {
                  role: "assistant",
                  content: `Beta answer for ${payload.model}`,
                },
              },
            ],
          })
        );
      } finally {
        inFlight--;
      }
    });

    try {
      const planCsv = serializeRuns([
        makeMatrixPlanRow({
          run_id: "r1",
          prompt_id: "p1",
          prompt_text: multilinePrompt,
          expected_fact_slots: "2",
          custom_tag: "keep-1",
        }),
        makeMatrixPlanRow({
          run_id: "r2",
          prompt_id: "p2",
          prompt_text: "Second prompt",
          custom_tag: "keep-2",
        }),
      ]);

      const targetsJson = JSON.stringify([
        {
          platform: "alpha",
          model: "alpha-model",
          endpoint: serverA.endpoint,
          keyEnv: "GEO_ALPHA_API_KEY",
        },
        {
          platform: "beta",
          model: "beta-model",
          endpoint: serverB.endpoint,
          keyEnv: "GEO_BETA_API_KEY",
        },
        {
          platform: "local-open",
          model: "open-model",
          endpoint: serverB.endpoint,
        },
      ]);

      const summary = await collectMatrix(planCsv, targetsJson, {
        outputDir: outDir,
        env: {
          GEO_ALPHA_API_KEY: alphaKey,
          GEO_BETA_API_KEY: betaKey,
          GEO_API_KEY: globalKey,
        },
      });

      assert.deepEqual(summary, { total: 6, succeeded: 6, failed: 0 });
      assert.equal(maxInFlight, 1);
      assert.equal(serverA.requests.length, 2);
      assert.equal(serverB.requests.length, 4);

      assert.deepEqual(callOrder, [
        { service: "A", model: "alpha-model", prompt: multilinePrompt, auth: `Bearer ${alphaKey}` },
        { service: "A", model: "alpha-model", prompt: "Second prompt", auth: `Bearer ${alphaKey}` },
        { service: "B", model: "beta-model", prompt: multilinePrompt, auth: `Bearer ${betaKey}` },
        { service: "B", model: "beta-model", prompt: "Second prompt", auth: `Bearer ${betaKey}` },
        { service: "B", model: "open-model", prompt: multilinePrompt, auth: undefined },
        { service: "B", model: "open-model", prompt: "Second prompt", auth: undefined },
      ]);

      // Intermediate incremental snapshot has written the 1st result while subsequent rows remain not_run
      assert.match(midRunCsvSnapshot, /answers\/0001\.json/);
      assert.match(midRunCsvSnapshot, /,not_run,/);

      const finalCsv = await readFile(path.join(outDir, "runs.csv"), "utf8");
      for (const secret of [alphaKey, betaKey, globalKey, serverA.endpoint, serverB.endpoint]) {
        assert.equal(finalCsv.includes(secret), false);
      }
      assert.match(finalCsv, /t1-r1/);
      assert.match(finalCsv, /t1-r2/);
      assert.match(finalCsv, /t2-r1/);
      assert.match(finalCsv, /t2-r2/);
      assert.match(finalCsv, /t3-r1/);
      assert.match(finalCsv, /t3-r2/);
      assert.match(finalCsv, /keep-1/);
      assert.match(finalCsv, /keep-2/);

      // Manual review columns remain blank and reviewed mode rejects before review
      assert.throws(() => parseRuns(finalCsv, "reviewed"), UsageError);

      const answerFiles = (await readdir(path.join(outDir, "answers"))).sort();
      assert.deepEqual(answerFiles, [
        "0001.json",
        "0002.json",
        "0003.json",
        "0004.json",
        "0005.json",
        "0006.json",
      ]);

      const ans1Raw = await readFile(path.join(outDir, "answers/0001.json"), "utf8");
      for (const secret of [alphaKey, betaKey, globalKey, serverA.endpoint, serverB.endpoint]) {
        assert.equal(ans1Raw.includes(secret), false);
      }
      const ans1 = JSON.parse(ans1Raw);
      assert.equal(ans1.run_id, "t1-r1");
      assert.equal(ans1.prompt_id, "p1");
      assert.equal(ans1.platform, "alpha");
      assert.equal(ans1.model, "alpha-model");
      assert.equal(ans1.provider_model, "alpha-model-2026-01");
      assert.deepEqual(ans1.citations, ["https://acme.example/alpha"]);
      assert.ok(Date.parse(ans1.timestamp) > 0);

      const ans5 = JSON.parse(await readFile(path.join(outDir, "answers/0005.json"), "utf8"));
      assert.equal(ans5.run_id, "t3-r1");
      assert.equal(ans5.platform, "local-open");
      assert.equal(ans5.model, "open-model");
      assert.equal("provider_model" in ans5, false);
    } finally {
      await serverA.close();
      await serverB.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("fails before any HTTP request or output creation when the final target is invalid or missing/bad key", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-guard-"));
    const unusedOutDir = path.join(tmpDir, "never-created");
    const existingDir = path.join(tmpDir, "existing");
    const sentinel = path.join(existingDir, "keep.txt");
    await mkdir(existingDir);
    await writeFile(sentinel, "untouched", "utf8");

    const serverA = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "A" } }] }));
    });
    const serverB = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: "B" } }] }));
    });

    try {
      const planCsv = serializeRuns([makeMatrixPlanRow()]);
      const validFirst = {
        platform: "alpha",
        model: "model-a",
        endpoint: serverA.endpoint,
        keyEnv: "GEO_ALPHA_API_KEY",
      };

      // Last target is missing its environment variable API key
      await assert.rejects(
        () =>
          collectMatrix(
            planCsv,
            JSON.stringify([
              validFirst,
              {
                platform: "beta",
                model: "model-b",
                endpoint: serverB.endpoint,
                keyEnv: "GEO_BETA_MISSING_API_KEY",
              },
            ]),
            {
              outputDir: unusedOutDir,
              env: { GEO_ALPHA_API_KEY: "sk-valid-alpha" },
            }
          ),
        UsageError
      );

      // Last target key contains a newline without leaking the secret value
      const injectedKey = "sk-final-secret-key\nX-Injected: yes";
      await assert.rejects(
        () =>
          collectMatrix(
            planCsv,
            JSON.stringify([
              validFirst,
              {
                platform: "beta",
                model: "model-b",
                endpoint: serverB.endpoint,
                keyEnv: "GEO_BETA_API_KEY",
              },
            ]),
            {
              outputDir: unusedOutDir,
              env: {
                GEO_ALPHA_API_KEY: "sk-valid-alpha",
                GEO_BETA_API_KEY: injectedKey,
              },
            }
          ),
        (err) => {
          assert.ok(err instanceof UsageError);
          assert.equal(err.message.includes("sk-final-secret-key"), false);
          assert.equal(err.message.includes("X-Injected"), false);
          return true;
        }
      );

      // Last target key is blank
      await assert.rejects(
        () =>
          collectMatrix(
            planCsv,
            JSON.stringify([
              validFirst,
              {
                platform: "beta",
                model: "model-b",
                endpoint: serverB.endpoint,
                keyEnv: "GEO_BETA_API_KEY",
              },
            ]),
            {
              outputDir: unusedOutDir,
              env: {
                GEO_ALPHA_API_KEY: "sk-valid-alpha",
                GEO_BETA_API_KEY: "   ",
              },
            }
          ),
        UsageError
      );

      // Last target URL is invalid and contains embedded credentials
      await assert.rejects(
        () =>
          collectMatrix(
            planCsv,
            JSON.stringify([
              validFirst,
              {
                platform: "beta",
                model: "model-b",
                endpoint: "https://user:finalurlpass@beta.example/v1",
              },
            ]),
            {
              outputDir: unusedOutDir,
              env: { GEO_ALPHA_API_KEY: "sk-valid-alpha" },
            }
          ),
        (err) => {
          assert.ok(err instanceof UsageError);
          assert.equal(err.message.includes("finalurlpass"), false);
          assert.equal(err.message.includes("beta.example"), false);
          return true;
        }
      );

      // Output directory is not created and no requests are sent
      await assert.rejects(() => stat(unusedOutDir), { code: "ENOENT" });
      assert.equal(serverA.requests.length, 0);
      assert.equal(serverB.requests.length, 0);

      // Refuse to overwrite existing output directory without sending requests
      await assert.rejects(
        () =>
          collectMatrix(planCsv, JSON.stringify([validFirst]), {
            outputDir: existingDir,
            env: { GEO_ALPHA_API_KEY: "sk-valid-alpha" },
          }),
        UsageError
      );
      assert.equal(await readFile(sentinel, "utf8"), "untouched");
      assert.equal(serverA.requests.length, 0);
      assert.equal(serverB.requests.length, 0);
    } finally {
      await serverA.close();
      await serverB.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("isolates per-row failures across targets with zero retries and prevents credential or untrusted payload leaks", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-err-"));
    const outDir = path.join(tmpDir, "err-output");
    const alphaKey = "sk-alpha-err-secret";
    const betaKey = "sk-beta-err-secret";
    const untrustedBody = "UNTRUSTED_ERROR_BODY_SHOULD_NOT_PERSIST";
    let redirectTargetHits = 0;

    const serverA = await startMockServer((_req, res, record) => {
      const payload = JSON.parse(record.body);
      if (payload.messages[0].content === "prompt-fail") {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: `echo ${alphaKey} ${untrustedBody}` }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Alpha OK" } }],
        })
      );
    });

    const serverB = await startMockServer((req, res, record) => {
      if (req.url === "/redirected") {
        redirectTargetHits++;
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{}");
        return;
      }
      const payload = JSON.parse(record.body);
      if (payload.messages[0].content === "prompt-fail") {
        res.writeHead(302, { location: "/redirected" });
        res.end(`redirect ${betaKey} ${untrustedBody}`);
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Beta OK" } }],
        })
      );
    });

    try {
      const planCsv = serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1", prompt_text: "prompt-fail" }),
        makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2", prompt_text: "prompt-ok" }),
      ]);
      const targetsJson = JSON.stringify([
        {
          platform: "alpha",
          model: "alpha-1",
          endpoint: serverA.endpoint,
          keyEnv: "GEO_ALPHA_API_KEY",
        },
        {
          platform: "beta",
          model: "beta-1",
          endpoint: serverB.endpoint,
          keyEnv: "GEO_BETA_API_KEY",
        },
      ]);

      const summary = await collectMatrix(planCsv, targetsJson, {
        outputDir: outDir,
        env: {
          GEO_ALPHA_API_KEY: alphaKey,
          GEO_BETA_API_KEY: betaKey,
        },
      });

      assert.deepEqual(summary, { total: 4, succeeded: 2, failed: 2 });
      assert.equal(serverA.requests.length, 2);
      assert.equal(serverB.requests.length, 2);
      assert.equal(redirectTargetHits, 0);

      const answerFiles = (await readdir(path.join(outDir, "answers"))).sort();
      assert.deepEqual(answerFiles, ["0002.json", "0004.json"]);

      const runsCsv = await readFile(path.join(outDir, "runs.csv"), "utf8");
      for (const secret of [alphaKey, betaKey, untrustedBody, serverA.endpoint, serverB.endpoint]) {
        assert.equal(runsCsv.includes(secret), false);
      }
      assert.match(runsCsv, /HTTP 500 error/);
      assert.match(runsCsv, /Redirect response rejected \(HTTP 302\)/);
      assert.match(runsCsv, /answers\/0002\.json/);
      assert.match(runsCsv, /answers\/0004\.json/);

      const ans2 = JSON.parse(await readFile(path.join(outDir, "answers/0002.json"), "utf8"));
      assert.equal(ans2.run_id, "t1-r2");
      assert.equal(ans2.platform, "alpha");
      assert.equal(ans2.answer, "Alpha OK");

      const ans4 = JSON.parse(await readFile(path.join(outDir, "answers/0004.json"), "utf8"));
      assert.equal(ans4.run_id, "t2-r2");
      assert.equal(ans4.platform, "beta");
      assert.equal(ans4.answer, "Beta OK");
    } finally {
      await serverA.close();
      await serverB.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("defaults env to process.env when options.env is omitted", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-env-"));
    const outDir = path.join(tmpDir, "env-output");
    const envVar = "GEO_MATRIX_DEFAULT_ENV_TEST_API_KEY";
    const envKey = "sk-from-process-env-test";
    const previous = process.env[envVar];
    process.env[envVar] = envKey;

    const server = await startMockServer((req, res) => {
      assert.equal(req.headers.authorization, `Bearer ${envKey}`);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Env OK" } }],
        })
      );
    });

    try {
      const planCsv = serializeRuns([makeMatrixPlanRow()]);
      const targetsJson = JSON.stringify([
        {
          platform: "alpha",
          model: "alpha-1",
          endpoint: server.endpoint,
          keyEnv: envVar,
        },
      ]);

      const summary = await collectMatrix(planCsv, targetsJson, { outputDir: outDir });
      assert.deepEqual(summary, { total: 1, succeeded: 1, failed: 0 });
      assert.equal(server.requests.length, 1);
    } finally {
      if (previous === undefined) {
        delete process.env[envVar];
      } else {
        process.env[envVar] = previous;
      }
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
