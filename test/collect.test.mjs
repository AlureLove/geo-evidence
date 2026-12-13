import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { collectRuns } from "../dist/collect.js";
import { RUN_COLUMNS, parseRuns, serializeRuns } from "../dist/runs.js";
import { UsageError } from "../dist/types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_CSV_PATH = path.resolve(
  __dirname,
  "../skills/geo-evidence/assets/prompt-runs.csv"
);

function makePlanRow(overrides = {}) {
  const row = {};
  for (const col of RUN_COLUMNS) {
    row[col] = "";
  }
  return {
    ...row,
    campaign_id: "camp-2026-q4",
    prompt_set_version: "v1",
    prompt_id: "p-001",
    prompt_text: "What does Acme Corp build?",
    prompt_type: "brand",
    locale: "en-US",
    location_setting: "US",
    platform: "openai-compat",
    model: "test-model-1",
    product_surface: "api",
    search_mode: "off",
    personalization_condition: "none",
    new_session: "yes",
    run_id: "run-001",
    ...overrides,
  };
}

function makeReviewedRow(overrides = {}) {
  return makePlanRow({
    run_at: "2026-12-13T10:00:00.000Z",
    run_status: "valid",
    search_or_ai_triggered: "yes",
    brand_mentioned: "yes",
    explicitly_recommended: "no",
    constraints_match: "N/A",
    official_site_cited: "yes",
    third_party_cited: "no",
    expected_fact_slots: "3",
    correct_fact_slots: "2",
    correct_claims: "4",
    incorrect_claims: "1",
    unverifiable_claims: "0",
    answer_evidence_path: "answers/0001.json",
    ...overrides,
  });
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

describe("runs CSV contract", () => {
  it("matches the 30-column template and preserves BOM/CRLF, multiline prompts, and extra columns", async () => {
    const templateHeader = (await readFile(TEMPLATE_CSV_PATH, "utf8")).trim().split(",");
    assert.deepEqual(RUN_COLUMNS, templateHeader);

    const exactMultilinePrompt =
      '  Compare "Acme, Inc." plans:\n- Starter\n- Enterprise  ';
    const baseRow = makePlanRow({
      prompt_text: exactMultilinePrompt,
      run_status: "not_run",
      expected_fact_slots: "2",
      custom_owner: "qa-team",
    });

    const serialized = serializeRuns([baseRow]);
    const headerEnd = serialized.indexOf("\n");
    const rawCsv = `\uFEFF${serialized.slice(0, headerEnd)}\r\n${serialized.slice(headerEnd + 1, -1)}\r\n`;
    const parsed = parseRuns(rawCsv, "plan");

    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].prompt_text, exactMultilinePrompt);
    assert.equal(parsed[0].custom_owner, "qa-team");
    assert.equal(parsed[0].expected_fact_slots, "2");

    // Original text and extension columns must remain identical after serialization and re-parsing
    const roundTrip = parseRuns(serializeRuns(parsed), "plan");
    assert.equal(roundTrip[0].prompt_text, exactMultilinePrompt);
    assert.equal(roundTrip[0].custom_owner, "qa-team");
  });

  it("rejects malformed CSV, duplicate/missing headers, empty data, duplicate run_id, inconsistent prompt metadata, and recycled plan rows", () => {
    // Empty input and header-only input
    assert.throws(() => parseRuns("", "plan"), UsageError);
    assert.throws(() => parseRuns("\uFEFF   \r\n", "plan"), UsageError);
    assert.throws(() => parseRuns(`${RUN_COLUMNS.join(",")}\n`, "plan"), UsageError);

    // Malformed quotes and column count mismatch
    assert.throws(() => parseRuns(`${RUN_COLUMNS.join(",")}\n"unclosed`, "plan"), UsageError);
    assert.throws(() => parseRuns(`${RUN_COLUMNS.join(",")}\na,b,c\n`, "plan"), UsageError);

    // Duplicate headers and missing standard columns
    const dupHeaderCsv = `${RUN_COLUMNS.join(",")},run_id\n${RUN_COLUMNS.map(() => "x").join(",")},y\n`;
    assert.throws(() => parseRuns(dupHeaderCsv, "plan"), UsageError);
    const colsWithoutNotes = RUN_COLUMNS.filter((col) => col !== "review_notes");
    const planSample = makePlanRow();
    const missingColCsv = `${colsWithoutNotes.join(",")}\n${colsWithoutNotes.map((col) => planSample[col]).join(",")}\n`;
    assert.throws(() => parseRuns(missingColCsv, "plan"), /missing required column/i);

    // Duplicate run_id
    assert.throws(
      () =>
        parseRuns(
          serializeRuns([makePlanRow({ run_id: "dup-1" }), makePlanRow({ run_id: "dup-1" })]),
          "plan"
        ),
      UsageError
    );

    // Mismatched prompt_text or prompt_type for the same campaign_id + prompt_set_version + prompt_id
    assert.throws(
      () =>
        parseRuns(
          serializeRuns([
            makePlanRow({ run_id: "r1", prompt_text: "Prompt A" }),
            makePlanRow({ run_id: "r2", prompt_text: "Prompt B" }),
          ]),
          "plan"
        ),
      UsageError
    );
    assert.throws(
      () =>
        parseRuns(
          serializeRuns([
            makePlanRow({ run_id: "r1", prompt_type: "brand" }),
            makePlanRow({ run_id: "r2", prompt_type: "discovery" }),
          ]),
          "plan"
        ),
      UsageError
    );

    // Different prompt_set_version allows updating the prompt under the same prompt_id
    const multiVersion = parseRuns(
      serializeRuns([
        makePlanRow({ run_id: "r1", prompt_set_version: "v1", prompt_text: "Old text" }),
        makePlanRow({ run_id: "r2", prompt_set_version: "v2", prompt_text: "New text" }),
      ]),
      "plan"
    );
    assert.equal(multiVersion.length, 2);

    // Invalid prompt_type and missing required columns
    assert.throws(
      () => parseRuns(serializeRuns([makePlanRow({ prompt_type: "other" })]), "plan"),
      UsageError
    );
    assert.throws(
      () => parseRuns(serializeRuns([makePlanRow({ model: "" })]), "plan"),
      UsageError
    );

    // Plan table rejects reusing existing execution status, timestamps, evidence, or review annotations
    const recycledCases = [
      { run_status: "valid" },
      { run_status: "error" },
      { run_at: "2026-12-13T00:00:00.000Z" },
      { answer_evidence_path: "answers/0001.json" },
      { citation_urls: "https://acme.example" },
      { brand_mentioned: "yes" },
      { explicitly_recommended: "no" },
      { correct_fact_slots: "1" },
      { correct_claims: "1" },
      { review_notes: "old note" },
    ];
    for (const override of recycledCases) {
      assert.throws(
        () => parseRuns(serializeRuns([makePlanRow(override)]), "plan"),
        UsageError
      );
    }
  });

  it("validates reviewed rows, recommendation logic, fact slot pairs, and claims triples", () => {
    const validMixed = parseRuns(
      serializeRuns([
        makeReviewedRow({
          run_id: "r1",
          explicitly_recommended: "yes",
          brand_mentioned: "yes",
          constraints_match: "yes",
        }),
        makeReviewedRow({
          run_id: "r2",
          expected_fact_slots: "N/A",
          correct_fact_slots: "N/A",
          correct_claims: "",
          incorrect_claims: "",
          unverifiable_claims: "",
        }),
        makePlanRow({
          run_id: "r3",
          run_status: "error",
          review_notes: "HTTP 500 error",
        }),
        makePlanRow({
          run_id: "r4",
          run_status: "incomparable",
          new_session: "no",
        }),
      ]),
      "reviewed"
    );
    assert.equal(validMixed.length, 4);

    const invalidReviewedCases = [
      // Empty or invalid status
      makeReviewedRow({ run_status: "" }),
      makeReviewedRow({ run_status: "done" }),
      // valid row missing manual labels
      makeReviewedRow({ brand_mentioned: "" }),
      makeReviewedRow({ official_site_cited: "N/A" }),
      makeReviewedRow({ explicitly_recommended: "" }),
      makeReviewedRow({ constraints_match: "" }),
      // Explicit recommendation requires mentioning the brand and non-N/A constraints
      makeReviewedRow({
        brand_mentioned: "no",
        explicitly_recommended: "yes",
        constraints_match: "yes",
      }),
      makeReviewedRow({
        brand_mentioned: "yes",
        explicitly_recommended: "yes",
        constraints_match: "N/A",
      }),
      // Counts must be non-negative integers, slots must be paired, and correct <= expected
      makeReviewedRow({ expected_fact_slots: "-1", correct_fact_slots: "0" }),
      makeReviewedRow({ expected_fact_slots: "2.5", correct_fact_slots: "1" }),
      makeReviewedRow({ expected_fact_slots: "2", correct_fact_slots: "3" }),
      makeReviewedRow({ expected_fact_slots: "2", correct_fact_slots: "" }),
      makeReviewedRow({ expected_fact_slots: "", correct_fact_slots: "1" }),
      // All three claims fields must be either all present or all omitted
      makeReviewedRow({
        correct_claims: "1",
        incorrect_claims: "",
        unverifiable_claims: "",
      }),
      makeReviewedRow({
        correct_claims: "1",
        incorrect_claims: "0",
        unverifiable_claims: "N/A",
      }),
    ];

    for (const badRow of invalidReviewedCases) {
      assert.throws(() => parseRuns(serializeRuns([badRow]), "reviewed"), UsageError);
    }
  });
});

describe("collectRuns", () => {
  it("runs sequentially with exact payload, persists runs.csv incrementally, writes safe answer files, and leaves review labels blank", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-collect-ok-"));
    const outDir = path.join(tmpDir, "run-output");
    const secretKey = "sk-test-secret-do-not-leak";
    const multilinePrompt = 'Line 1: "Acme"\nLine 2: pricing, limits  ';
    let inFlight = 0;
    let maxInFlight = 0;
    let midRunCsvSnapshot = "";

    const server = await startMockServer(async (req, res, record) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);

      try {
        assert.equal(req.method, "POST");
        assert.equal(req.url, "/v1/chat/completions");
        assert.equal(req.headers.authorization, `Bearer ${secretKey}`);

        const payload = JSON.parse(record.body);
        assert.deepEqual(Object.keys(payload).sort(), ["messages", "model"]);
        assert.equal(payload.messages.length, 1);
        assert.equal(payload.messages[0].role, "user");

        if (server.requests.length === 1) {
          assert.equal(payload.model, "model-a");
          assert.equal(payload.messages[0].content, multilinePrompt);
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              model: "model-a-2026-01",
              choices: [
                {
                  index: 0,
                  finish_reason: "stop",
                  message: {
                    role: "assistant",
                    content: "Acme offers Starter and Pro tiers.",
                    annotations: [
                      {
                        type: "url_citation",
                        url_citation: { url: "https://acme.example/pricing" },
                      },
                    ],
                  },
                },
              ],
              citations: ["https://acme.example/pricing"],
            })
          );
          return;
        }

        // When the 2nd request starts, the 1st result must already be incrementally flushed and the 2nd must still be not_run
        midRunCsvSnapshot = await readFile(path.join(outDir, "runs.csv"), "utf8");
        assert.equal(payload.model, "model-b");
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "Second answer without provider model.",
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
        makePlanRow({
          run_id: "../unsafe/run/1",
          prompt_id: "p-multi",
          prompt_text: multilinePrompt,
          model: "model-a",
          expected_fact_slots: "2",
          extra_col: "keep-me",
        }),
        makePlanRow({
          run_id: "run-002",
          prompt_id: "p-002",
          prompt_text: "Second prompt",
          model: "model-b",
          run_status: "not_run",
          extra_col: "keep-me-2",
        }),
      ]);

      const summary = await collectRuns(planCsv, {
        endpoint: server.endpoint,
        outputDir: outDir,
        apiKey: secretKey,
      });

      assert.deepEqual(summary, { total: 2, succeeded: 2, failed: 0 });
      assert.equal(maxInFlight, 1);
      assert.equal(server.requests.length, 2);

      // Verify the intermediate incremental snapshot records row 1 as valid and row 2 as not_run
      assert.match(midRunCsvSnapshot, /answers\/0001\.json/);
      assert.match(midRunCsvSnapshot, /,not_run,/);

      const finalCsv = await readFile(path.join(outDir, "runs.csv"), "utf8");
      assert.equal(finalCsv.includes(secretKey), false);
      assert.match(finalCsv, /keep-me/);
      assert.match(finalCsv, /keep-me-2/);

      // reviewed mode must reject before manual review (all labels empty)
      assert.throws(() => parseRuns(finalCsv, "reviewed"), UsageError);

      // Use safe numeric filenames unaffected by "../" path traversal in run_id
      const answerFiles = (await readdir(path.join(outDir, "answers"))).sort();
      assert.deepEqual(answerFiles, ["0001.json", "0002.json"]);

      const ans1Raw = await readFile(path.join(outDir, "answers/0001.json"), "utf8");
      assert.equal(ans1Raw.includes(secretKey), false);
      const ans1 = JSON.parse(ans1Raw);
      assert.equal(ans1.run_id, "../unsafe/run/1");
      assert.equal(ans1.prompt_id, "p-multi");
      assert.equal(ans1.model, "model-a");
      assert.equal(ans1.provider_model, "model-a-2026-01");
      assert.equal(ans1.answer, "Acme offers Starter and Pro tiers.");
      assert.deepEqual(ans1.citations, ["https://acme.example/pricing"]);
      assert.equal(Array.isArray(ans1.annotations), true);
      assert.ok(Date.parse(ans1.timestamp) > 0);

      const ans2 = JSON.parse(await readFile(path.join(outDir, "answers/0002.json"), "utf8"));
      assert.equal("provider_model" in ans2, false);
      assert.equal(ans2.answer, "Second answer without provider model.");

      // Verify Authorization header is not sent when apiKey is omitted
      const noAuthDir = path.join(tmpDir, "no-auth-out");
      const noAuthServer = await startMockServer((req, res) => {
        assert.equal(req.headers.authorization, undefined);
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [{ finish_reason: "stop", message: { role: "assistant", content: "OK" } }],
          })
        );
      });
      try {
        const resNoAuth = await collectRuns(serializeRuns([makePlanRow()]), {
          endpoint: noAuthServer.endpoint,
          outputDir: noAuthDir,
        });
        assert.deepEqual(resNoAuth, { total: 1, succeeded: 1, failed: 0 });
      } finally {
        await noAuthServer.close();
      }
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("isolates HTTP, redirect, truncation, streaming, oversized, and timeout failures with zero retries and no leaked secrets or untrusted text", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-collect-err-"));
    const outDir = path.join(tmpDir, "err-output");
    const secretKey = "sk-super-secret-leak-check";
    const untrustedText = "UNTRUSTED_MODEL_PAYLOAD_NEVER_IN_CSV";
    let redirectTargetHits = 0;

    const server = await startMockServer((req, res, record) => {
      if (req.url === "/redirected") {
        redirectTargetHits++;
        res.writeHead(200, { "content-type": "application/json" });
        res.end("{}");
        return;
      }

      const payload = JSON.parse(record.body);
      const prompt = payload.messages[0].content;

      if (prompt === "case-500") {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: `echo ${secretKey} ${untrustedText}` }));
        return;
      }
      if (prompt === "case-redirect") {
        res.writeHead(302, { location: "/redirected" });
        res.end(`redirecting ${secretKey}`);
        return;
      }
      if (prompt === "case-truncated") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            choices: [
              {
                finish_reason: "length",
                message: { role: "assistant", content: untrustedText },
              },
            ],
          })
        );
        return;
      }
      if (prompt === "case-sse") {
        res.writeHead(200, { "content-type": "text/event-stream" });
        res.end(`data: ${untrustedText}\n\n`);
        return;
      }
      if (prompt === "case-error-json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: { message: `${secretKey} ${untrustedText}` } }));
        return;
      }
      if (prompt === "case-oversized") {
        res.writeHead(200, { "content-type": "application/json" });
        const big = "x".repeat(2 * 1024 * 1024 + 512);
        res.end(JSON.stringify({ choices: [{ message: { content: big } }] }));
        return;
      }
      if (prompt === "case-timeout") {
        const timer = setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "content-type": "application/json" });
            res.end(
              JSON.stringify({
                choices: [{ finish_reason: "stop", message: { content: "too late" } }],
              })
            );
          }
        }, 400);
        timer.unref();
        res.on("close", () => clearTimeout(timer));
        return;
      }

      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Recovered OK" } }],
        })
      );
    });

    try {
      const cases = [
        "case-500",
        "case-redirect",
        "case-truncated",
        "case-sse",
        "case-error-json",
        "case-oversized",
        "case-timeout",
        "case-ok",
      ];
      const planCsv = serializeRuns(
        cases.map((name, idx) =>
          makePlanRow({
            prompt_id: `p-${idx + 1}`,
            prompt_text: name,
            run_id: `run-${idx + 1}`,
          })
        )
      );

      const summary = await collectRuns(planCsv, {
        endpoint: server.endpoint,
        outputDir: outDir,
        apiKey: secretKey,
        timeoutMs: 120,
      });

      assert.deepEqual(summary, { total: 8, succeeded: 1, failed: 7 });
      // Issue exactly 1 request per item with zero retries and never follow redirects
      assert.equal(server.requests.length, 8);
      assert.equal(redirectTargetHits, 0);

      // Only the last successful row produces an answer evidence file
      const answerFiles = await readdir(path.join(outDir, "answers"));
      assert.deepEqual(answerFiles, ["0008.json"]);

      const runsCsv = await readFile(path.join(outDir, "runs.csv"), "utf8");
      assert.equal(runsCsv.includes(secretKey), false);
      assert.equal(runsCsv.includes(untrustedText), false);
      assert.match(runsCsv, /HTTP 500 error/);
      assert.match(runsCsv, /Redirect response rejected \(HTTP 302\)/);
      assert.match(runsCsv, /Response truncated \(finish_reason: length\)/);
      assert.match(runsCsv, /Streaming response not supported/);
      assert.match(runsCsv, /API returned an error payload/);
      assert.match(runsCsv, /Response body exceeded 2 MiB limit/);
      assert.match(runsCsv, /Request timed out/);
      assert.match(runsCsv, /answers\/0008\.json/);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("validates endpoint, plan, new_session, and refuses to overwrite existing outputDir before sending any request", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-collect-guard-"));
    const existingDir = path.join(tmpDir, "existing-dir");
    const existingFile = path.join(tmpDir, "existing-file");
    const sentinelFile = path.join(existingDir, "keep.txt");
    const unusedOutDir = path.join(tmpDir, "never-created");

    await mkdir(existingDir);
    await writeFile(sentinelFile, "do-not-touch", "utf8");
    await writeFile(existingFile, "file-not-dir", "utf8");

    const server = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    });

    try {
      const validPlan = serializeRuns([makePlanRow()]);

      // Invalid endpoints (non-HTTPS non-loopback, embedded credentials, query/fragment tokens) without leaking credentials
      const badEndpoints = [
        { url: "http://api.example.com/v1/chat/completions", secret: null },
        { url: "ftp://127.0.0.1/v1/chat/completions", secret: null },
        { url: "https://user:topsecretpass@api.example.com/v1/chat/completions", secret: "topsecretpass" },
        { url: "https://api.example.com/v1/chat/completions?api_key=querysecret", secret: "querysecret" },
        { url: "https://api.example.com/v1/chat/completions#token=fragsecret", secret: "fragsecret" },
      ];

      for (const item of badEndpoints) {
        await assert.rejects(
          () =>
            collectRuns(validPlan, {
              endpoint: item.url,
              outputDir: unusedOutDir,
            }),
          (err) => {
            assert.ok(err instanceof UsageError);
            if (item.secret !== null) {
              assert.equal(err.message.includes(item.secret), false);
            }
            return true;
          }
        );
      }

      // Plan validation failures (new_session not yes / corrupted CSV) fail before any request without creating directories
      const badSessionPlan = serializeRuns([makePlanRow({ new_session: "no" })]);
      await assert.rejects(
        () =>
          collectRuns(badSessionPlan, {
            endpoint: server.endpoint,
            outputDir: unusedOutDir,
          }),
        UsageError
      );
      await assert.rejects(
        () =>
          collectRuns("not,a,valid,csv\n1,2,3,4\n", {
            endpoint: server.endpoint,
            outputDir: unusedOutDir,
          }),
        UsageError
      );
      await assert.rejects(() => stat(unusedOutDir), { code: "ENOENT" });

      // Refuse to overwrite existing directories or files, leaving original contents intact
      await assert.rejects(
        () =>
          collectRuns(validPlan, {
            endpoint: server.endpoint,
            outputDir: existingDir,
          }),
        UsageError
      );
      assert.equal(await readFile(sentinelFile, "utf8"), "do-not-touch");

      await assert.rejects(
        () =>
          collectRuns(validPlan, {
            endpoint: server.endpoint,
            outputDir: existingFile,
          }),
        UsageError
      );
      assert.equal(await readFile(existingFile, "utf8"), "file-not-dir");

      // No HTTP requests may be issued during any of the preflight validation failures above
      assert.equal(server.requests.length, 0);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
