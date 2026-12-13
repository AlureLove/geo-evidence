import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { parse as parseCsv } from "csv-parse/sync";
import { collectMatrix, previewMatrix, probeTargets } from "../dist/collect.js";
import { RUN_COLUMNS, parseRuns, serializeRuns } from "../dist/runs.js";
import { UsageError } from "../dist/types.js";

function makeMatrixPlanRow(overrides = {}) {
  const row = {};
  for (const col of RUN_COLUMNS) {
    row[col] = "";
  }
  return {
    ...row,
    campaign_id: "camp-2026-v06",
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
    baseUrl: `http://127.0.0.1:${addr.port}`,
    requests,
    async close() {
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

function makeOpenAiSearchResponse(text, usage) {
  const payload = {
    id: "resp_search_1",
    status: "completed",
    model: "gpt-4.1-mini-2025-04-14",
    output: [
      {
        type: "web_search_call",
        id: "ws_1",
        status: "completed",
        action: {
          type: "search",
          sources: [
            { type: "url", url: "https://www.iana.org/domains/example" },
          ],
        },
      },
      {
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text,
            annotations: [
              {
                type: "url_citation",
                url: "https://www.iana.org/domains/example",
                title: "Example Domains",
              },
            ],
          },
        ],
      },
    ],
  };
  if (usage !== undefined) {
    payload.usage = usage;
  }
  return payload;
}

function makeOpenAiNoSearchResponse(text, usage) {
  const payload = {
    id: "resp_nosearch_1",
    status: "completed",
    model: "gpt-4.1-mini-2025-04-14",
    output: [
      {
        type: "message",
        role: "assistant",
        status: "completed",
        content: [
          {
            type: "output_text",
            text,
            annotations: [],
          },
        ],
      },
    ],
  };
  if (usage !== undefined) {
    payload.usage = usage;
  }
  return payload;
}

function makeAnthropicResponse(text, usage) {
  const payload = {
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-sonnet-4-5-20250929",
    stop_reason: "end_turn",
    content: [{ type: "text", text }],
  };
  if (usage !== undefined) {
    payload.usage = usage;
  }
  return payload;
}

function makeGeminiGroundedResponse(text, urls, usageMetadata) {
  const chunks = urls.map((uri, idx) => ({
    web: { uri, title: `Source ${idx + 1}` },
  }));
  const payload = {
    modelVersion: "gemini-2.5-flash",
    candidates: [
      {
        finishReason: "STOP",
        content: {
          role: "model",
          parts: [{ text }],
        },
        groundingMetadata: {
          webSearchQueries: ["official IANA example domains"],
          groundingChunks: chunks,
          groundingSupports: [
            {
              segment: { text },
              groundingChunkIndices: urls.map((_, idx) => idx),
            },
          ],
        },
      },
    ],
  };
  if (usageMetadata !== undefined) {
    payload.usageMetadata = usageMetadata;
  }
  return payload;
}

function makeChatResponse(text, usage) {
  const payload = {
    model: "chat-model-2026",
    choices: [
      {
        index: 0,
        finish_reason: "stop",
        message: { role: "assistant", content: text },
      },
    ],
  };
  if (usage !== undefined) {
    payload.usage = usage;
  }
  return payload;
}

describe("v0.6 matrix target validation and previewMatrix", () => {
  it("adds provider and search to MatrixTargetPreview only for explicit targets and keeps legacy shape intact", () => {
    const planCsv = serializeRuns([
      makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1", prompt_text: "Prompt 1" }),
      makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2", prompt_text: "Prompt 2" }),
    ]);

    const targetsJson = JSON.stringify([
      {
        platform: "legacy-plat",
        model: "legacy-model",
        endpoint: "https://legacy.example/v1/chat/completions",
      },
      {
        platform: "openai-default-search",
        model: "gpt-4.1-mini",
        endpoint: "https://api.openai.com/v1/responses",
        provider: "openai",
      },
      {
        platform: "gemini-search",
        model: "gemini-2.5-flash",
        endpoint:
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        provider: "gemini",
        search: true,
        inputUsdPerMillion: 0.3,
        outputUsdPerMillion: 2.5,
      },
    ]);

    const preview = previewMatrix(planCsv, targetsJson);
    assert.deepEqual(preview, {
      total: 6,
      targets: [
        { platform: "legacy-plat", model: "legacy-model", requests: 2 },
        {
          platform: "openai-default-search",
          model: "gpt-4.1-mini",
          requests: 2,
          provider: "openai",
          search: false,
        },
        {
          platform: "gemini-search",
          model: "gemini-2.5-flash",
          requests: 2,
          provider: "gemini",
          search: true,
        },
      ],
    });
    assert.equal("provider" in preview.targets[0], false);
    assert.equal("search" in preview.targets[0], false);
  });

  it("rejects search/pricing without provider, invalid providers, chat search and Kimi endpoint mismatch, bad gemini endpoints, and invalid pricing without leaks", () => {
    const planCsv = serializeRuns([makeMatrixPlanRow()]);

    const invalidCases = [
      // Reject search or unit price configuration when provider is omitted
      {
        raw: JSON.stringify([
          {
            platform: "legacy",
            model: "m1",
            endpoint: "https://secret-host.example/v1/chat/completions",
            search: false,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "legacy",
            model: "m1",
            endpoint: "https://secret-host.example/v1/chat/completions",
            inputUsdPerMillion: 1,
            outputUsdPerMillion: 2,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      // Invalid provider or non-boolean search
      {
        raw: JSON.stringify([
          {
            platform: "bad-prov",
            model: "m1",
            endpoint: "https://secret-host.example/v1",
            provider: "not-a-provider",
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "null-prov",
            model: "m1",
            endpoint: "https://secret-host.example/v1",
            provider: null,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "bad-search",
            model: "m1",
            endpoint: "https://secret-host.example/v1",
            provider: "openai",
            search: "on",
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      // Generic chat has no search tool. Kimi search uses Responses.
      {
        raw: JSON.stringify([
          {
            platform: "chat-search",
            model: "m1",
            endpoint: "https://secret-host.example/v1/chat/completions",
            provider: "chat",
            search: true,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "kimi-search",
            model: "moonshot-v1-8k",
            endpoint: "https://secret-host.example/v1/chat/completions",
            provider: "kimi",
            search: true,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      // Gemini endpoint path must end with exactly /models/<model>:generateContent
      {
        raw: JSON.stringify([
          {
            platform: "gem-mismatch",
            model: "gemini-2.5-flash",
            endpoint:
              "https://secret-host.example/v1beta/models/gemini-2.5-pro:generateContent",
            provider: "gemini",
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "gem-stream",
            model: "gemini-2.5-flash",
            endpoint:
              "https://secret-host.example/v1beta/models/gemini-2.5-flash:streamGenerateContent",
            provider: "gemini",
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "gem-template",
            model: "gemini-2.5-flash",
            endpoint: "https://secret-host.example/v1beta/models/{model}:generateContent",
            provider: "gemini",
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      // Unit prices must be provided as a finite non-negative pair
      {
        raw: JSON.stringify([
          {
            platform: "half-price-in",
            model: "gpt-4.1-mini",
            endpoint: "https://secret-host.example/v1/responses",
            provider: "openai",
            inputUsdPerMillion: 1.5,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "half-price-out",
            model: "gpt-4.1-mini",
            endpoint: "https://secret-host.example/v1/responses",
            provider: "openai",
            outputUsdPerMillion: 4.0,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "neg-price",
            model: "gpt-4.1-mini",
            endpoint: "https://secret-host.example/v1/responses",
            provider: "openai",
            inputUsdPerMillion: -0.1,
            outputUsdPerMillion: 2,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "str-price",
            model: "gpt-4.1-mini",
            endpoint: "https://secret-host.example/v1/responses",
            provider: "openai",
            inputUsdPerMillion: "1",
            outputUsdPerMillion: 2,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: JSON.stringify([
          {
            platform: "null-price",
            model: "gpt-4.1-mini",
            endpoint: "https://secret-host.example/v1/responses",
            provider: "openai",
            inputUsdPerMillion: null,
            outputUsdPerMillion: null,
          },
        ]),
        forbidden: ["secret-host.example"],
      },
      {
        raw: '[{"platform":"inf-price","model":"gpt-4.1-mini","endpoint":"https://secret-host.example/v1/responses","provider":"openai","inputUsdPerMillion":1e309,"outputUsdPerMillion":2}]',
        forbidden: ["secret-host.example"],
      },
    ];

    for (const item of invalidCases) {
      assert.throws(
        () => previewMatrix(planCsv, item.raw),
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

describe("v0.6 collectMatrix provider integration, usage accounting, and legacy compatibility", () => {
  it("routes provider auth headers, enforces SEARCH ON/OFF, writes explicit evidence & artifacts, and preserves legacy rows", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-v06-matrix-"));
    const outDir = path.join(tmpDir, "matrix-out");
    const openaiKey = "sk-openai-secret-test";
    const anthropicKey = "sk-ant-secret-test";
    const geminiKey = "AIza-gemini-secret-test";
    const legacyKey = "sk-legacy-secret-test";
    const globalKey = "sk-global-never-used-test";

    const server = await startMockServer((req, res, record) => {
      const payload = JSON.parse(record.body);

      if (req.url === "/v1/responses") {
        assert.equal(req.headers.authorization, `Bearer ${openaiKey}`);
        assert.equal(Array.isArray(payload.tools) && payload.tools.length > 0, true);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            makeOpenAiSearchResponse("OpenAI grounded answer.", {
              input_tokens: 1000,
              output_tokens: 500,
            })
          )
        );
        return;
      }

      if (req.url === "/v1/messages") {
        assert.equal(req.headers["x-api-key"], anthropicKey);
        assert.equal(req.headers.authorization, undefined);
        assert.equal(
          typeof req.headers["anthropic-version"] === "string" &&
            req.headers["anthropic-version"].length > 0,
          true
        );
        assert.equal(
          payload.tools === undefined || (Array.isArray(payload.tools) && payload.tools.length === 0),
          true
        );
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            makeAnthropicResponse("Anthropic non-search answer.", {
              input_tokens: 200,
              output_tokens: 100,
            })
          )
        );
        return;
      }

      if (req.url === "/v1beta/models/gemini-2.5-flash:generateContent") {
        assert.equal(req.headers["x-goog-api-key"], geminiKey);
        assert.equal(req.headers.authorization, undefined);
        assert.equal(Array.isArray(payload.tools) && payload.tools.length > 0, true);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            makeGeminiGroundedResponse(
              "Gemini grounded answer.",
              ["https://www.iana.org/domains/example", "https://example.com/"],
              { promptTokenCount: 300, candidatesTokenCount: 150 }
            )
          )
        );
        return;
      }

      if (req.url === "/v1/chat/completions") {
        assert.equal(req.headers.authorization, `Bearer ${legacyKey}`);
        assert.deepEqual(Object.keys(payload).sort(), ["messages", "model"]);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: "legacy-provider-model",
            choices: [
              {
                finish_reason: "stop",
                message: { role: "assistant", content: "Legacy answer." },
              },
            ],
            citations: ["https://legacy.example/doc"],
          })
        );
        return;
      }

      res.writeHead(404);
      res.end("not found");
    });

    try {
      // Plan intentionally sets search_mode="on" to verify explicit search=false targets override it to "off" while legacy targets keep the original value
      const planCsv = serializeRuns([
        makeMatrixPlanRow({
          run_id: "r1",
          prompt_id: "p1",
          prompt_text: "Tell me about Acme Corp",
          search_mode: "on",
        }),
      ]);

      const targetsJson = JSON.stringify([
        {
          platform: "openai-web",
          model: "gpt-4.1-mini",
          endpoint: `${server.baseUrl}/v1/responses`,
          keyEnv: "GEO_OPENAI_API_KEY",
          provider: "openai",
          search: true,
          inputUsdPerMillion: 2,
          outputUsdPerMillion: 8,
        },
        {
          platform: "anthropic-off",
          model: "claude-sonnet-4-5",
          endpoint: `${server.baseUrl}/v1/messages`,
          keyEnv: "GEO_ANTHROPIC_API_KEY",
          provider: "anthropic",
          search: false,
        },
        {
          platform: "gemini-free",
          model: "gemini-2.5-flash",
          endpoint: `${server.baseUrl}/v1beta/models/gemini-2.5-flash:generateContent`,
          keyEnv: "GEO_GEMINI_API_KEY",
          provider: "gemini",
          search: true,
          inputUsdPerMillion: 0,
          outputUsdPerMillion: 0,
        },
        {
          platform: "legacy-compat",
          model: "legacy-1",
          endpoint: `${server.baseUrl}/v1/chat/completions`,
          keyEnv: "GEO_LEGACY_API_KEY",
        },
      ]);

      const summary = await collectMatrix(planCsv, targetsJson, {
        outputDir: outDir,
        env: {
          GEO_OPENAI_API_KEY: openaiKey,
          GEO_ANTHROPIC_API_KEY: anthropicKey,
          GEO_GEMINI_API_KEY: geminiKey,
          GEO_LEGACY_API_KEY: legacyKey,
          GEO_API_KEY: globalKey,
        },
      });

      assert.deepEqual(summary, {
        total: 4,
        succeeded: 4,
        failed: 0,
        usage: {
          inputTokens: 1500,
          outputTokens: 750,
          reportedRuns: 3,
          estimatedUsd: 0.006,
          pricedRuns: 2,
        },
      });

      const finalCsv = await readFile(path.join(outDir, "runs.csv"), "utf8");
      for (const secret of [
        openaiKey,
        anthropicKey,
        geminiKey,
        legacyKey,
        globalKey,
        server.baseUrl,
      ]) {
        assert.equal(finalCsv.includes(secret), false);
      }

      // Manual review columns must not be auto-filled, and reviewed mode must still reject
      assert.throws(() => parseRuns(finalCsv, "reviewed"), UsageError);

      const csvRows = parseCsv(finalCsv, { columns: true });
      assert.equal(csvRows.length, 4);

      // Target 1: OpenAI search=true
      assert.equal(csvRows[0].search_mode, "on");
      assert.equal(csvRows[0].search_or_ai_triggered, "yes");
      assert.equal(csvRows[0].citation_urls, "https://www.iana.org/domains/example");
      assert.equal(csvRows[0].brand_mentioned, "");
      assert.equal(csvRows[0].official_site_cited, "");

      // Target 2: Anthropic search=false (overrides plan value "on" to "off")
      assert.equal(csvRows[1].search_mode, "off");
      assert.ok(
        csvRows[1].search_or_ai_triggered === "no" ||
          csvRows[1].search_or_ai_triggered === "unknown"
      );
      assert.equal(csvRows[1].citation_urls, "");
      assert.equal(csvRows[1].brand_mentioned, "");

      // Target 3: Gemini search=true (verify multiple citations are joined with "|" in CSV)
      assert.equal(csvRows[2].search_mode, "on");
      assert.equal(csvRows[2].search_or_ai_triggered, "yes");
      assert.equal(
        csvRows[2].citation_urls,
        "https://www.iana.org/domains/example|https://example.com/"
      );
      assert.equal(csvRows[2].brand_mentioned, "");

      // Target 4: Legacy preserves exact v0.5 behavior (keeps search_mode as-is without backfilling trigger state or citations)
      assert.equal(csvRows[3].search_mode, "on");
      assert.equal(csvRows[3].search_or_ai_triggered, "");
      assert.equal(csvRows[3].citation_urls, "");

      const answerFiles = (await readdir(path.join(outDir, "answers"))).sort();
      assert.deepEqual(answerFiles, ["0001.json", "0002.json", "0003.json", "0004.json"]);

      const ans1Raw = await readFile(path.join(outDir, "answers/0001.json"), "utf8");
      for (const secret of [openaiKey, anthropicKey, geminiKey, legacyKey, globalKey, server.baseUrl]) {
        assert.equal(ans1Raw.includes(secret), false);
      }
      const ans1 = JSON.parse(ans1Raw);
      assert.equal(ans1.run_id, "t1-r1");
      assert.equal(ans1.platform, "openai-web");
      assert.equal(ans1.provider, "openai");
      assert.equal(ans1.search_requested, true);
      assert.equal(ans1.search_triggered, "yes");
      assert.deepEqual(ans1.citation_urls, ["https://www.iana.org/domains/example"]);
      assert.equal(Array.isArray(ans1.source_urls), true);
      assert.deepEqual(ans1.usage, {
        inputTokens: 1000,
        outputTokens: 500,
        estimatedUsd: 0.006,
      });

      const ans2 = JSON.parse(await readFile(path.join(outDir, "answers/0002.json"), "utf8"));
      assert.equal(ans2.provider, "anthropic");
      assert.equal(ans2.search_requested, false);
      assert.deepEqual(ans2.citation_urls, []);
      assert.deepEqual(ans2.source_urls, []);
      assert.deepEqual(ans2.usage, {
        inputTokens: 200,
        outputTokens: 100,
        estimatedUsd: null,
      });

      const ans3 = JSON.parse(await readFile(path.join(outDir, "answers/0003.json"), "utf8"));
      assert.equal(ans3.provider, "gemini");
      assert.equal(ans3.search_requested, true);
      assert.equal(ans3.search_triggered, "yes");
      assert.deepEqual(ans3.citation_urls, [
        "https://www.iana.org/domains/example",
        "https://example.com/",
      ]);
      assert.deepEqual(ans3.usage, {
        inputTokens: 300,
        outputTokens: 150,
        estimatedUsd: 0,
      });

      // Legacy artifacts strictly preserve the v0.5 structure
      const ans4 = JSON.parse(await readFile(path.join(outDir, "answers/0004.json"), "utf8"));
      assert.equal(ans4.run_id, "t4-r1");
      assert.equal(ans4.platform, "legacy-compat");
      assert.equal(ans4.answer, "Legacy answer.");
      assert.deepEqual(ans4.citations, ["https://legacy.example/doc"]);
      assert.equal("provider" in ans4, false);
      assert.equal("search_requested" in ans4, false);
      assert.equal("search_triggered" in ans4, false);
      assert.equal("citation_urls" in ans4, false);
      assert.equal("source_urls" in ans4, false);
      assert.equal("usage" in ans4, false);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("aggregates only complete token pairs and priced rows, returns null estimatedUsd when unpriced, and omits usage for pure legacy runs", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-v06-usage-"));
    const partialOut = path.join(tmpDir, "partial-out");
    const unpricedOut = path.join(tmpDir, "unpriced-out");
    const legacyOut = path.join(tmpDir, "legacy-out");
    let openaiIdx = 0;
    let chatIdx = 0;

    const server = await startMockServer((req, res, record) => {
      const payload = JSON.parse(record.body);

      if (req.url === "/v1/responses") {
        // Default search=false must not send the web search tool
        assert.equal(
          payload.tools === undefined || (Array.isArray(payload.tools) && payload.tools.length === 0),
          true
        );
        openaiIdx++;
        res.writeHead(200, { "content-type": "application/json" });
        if (openaiIdx === 1) {
          res.end(
            JSON.stringify(
              makeOpenAiNoSearchResponse("Complete pair.", {
                input_tokens: 500,
                output_tokens: 250,
              })
            )
          );
          return;
        }
        if (openaiIdx === 2) {
          // Incomplete counts missing output_tokens must be excluded from totals
          res.end(
            JSON.stringify(
              makeOpenAiNoSearchResponse("Partial usage only.", {
                input_tokens: 400,
              })
            )
          );
          return;
        }
        res.end(JSON.stringify(makeOpenAiNoSearchResponse("No usage returned.")));
        return;
      }

      if (req.url === "/v1/chat-explicit") {
        chatIdx++;
        if (chatIdx === 1) {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify(
              makeChatResponse("Chat with usage.", {
                prompt_tokens: 300,
                completion_tokens: 100,
              })
            )
          );
          return;
        }
        if (chatIdx === 2) {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "server fail" }));
          return;
        }
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(makeChatResponse("Chat without usage.")));
        return;
      }

      if (req.url === "/v1/chat-unpriced" || req.url === "/v1/chat-legacy") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            makeChatResponse("OK", {
              prompt_tokens: 100,
              completion_tokens: 50,
            })
          )
        );
        return;
      }

      res.writeHead(404);
      res.end("not found");
    });

    try {
      const threeRowPlan = serializeRuns([
        makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1", prompt_text: "Prompt 1" }),
        makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2", prompt_text: "Prompt 2" }),
        makeMatrixPlanRow({ run_id: "r3", prompt_id: "p3", prompt_text: "Prompt 3" }),
      ]);

      const partialSummary = await collectMatrix(
        threeRowPlan,
        JSON.stringify([
          {
            platform: "openai-priced",
            model: "gpt-4.1-mini",
            endpoint: `${server.baseUrl}/v1/responses`,
            provider: "openai",
            inputUsdPerMillion: 10,
            outputUsdPerMillion: 20,
          },
          {
            platform: "chat-unpriced",
            model: "chat-1",
            endpoint: `${server.baseUrl}/v1/chat-explicit`,
            provider: "chat",
          },
        ]),
        { outputDir: partialOut, env: {} }
      );

      assert.deepEqual(partialSummary, {
        total: 6,
        succeeded: 5,
        failed: 1,
        usage: {
          inputTokens: 800,
          outputTokens: 350,
          reportedRuns: 2,
          estimatedUsd: 0.01,
          pricedRuns: 1,
        },
      });

      const ans2 = JSON.parse(await readFile(path.join(partialOut, "answers/0002.json"), "utf8"));
      assert.equal(ans2.usage.outputTokens, null);
      assert.equal(ans2.usage.estimatedUsd, null);
      assert.ok(ans2.usage.inputTokens === 400 || ans2.usage.inputTokens === null);

      const ans3 = JSON.parse(await readFile(path.join(partialOut, "answers/0003.json"), "utf8"));
      assert.deepEqual(ans3.usage, {
        inputTokens: null,
        outputTokens: null,
        estimatedUsd: null,
      });

      const oneRowPlan = serializeRuns([makeMatrixPlanRow()]);

      // Explicit provider without configured unit prices must set estimatedUsd to null (never hardcode prices)
      const unpricedSummary = await collectMatrix(
        oneRowPlan,
        JSON.stringify([
          {
            platform: "chat-only",
            model: "chat-1",
            endpoint: `${server.baseUrl}/v1/chat-unpriced`,
            provider: "chat",
          },
        ]),
        { outputDir: unpricedOut, env: {} }
      );
      assert.deepEqual(unpricedSummary, {
        total: 1,
        succeeded: 1,
        failed: 0,
        usage: {
          inputTokens: 100,
          outputTokens: 50,
          reportedRuns: 1,
          estimatedUsd: null,
          pricedRuns: 0,
        },
      });

      // Pure legacy matrix (no provider configured) must not return a usage field
      const legacySummary = await collectMatrix(
        oneRowPlan,
        JSON.stringify([
          {
            platform: "legacy-only",
            model: "legacy-1",
            endpoint: `${server.baseUrl}/v1/chat-legacy`,
          },
        ]),
        { outputDir: legacyOut, env: {} }
      );
      assert.deepEqual(legacySummary, { total: 1, succeeded: 1, failed: 0 });
      assert.equal("usage" in legacySummary, false);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("preflights all targets before creating outputDir or sending any HTTP request", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-v06-preflight-"));
    const unusedOut = path.join(tmpDir, "never-created");

    const server = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(makeOpenAiNoSearchResponse("should not be called")));
    });

    try {
      const planCsv = serializeRuns([makeMatrixPlanRow()]);
      await assert.rejects(
        () =>
          collectMatrix(
            planCsv,
            JSON.stringify([
              {
                platform: "first-ok",
                model: "gpt-4.1-mini",
                endpoint: `${server.baseUrl}/v1/responses`,
                provider: "openai",
              },
              {
                platform: "second-bad",
                model: "gemini-2.5-flash",
                endpoint: `${server.baseUrl}/v1beta/models/wrong-model:generateContent`,
                provider: "gemini",
              },
            ]),
            { outputDir: unusedOut, env: {} }
          ),
        UsageError
      );

      await assert.rejects(() => stat(unusedOut), { code: "ENOENT" });
      assert.equal(server.requests.length, 0);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("probeTargets", () => {
  it("runs offline config and keyStatus checks by default without network calls, writes, or secret/endpoint leaks", async () => {
    const server = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    });

    try {
      const readyKey = "sk-probe-ready-secret";
      const badNewlineKey = "sk-probe-bad\nX-Injected: 1";
      const globalKey = "sk-probe-global-secret";

      const targetsJson = JSON.stringify([
        {
          platform: "openai-ready",
          model: "gpt-4.1-mini",
          endpoint: `${server.baseUrl}/v1/responses`,
          keyEnv: "GEO_OPENAI_API_KEY",
          provider: "openai",
          search: true,
        },
        {
          platform: "anthropic-missing",
          model: "claude-sonnet-4-5",
          endpoint: `${server.baseUrl}/v1/messages`,
          keyEnv: "GEO_ANTHROPIC_API_KEY",
          provider: "anthropic",
          search: false,
        },
        {
          platform: "gemini-bad-key",
          model: "gemini-2.5-flash",
          endpoint: `${server.baseUrl}/v1beta/models/gemini-2.5-flash:generateContent`,
          keyEnv: "GEO_GEMINI_API_KEY",
          provider: "gemini",
          search: true,
        },
        {
          platform: "chat-open",
          model: "local-chat",
          endpoint: `${server.baseUrl}/v1/chat/completions`,
          provider: "chat",
        },
        {
          platform: "legacy-target",
          model: "legacy-model",
          endpoint: `${server.baseUrl}/v1/chat/completions`,
        },
      ]);

      const items = await probeTargets(targetsJson, {
        env: {
          GEO_OPENAI_API_KEY: readyKey,
          GEO_GEMINI_API_KEY: badNewlineKey,
          GEO_API_KEY: globalKey,
        },
      });

      assert.equal(server.requests.length, 0);
      assert.deepEqual(items, [
        {
          platform: "openai-ready",
          model: "gpt-4.1-mini",
          provider: "openai",
          search: true,
          keyStatus: "ready",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
        {
          platform: "anthropic-missing",
          model: "claude-sonnet-4-5",
          provider: "anthropic",
          search: false,
          keyStatus: "missing",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
        {
          platform: "gemini-bad-key",
          model: "gemini-2.5-flash",
          provider: "gemini",
          search: true,
          keyStatus: "missing",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
        {
          platform: "chat-open",
          model: "local-chat",
          provider: "chat",
          search: false,
          keyStatus: "none",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
        {
          platform: "legacy-target",
          model: "legacy-model",
          provider: "chat",
          search: false,
          keyStatus: "none",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
      ]);

      const serialized = JSON.stringify(items);
      for (const secret of [readyKey, badNewlineKey, "X-Injected", globalKey, server.baseUrl, "127.0.0.1"]) {
        assert.equal(serialized.includes(secret), false);
      }

      // Default options also run in offline mode without sending requests
      const defaultItems = await probeTargets(
        JSON.stringify([
          {
            platform: "default-opt",
            model: "m1",
            endpoint: `${server.baseUrl}/v1/chat/completions`,
          },
        ])
      );
      assert.deepEqual(defaultItems, [
        {
          platform: "default-opt",
          model: "m1",
          provider: "chat",
          search: false,
          keyStatus: "none",
          status: "offline",
          searchTriggered: "unknown",
          citations: 0,
        },
      ]);

      // Throw UsageError before probing on invalid configuration
      await assert.rejects(
        () =>
          probeTargets(
            JSON.stringify([
              {
                platform: "bad",
                model: "m1",
                endpoint: `${server.baseUrl}/v1/chat/completions`,
                provider: "kimi",
                search: true,
              },
            ]),
            { live: true, env: {} }
          ),
        UsageError
      );
      assert.equal(server.requests.length, 0);
    } finally {
      await server.close();
    }
  });

  it("executes live probes with fixed prompts, skips missing/bad keys, isolates partial errors, reports observed search evidence, and leaks nothing", async () => {
    const openaiKey = "sk-live-openai-secret";
    const geminiKey = "AIza-live-gemini-secret";
    const badKey = "sk-live-bad\nheader-leak";
    const errorKey = "sk-live-error-secret";
    const rawAnswerSecret = "RAW_ANSWER_MUST_NOT_APPEAR_IN_PROBE";
    const rawErrorSecret = "RAW_ERROR_BODY_MUST_NOT_APPEAR_IN_PROBE";
    let redirectTargetHits = 0;

    const server = await startMockServer((req, res, record) => {
      if (req.url === "/redirected") {
        redirectTargetHits++;
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{}");
        return;
      }

      if (req.url === "/v1/openai-no-search-triggered") {
        assert.equal(req.headers.authorization, `Bearer ${openaiKey}`);
        assert.equal(
          record.body.includes(
            "Search the web for the official IANA example domains page and cite its URL."
          ),
          true
        );
        // Search requested but not triggered by server: verify probe never infers "yes" from config
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(makeOpenAiNoSearchResponse(rawAnswerSecret)));
        return;
      }

      if (req.url === "/v1beta/models/gemini-2.5-flash:generateContent") {
        assert.equal(req.headers["x-goog-api-key"], geminiKey);
        assert.equal(
          record.body.includes(
            "Search the web for the official IANA example domains page and cite its URL."
          ),
          true
        );
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify(
            makeGeminiGroundedResponse(rawAnswerSecret, [
              "https://www.iana.org/domains/example",
              "https://example.com/",
            ])
          )
        );
        return;
      }

      if (req.url === "/v1/legacy-chat") {
        assert.equal(req.headers.authorization, undefined);
        const payload = JSON.parse(record.body);
        assert.equal(payload.messages[0].content, "Reply with OK.");
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(makeChatResponse(rawAnswerSecret)));
        return;
      }

      if (req.url === "/v1/http-500") {
        assert.equal(req.headers.authorization, `Bearer ${errorKey}`);
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: `${errorKey} ${rawErrorSecret}` }));
        return;
      }

      if (req.url === "/v1/redirect") {
        res.writeHead(302, { location: "/redirected" });
        res.end(`redirect ${errorKey} ${rawErrorSecret}`);
        return;
      }

      if (req.url === "/v1/bad-json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(`{invalid ${rawErrorSecret}`);
        return;
      }

      res.writeHead(500);
      res.end("unexpected route");
    });

    try {
      const targetsJson = JSON.stringify([
        {
          platform: "openai-no-trigger",
          model: "gpt-4.1-mini",
          endpoint: `${server.baseUrl}/v1/openai-no-search-triggered`,
          keyEnv: "GEO_OPENAI_API_KEY",
          provider: "openai",
          search: true,
        },
        {
          platform: "gemini-grounded",
          model: "gemini-2.5-flash",
          endpoint: `${server.baseUrl}/v1beta/models/gemini-2.5-flash:generateContent`,
          keyEnv: "GEO_GEMINI_API_KEY",
          provider: "gemini",
          search: true,
        },
        {
          platform: "anthropic-missing",
          model: "claude-sonnet-4-5",
          endpoint: `${server.baseUrl}/v1/should-not-call-missing`,
          keyEnv: "GEO_MISSING_API_KEY",
          provider: "anthropic",
          search: false,
        },
        {
          platform: "openai-bad-key",
          model: "gpt-4.1-nano",
          endpoint: `${server.baseUrl}/v1/should-not-call-bad`,
          keyEnv: "GEO_BAD_API_KEY",
          provider: "openai",
          search: false,
        },
        {
          platform: "legacy-ok",
          model: "legacy-1",
          endpoint: `${server.baseUrl}/v1/legacy-chat`,
        },
        {
          platform: "chat-500",
          model: "chat-err",
          endpoint: `${server.baseUrl}/v1/http-500`,
          keyEnv: "GEO_ERR_API_KEY",
          provider: "chat",
        },
        {
          platform: "chat-redirect",
          model: "chat-redir",
          endpoint: `${server.baseUrl}/v1/redirect`,
          keyEnv: "GEO_ERR_API_KEY",
          provider: "chat",
        },
        {
          platform: "chat-bad-json",
          model: "chat-json",
          endpoint: `${server.baseUrl}/v1/bad-json`,
          provider: "chat",
        },
      ]);

      const items = await probeTargets(targetsJson, {
        live: true,
        timeoutMs: 2000,
        env: {
          GEO_OPENAI_API_KEY: openaiKey,
          GEO_GEMINI_API_KEY: geminiKey,
          GEO_BAD_API_KEY: badKey,
          GEO_ERR_API_KEY: errorKey,
        },
      });

      assert.equal(items.length, 8);
      // Send 1 request each to 6 valid/keyless targets, skip 2 missing/invalid-key targets, with zero retries and no redirects
      assert.equal(server.requests.length, 6);
      assert.equal(redirectTargetHits, 0);

      // 1. OpenAI: search=true but search not triggered -> must not infer "yes"
      assert.equal(items[0].status, "ok");
      assert.equal(items[0].keyStatus, "ready");
      assert.equal(items[0].search, true);
      assert.notEqual(items[0].searchTriggered, "yes");
      assert.equal(items[0].citations, 0);
      assert.equal("error" in items[0], false);

      // 2. Gemini: search=true with search actually triggered and 2 citations
      assert.deepEqual(items[1], {
        platform: "gemini-grounded",
        model: "gemini-2.5-flash",
        provider: "gemini",
        search: true,
        keyStatus: "ready",
        status: "ok",
        searchTriggered: "yes",
        citations: 2,
      });

      // 3 & 4. Missing and invalid keys are marked skipped and execution continues for remaining targets
      assert.deepEqual(items[2], {
        platform: "anthropic-missing",
        model: "claude-sonnet-4-5",
        provider: "anthropic",
        search: false,
        keyStatus: "missing",
        status: "skipped",
        searchTriggered: "unknown",
        citations: 0,
      });
      assert.deepEqual(items[3], {
        platform: "openai-bad-key",
        model: "gpt-4.1-nano",
        provider: "openai",
        search: false,
        keyStatus: "missing",
        status: "skipped",
        searchTriggered: "unknown",
        citations: 0,
      });

      // 5. Legacy target probed successfully via chat adapter
      assert.equal(items[4].provider, "chat");
      assert.equal(items[4].search, false);
      assert.equal(items[4].keyStatus, "none");
      assert.equal(items[4].status, "ok");
      assert.equal(items[4].citations, 0);
      assert.equal("error" in items[4], false);

      // 6, 7, 8. Isolate partial failures and return sanitized constant errors
      assert.deepEqual(items[5], {
        platform: "chat-500",
        model: "chat-err",
        provider: "chat",
        search: false,
        keyStatus: "ready",
        status: "error",
        searchTriggered: "unknown",
        citations: 0,
        error: "HTTP 500 error",
      });
      assert.deepEqual(items[6], {
        platform: "chat-redirect",
        model: "chat-redir",
        provider: "chat",
        search: false,
        keyStatus: "ready",
        status: "error",
        searchTriggered: "unknown",
        citations: 0,
        error: "Redirect response rejected (HTTP 302)",
      });
      assert.deepEqual(items[7], {
        platform: "chat-bad-json",
        model: "chat-json",
        provider: "chat",
        search: false,
        keyStatus: "none",
        status: "error",
        searchTriggered: "unknown",
        citations: 0,
        error: "Invalid JSON response",
      });

      // Strictly verify results leak no keys, endpoints, raw answers, raw error bodies, or prompts
      const serialized = JSON.stringify(items);
      for (const secret of [
        openaiKey,
        geminiKey,
        badKey,
        "header-leak",
        errorKey,
        rawAnswerSecret,
        rawErrorSecret,
        server.baseUrl,
        "127.0.0.1",
        "Reply with OK.",
        "IANA example domains",
      ]) {
        assert.equal(serialized.includes(secret), false);
      }
    } finally {
      await server.close();
    }
  });
});
