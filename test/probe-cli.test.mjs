import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { getHelpText, parseCliArgs } from "../dist/cli-args.js";
import { RUN_COLUMNS, serializeRuns } from "../dist/runs.js";
import { UsageError } from "../dist/types.js";
import { CLI_PATH } from "./helpers.mjs";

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

function runCliWithEnv(args, extraEnv = {}) {
  // Isolate host GEO_*_API_KEY environment variables to keep test results fully deterministic
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (key.startsWith("GEO_") && key.endsWith("_API_KEY")) {
      delete env[key];
    }
  }
  Object.assign(env, extraEnv);

  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [CLI_PATH, ...args],
      { encoding: "utf8", maxBuffer: 10 * 1024 * 1024, env },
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

async function startMockServer(handler, endpointPath = "/v1/chat/completions") {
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
    endpoint: `http://127.0.0.1:${addr.port}${endpointPath}`,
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

describe("probe CLI argument parsing and help", () => {
  it("parses valid probe flags with offline text default and supports --targets=, -f, --format, and --live", () => {
    assert.deepEqual(parseCliArgs(["probe", "--targets", "targets.json"]), {
      kind: "probe",
      targetsPath: "targets.json",
      live: false,
      format: "text",
    });

    assert.deepEqual(parseCliArgs(["probe", "--targets=targets.json"]), {
      kind: "probe",
      targetsPath: "targets.json",
      live: false,
      format: "text",
    });

    assert.deepEqual(
      parseCliArgs(["probe", "--targets", "targets.json", "--live"]),
      {
        kind: "probe",
        targetsPath: "targets.json",
        live: true,
        format: "text",
      }
    );

    assert.deepEqual(
      parseCliArgs(["probe", "--targets=targets.json", "-f", "json"]),
      {
        kind: "probe",
        targetsPath: "targets.json",
        live: false,
        format: "json",
      }
    );

    assert.deepEqual(
      parseCliArgs(["probe", "--live", "--format=json", "--targets", "targets.json"]),
      {
        kind: "probe",
        targetsPath: "targets.json",
        live: true,
        format: "json",
      }
    );

    assert.deepEqual(
      parseCliArgs(["probe", "-f", "text", "--targets", "targets.json"]),
      {
        kind: "probe",
        targetsPath: "targets.json",
        live: false,
        format: "text",
      }
    );

    assert.deepEqual(parseCliArgs(["probe", "--help"]), { kind: "help" });
  });

  it("rejects wrong flags, positional arguments, --output, html format, and --live on other commands", () => {
    const invalidCases = [
      ["probe"],
      ["probe", "--live"],
      ["probe", "plan.csv", "--targets", "targets.json"],
      ["probe", "--targets", "targets.json", "extra.csv"],
      ["probe", "--targets", "targets.json", "-f", "html"],
      ["probe", "--targets", "targets.json", "--format", "html"],
      ["probe", "--targets", "targets.json", "--format=html"],
      ["probe", "--targets", "targets.json", "--format", "xml"],
      ["probe", "--targets", "targets.json", "-f"],
      ["probe", "--targets", "targets.json", "-f", "--live"],
      ["probe", "--targets", "targets.json", "-o", "out.json"],
      ["probe", "--targets", "targets.json", "--output", "out.json"],
      ["probe", "--targets", "targets.json", "--output=out.json"],
      ["probe", "--targets", "targets.json", "--dry-run"],
      ["probe", "--targets", "targets.json", "--endpoint", "https://example.com/v1"],
      ["probe", "--targets", "targets.json", "--concurrency", "2"],
      ["probe", "--targets", "targets.json", "--wait-ms", "500"],
      ["probe", "--targets", "targets.json", "--browser-path", "/usr/bin/chromium"],
      ["probe", "--targets", "targets.json", "--baseline", "before.csv"],
      ["probe", "--targets", "targets.json", "--live=true"],
      ["probe", "--targets", "targets.json", "--unknown"],
      ["probe", "--targets"],
      ["probe", "--targets="],
      ["probe", "--targets=   "],
      ["probe", "--targets", "--live"],
      // --live is restricted to probe only
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--live"],
      ["collect", "plan.csv", "--endpoint", "https://example.com/v1", "-o", "out", "--live"],
      ["audit", "https://example.com/", "--live"],
    ];

    for (const args of invalidCases) {
      assert.throws(
        () => parseCliArgs(args),
        UsageError,
        `Expected UsageError for args: ${JSON.stringify(args)}`
      );
    }
  });

  it("preserves all legacy commands and help documentation", () => {
    const help = getHelpText();
    assert.match(help, /geo-evidence audit <url>/);
    assert.match(help, /geo-evidence batch <urls\.txt>/);
    assert.match(help, /geo-evidence diff <before\.json> <after\.json>/);
    assert.match(help, /geo-evidence render <url>/);
    assert.match(help, /geo-evidence collect <plan\.csv>/);
    assert.match(help, /geo-evidence matrix <plan\.csv>/);
    assert.match(help, /geo-evidence probe --targets <targets\.json>/);
    assert.match(help, /geo-evidence measure <reviewed\.csv>/);
    assert.match(help, /geo-evidence trend <oldest\.csv>/);
    assert.match(help, /--live/);

    assert.equal(parseCliArgs(["audit", "https://example.com/"]).kind, "audit");
    assert.equal(parseCliArgs(["batch", "urls.txt"]).kind, "batch");
    assert.equal(parseCliArgs(["diff", "a.json", "b.json"]).kind, "diff");
    assert.equal(parseCliArgs(["render", "https://example.com/"]).kind, "render");
    assert.equal(
      parseCliArgs([
        "collect",
        "plan.csv",
        "--endpoint",
        "https://example.com/v1/chat/completions",
        "-o",
        "out-dir",
      ]).kind,
      "collect"
    );
    assert.deepEqual(
      parseCliArgs(["matrix", "plan.csv", "--targets", "targets.json", "--dry-run"]),
      {
        kind: "matrix",
        planPath: "plan.csv",
        targetsPath: "targets.json",
        outputDir: null,
        dryRun: true,
      }
    );
    assert.equal(parseCliArgs(["measure", "reviewed.csv"]).kind, "measure");
    assert.equal(parseCliArgs(["trend", "r1.csv", "r2.csv"]).kind, "trend");
  });
});

describe("probe CLI execution", () => {
  it("exits 2 on CLI misuse and 1 on missing or invalid targets files", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-probe-err-"));
    try {
      const misuseCases = [
        ["probe"],
        ["probe", "plan.csv", "--targets", "targets.json"],
        ["probe", "--targets", "targets.json", "-f", "html"],
        ["probe", "--targets", "targets.json", "-o", "out.json"],
        ["probe", "--targets", "targets.json", "--dry-run"],
      ];
      for (const args of misuseCases) {
        const res = await runCliWithEnv(args);
        assert.equal(res.code, 2, `Expected code 2 for ${JSON.stringify(args)}, got ${res.code}`);
        assert.match(res.stderr, /Usage error:/);
      }

      // Missing file -> code 1
      const missingRes = await runCliWithEnv([
        "probe",
        "--targets",
        path.join(tmpDir, "missing.json"),
      ]);
      assert.equal(missingRes.code, 1);

      // Invalid JSON -> code 1
      const badJsonPath = path.join(tmpDir, "bad.json");
      await writeFile(badJsonPath, '{"broken": true', "utf8");
      const badJsonRes = await runCliWithEnv(["probe", "--targets", badJsonPath]);
      assert.equal(badJsonRes.code, 1);

      // Invalid provider -> code 1
      const badProviderPath = path.join(tmpDir, "bad-provider.json");
      await writeFile(
        badProviderPath,
        JSON.stringify([
          {
            platform: "custom",
            model: "m1",
            provider: "not-a-provider",
            search: false,
            endpoint: "https://api.example.com/v1/chat/completions",
          },
        ]),
        "utf8"
      );
      const badProviderRes = await runCliWithEnv(["probe", "--targets", badProviderPath]);
      assert.equal(badProviderRes.code, 1);

      // Generic chat has no search tool. Kimi search uses Responses.
      for (const provider of ["chat", "kimi"]) {
        const badSearchPath = path.join(tmpDir, `bad-search-${provider}.json`);
        await writeFile(
          badSearchPath,
          JSON.stringify([
            {
              platform: provider,
              model: "m1",
              provider,
              search: true,
              endpoint: "https://api.example.com/v1/chat/completions",
            },
          ]),
          "utf8"
        );
        const badSearchRes = await runCliWithEnv(["probe", "--targets", badSearchPath]);
        assert.equal(badSearchRes.code, 1);
      }
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("runs offline checks by default with zero network calls and exits 1 when a key is missing", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-probe-offline-"));
    const secretKey = "sk-offline-probe-secret-value";
    const server = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    }, "/v1/responses");

    try {
      const targetsPath = path.join(tmpDir, "targets.json");
      await writeFile(
        targetsPath,
        JSON.stringify([
          {
            platform: "openai",
            model: "gpt-4o",
            provider: "openai",
            search: true,
            endpoint: server.endpoint,
            keyEnv: "GEO_PROBE_OPENAI_API_KEY",
          },
          {
            platform: "local-chat",
            model: "chat-local",
            provider: "chat",
            search: false,
            endpoint: server.endpoint,
          },
        ]),
        "utf8"
      );

      // All keys ready or no key needed: offline mode returns 0, never sends requests, and never leaks URLs or keys
      const okText = await runCliWithEnv(["probe", "--targets", targetsPath], {
        GEO_PROBE_OPENAI_API_KEY: secretKey,
      });
      assert.equal(okText.code, 0);
      assert.equal(server.requests.length, 0);
      assert.match(okText.stdout, /Probe \(offline\): 2 target\(s\)/);
      assert.match(okText.stdout, /openai \/ gpt-4o \[provider=openai\]/);
      assert.match(okText.stdout, /status=offline/);
      assert.match(okText.stdout, /key=ready/);
      assert.match(okText.stdout, /key=none/);
      assert.match(okText.stdout, /search requested=on observed=unknown/);
      assert.match(okText.stdout, /search requested=off observed=unknown/);
      assert.match(okText.stdout, /citations=0/);
      assert.match(okText.stdout, /no network requests/i);
      assert.match(okText.stdout, /--live/);
      assert.match(okText.stdout, /billable/i);
      assert.match(okText.stdout, /consumer product behavior/i);
      for (const secret of [secretKey, server.endpoint, server.baseUrl]) {
        assert.equal(okText.stdout.includes(secret), false);
        assert.equal(okText.stderr.includes(secret), false);
      }

      // JSON mode outputs a raw array
      const okJson = await runCliWithEnv([
        "probe",
        `--targets=${targetsPath}`,
        "-f",
        "json",
      ], {
        GEO_PROBE_OPENAI_API_KEY: secretKey,
      });
      assert.equal(okJson.code, 0);
      assert.equal(server.requests.length, 0);
      const parsedOk = JSON.parse(okJson.stdout);
      assert.equal(Array.isArray(parsedOk), true);
      assert.equal(parsedOk.length, 2);
      assert.deepEqual(parsedOk[0], {
        platform: "openai",
        model: "gpt-4o",
        provider: "openai",
        search: true,
        keyStatus: "ready",
        status: "offline",
        searchTriggered: "unknown",
        citations: 0,
      });
      assert.deepEqual(parsedOk[1], {
        platform: "local-chat",
        model: "chat-local",
        provider: "chat",
        search: false,
        keyStatus: "none",
        status: "offline",
        searchTriggered: "unknown",
        citations: 0,
      });

      // Missing key: still outputs the full report, then exits with code 1
      const missingText = await runCliWithEnv(["probe", "--targets", targetsPath]);
      assert.equal(missingText.code, 1);
      assert.equal(server.requests.length, 0);
      assert.match(missingText.stdout, /key=missing/);
      assert.match(missingText.stdout, /key=none/);
      assert.match(missingText.stderr, /1 of 2 target\(s\)/);

      const missingJson = await runCliWithEnv([
        "probe",
        "--targets",
        targetsPath,
        "--format=json",
      ]);
      assert.equal(missingJson.code, 1);
      assert.equal(server.requests.length, 0);
      const parsedMissing = JSON.parse(missingJson.stdout);
      assert.equal(Array.isArray(parsedMissing), true);
      assert.equal(parsedMissing.length, 2);
      assert.equal(parsedMissing[0].keyStatus, "missing");
      assert.ok(
        parsedMissing[0].status === "offline" || parsedMissing[0].status === "skipped"
      );
      assert.equal(parsedMissing[1].keyStatus, "none");
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("runs --live with mixed ok, error, and skipped statuses, exiting 1 after report without leaking secrets or answers", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-probe-live-"));
    const okKey = "sk-live-probe-ok-secret";
    const answerSentinel = "LIVE_PROBE_PRIVATE_ANSWER_DO_NOT_LEAK";
    const untrustedErrBody = "UNTRUSTED_SERVER_ERROR_BODY_DO_NOT_LEAK";

    const okServer = await startMockServer((req, res) => {
      assert.equal(req.headers.authorization, `Bearer ${okKey}`);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          model: "chat-ok-v1",
          choices: [
            {
              finish_reason: "stop",
              message: { role: "assistant", content: answerSentinel },
            },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
        })
      );
    });

    const errServer = await startMockServer((_req, res) => {
      res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: `${okKey} ${untrustedErrBody}` }));
    });

    const skipServer = await startMockServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end("{}");
    }, "/v1/responses");

    try {
      // All-success scenario -> exit 0
      const allOkTargets = path.join(tmpDir, "all-ok.json");
      await writeFile(
        allOkTargets,
        JSON.stringify([
          {
            platform: "ok-chat",
            model: "chat-ok",
            provider: "chat",
            search: false,
            endpoint: okServer.endpoint,
            keyEnv: "GEO_PROBE_OK_API_KEY",
          },
        ]),
        "utf8"
      );

      const allOkRes = await runCliWithEnv(
        ["probe", "--targets", allOkTargets, "--live"],
        { GEO_PROBE_OK_API_KEY: okKey }
      );
      assert.equal(allOkRes.code, 0);
      assert.equal(okServer.requests.length, 1);
      assert.match(allOkRes.stdout, /Probe \(live\): 1 target\(s\)/);
      assert.match(allOkRes.stdout, /ok-chat \/ chat-ok \[provider=chat\]/);
      assert.match(allOkRes.stdout, /status=ok/);
      assert.match(allOkRes.stdout, /key=ready/);
      assert.match(allOkRes.stdout, /citations=\d+/);
      assert.match(allOkRes.stdout, /billable/i);
      assert.match(allOkRes.stdout, /consumer product behavior/i);
      for (const secret of [okKey, answerSentinel, okServer.endpoint, okServer.baseUrl]) {
        assert.equal(allOkRes.stdout.includes(secret), false);
        assert.equal(allOkRes.stderr.includes(secret), false);
      }

      // Mixed statuses (ok + error + skipped) -> output full report first, then exit 1
      const mixedTargets = path.join(tmpDir, "mixed.json");
      await writeFile(
        mixedTargets,
        JSON.stringify([
          {
            platform: "ok-chat",
            model: "chat-ok",
            provider: "chat",
            search: false,
            endpoint: okServer.endpoint,
            keyEnv: "GEO_PROBE_OK_API_KEY",
          },
          {
            platform: "err-chat",
            model: "chat-err",
            provider: "chat",
            search: false,
            endpoint: errServer.endpoint,
          },
          {
            platform: "skip-openai",
            model: "gpt-4o",
            provider: "openai",
            search: true,
            endpoint: skipServer.endpoint,
            keyEnv: "GEO_PROBE_SKIP_API_KEY",
          },
        ]),
        "utf8"
      );

      const mixedJsonRes = await runCliWithEnv(
        ["probe", "--targets", mixedTargets, "--live", "-f", "json"],
        { GEO_PROBE_OK_API_KEY: okKey }
      );
      assert.equal(mixedJsonRes.code, 1);
      assert.equal(okServer.requests.length, 2);
      assert.equal(errServer.requests.length, 1);
      assert.equal(skipServer.requests.length, 0);

      const items = JSON.parse(mixedJsonRes.stdout);
      assert.equal(Array.isArray(items), true);
      assert.equal(items.length, 3);
      assert.deepEqual(
        items.map((item) => item.status),
        ["ok", "error", "skipped"]
      );
      assert.deepEqual(
        items.map((item) => item.keyStatus),
        ["ready", "none", "missing"]
      );
      assert.equal(typeof items[1].error, "string");
      assert.ok(items[1].error.length > 0);
      assert.match(mixedJsonRes.stderr, /2 of 3 target\(s\)/);

      const mixedTextRes = await runCliWithEnv(
        ["probe", "--targets", mixedTargets, "--live"],
        { GEO_PROBE_OK_API_KEY: okKey }
      );
      assert.equal(mixedTextRes.code, 1);
      assert.equal(skipServer.requests.length, 0);
      assert.match(mixedTextRes.stdout, /ok-chat \/ chat-ok \[provider=chat\]: status=ok, key=ready/);
      assert.match(mixedTextRes.stdout, /err-chat \/ chat-err \[provider=chat\]: status=error, key=none/);
      assert.match(mixedTextRes.stdout, /error=/);
      assert.match(mixedTextRes.stdout, /skip-openai \/ gpt-4o \[provider=openai\]: status=skipped, key=missing/);

      for (const secret of [
        okKey,
        answerSentinel,
        untrustedErrBody,
        okServer.endpoint,
        errServer.endpoint,
        skipServer.endpoint,
      ]) {
        assert.equal(mixedJsonRes.stdout.includes(secret), false);
        assert.equal(mixedJsonRes.stderr.includes(secret), false);
        assert.equal(mixedTextRes.stdout.includes(secret), false);
        assert.equal(mixedTextRes.stderr.includes(secret), false);
      }
    } finally {
      await okServer.close();
      await errServer.close();
      await skipServer.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("matrix CLI dry-run provider preview and usage output", () => {
  it("shows provider and search mode in --dry-run only when explicitly configured", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-dry-"));
    try {
      const planPath = path.join(tmpDir, "plan.csv");
      await writeFile(
        planPath,
        serializeRuns([
          makeMatrixPlanRow({ run_id: "r1", prompt_id: "p1" }),
          makeMatrixPlanRow({ run_id: "r2", prompt_id: "p2" }),
        ]),
        "utf8"
      );

      // Legacy-only target: output matches v0.5 exactly without provider/search labels
      const legacyTargetsPath = path.join(tmpDir, "legacy-targets.json");
      await writeFile(
        legacyTargetsPath,
        JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1/chat/completions",
          },
        ]),
        "utf8"
      );
      const legacyRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        legacyTargetsPath,
        "--dry-run",
      ]);
      assert.equal(legacyRes.code, 0);
      assert.match(legacyRes.stdout, /  - alpha \/ model-a: 2 request\(s\)/);
      assert.equal(legacyRes.stdout.includes("provider="), false);
      assert.equal(legacyRes.stdout.includes("search="), false);

      // Mixed legacy + explicit provider targets
      const mixedTargetsPath = path.join(tmpDir, "mixed-targets.json");
      await writeFile(
        mixedTargetsPath,
        JSON.stringify([
          {
            platform: "alpha",
            model: "model-a",
            endpoint: "https://alpha.example/v1/chat/completions",
          },
          {
            platform: "openai",
            model: "gpt-4o",
            provider: "openai",
            search: true,
            endpoint: "https://api.openai.com/v1/responses",
            keyEnv: "GEO_OPENAI_API_KEY",
          },
          {
            platform: "gemini",
            model: "gemini-2.5-flash",
            provider: "gemini",
            search: false,
            endpoint:
              "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
            keyEnv: "GEO_GEMINI_API_KEY",
          },
        ]),
        "utf8"
      );
      const mixedRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        mixedTargetsPath,
        "--dry-run",
      ]);
      assert.equal(mixedRes.code, 0);
      assert.match(mixedRes.stdout, /  - alpha \/ model-a: 2 request\(s\)/);
      assert.match(
        mixedRes.stdout,
        /  - openai \/ gpt-4o \[provider=openai, search=on\]: 2 request\(s\)/
      );
      assert.match(
        mixedRes.stdout,
        /  - gemini \/ gemini-2\.5-flash \[provider=gemini, search=off\]: 2 request\(s\)/
      );
      assert.equal(mixedRes.stdout.includes("api.openai.com"), false);
      assert.equal(mixedRes.stdout.includes("generativelanguage.googleapis.com"), false);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("prints usage counts, coverage, and USD estimate labels for explicit providers while preserving legacy output and avoiding fake zeros", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-usage-"));

    const usageServer = await startMockServer((_req, res, record) => {
      const payload = JSON.parse(record.body);
      if (payload.model === "chat-priced") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: "chat-priced",
            choices: [
              { finish_reason: "stop", message: { role: "assistant", content: "Priced ok" } },
            ],
            usage: { prompt_tokens: 1000, completion_tokens: 500, total_tokens: 1500 },
          })
        );
        return;
      }
      if (payload.model === "chat-unpriced") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: "chat-unpriced",
            choices: [
              { finish_reason: "stop", message: { role: "assistant", content: "Unpriced ok" } },
            ],
            usage: { prompt_tokens: 2000, completion_tokens: 1000, total_tokens: 3000 },
          })
        );
        return;
      }
      if (payload.model === "chat-no-usage") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(
          JSON.stringify({
            model: "chat-no-usage",
            choices: [
              { finish_reason: "stop", message: { role: "assistant", content: "No usage ok" } },
            ],
          })
        );
        return;
      }
      if (payload.model === "chat-fail") {
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "fail" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ finish_reason: "stop", message: { role: "assistant", content: "Legacy ok" } }],
        })
      );
    });

    try {
      const planPath = path.join(tmpDir, "plan.csv");
      await writeFile(planPath, serializeRuns([makeMatrixPlanRow()]), "utf8");

      // 1. Legacy target (no explicit provider configured): omit Usage / Estimated USD
      const legacyTargetsPath = path.join(tmpDir, "legacy.json");
      await writeFile(
        legacyTargetsPath,
        JSON.stringify([
          {
            platform: "legacy-plat",
            model: "legacy-model",
            endpoint: usageServer.endpoint,
          },
        ]),
        "utf8"
      );
      const legacyRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        legacyTargetsPath,
        "-o",
        path.join(tmpDir, "out-legacy"),
      ]);
      assert.equal(legacyRes.code, 0);
      assert.match(legacyRes.stdout, /Collected 1 run\(s\): 1 succeeded, 0 failed\./);
      assert.equal(legacyRes.stdout.includes("Usage:"), false);
      assert.equal(legacyRes.stdout.includes("Estimated USD:"), false);

      // 2. Explicit provider with partial pricing (2/2 report tokens, 1/2 has pricing)
      const partialPriceTargetsPath = path.join(tmpDir, "partial-price.json");
      await writeFile(
        partialPriceTargetsPath,
        JSON.stringify([
          {
            platform: "chat-a",
            model: "chat-priced",
            provider: "chat",
            search: false,
            endpoint: usageServer.endpoint,
            inputUsdPerMillion: 1,
            outputUsdPerMillion: 2,
          },
          {
            platform: "chat-b",
            model: "chat-unpriced",
            provider: "chat",
            search: false,
            endpoint: usageServer.endpoint,
          },
        ]),
        "utf8"
      );
      const partialPriceRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        partialPriceTargetsPath,
        "-o",
        path.join(tmpDir, "out-partial-price"),
      ]);
      assert.equal(partialPriceRes.code, 0);
      assert.match(
        partialPriceRes.stdout,
        /Usage: 3000 input, 1500 output tokens \(2\/2 runs reported\)\./
      );
      assert.match(
        partialPriceRes.stdout,
        /Estimated USD: \$0\.0020 \(partial, 1\/2 runs priced; excludes tools, not a bill\)\./
      );

      // 3. Explicit provider without server usage: never output fake 0 tokens or $0
      const noUsageTargetsPath = path.join(tmpDir, "no-usage.json");
      await writeFile(
        noUsageTargetsPath,
        JSON.stringify([
          {
            platform: "chat-c",
            model: "chat-no-usage",
            provider: "chat",
            search: false,
            endpoint: usageServer.endpoint,
          },
        ]),
        "utf8"
      );
      const noUsageRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        noUsageTargetsPath,
        "-o",
        path.join(tmpDir, "out-no-usage"),
      ]);
      assert.equal(noUsageRes.code, 0);
      assert.match(
        noUsageRes.stdout,
        /Usage: unavailable \(0\/1 runs reported token usage\)\./
      );
      assert.match(
        noUsageRes.stdout,
        /Estimated USD: unavailable \(0\/1 runs priced; excludes tools, not a bill\)\./
      );
      assert.equal(noUsageRes.stdout.includes("0 input"), false);
      assert.equal(noUsageRes.stdout.includes("0 output"), false);
      assert.equal(noUsageRes.stdout.includes("$0"), false);

      // 4. Partial failure with explicit provider: exit code 1 while marking both token and pricing as partial (1/2)
      const partialFailTargetsPath = path.join(tmpDir, "partial-fail.json");
      await writeFile(
        partialFailTargetsPath,
        JSON.stringify([
          {
            platform: "chat-a",
            model: "chat-priced",
            provider: "chat",
            search: false,
            endpoint: usageServer.endpoint,
            inputUsdPerMillion: 1,
            outputUsdPerMillion: 2,
          },
          {
            platform: "chat-err",
            model: "chat-fail",
            provider: "chat",
            search: false,
            endpoint: usageServer.endpoint,
          },
        ]),
        "utf8"
      );
      const partialFailRes = await runCliWithEnv([
        "matrix",
        planPath,
        "--targets",
        partialFailTargetsPath,
        "-o",
        path.join(tmpDir, "out-partial-fail"),
      ]);
      assert.equal(partialFailRes.code, 1);
      assert.match(partialFailRes.stdout, /Collected 2 run\(s\): 1 succeeded, 1 failed\./);
      assert.match(
        partialFailRes.stdout,
        /Usage: 1000 input, 500 output tokens \(partial, 1\/2 runs reported\)\./
      );
      assert.match(
        partialFailRes.stdout,
        /Estimated USD: \$0\.0020 \(partial, 1\/2 runs priced; excludes tools, not a bill\)\./
      );
    } finally {
      await usageServer.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
