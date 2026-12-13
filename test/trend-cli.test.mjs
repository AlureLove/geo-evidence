import assert from "node:assert/strict";
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { getHelpText, parseCliArgs } from "../dist/cli-args.js";
import { parseRuns, serializeRuns } from "../dist/runs.js";
import { runCli, startFixtureServer } from "./helpers.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = path.resolve(__dirname, "../examples/field-notes");
const EXAMPLE_PLAN_CSV = path.join(EXAMPLES_DIR, "plan.csv");
const EXAMPLE_BEFORE_CSV = path.join(EXAMPLES_DIR, "before.csv");
const EXAMPLE_AFTER_CSV = path.join(EXAMPLES_DIR, "after.csv");

describe("geo-evidence v0.5 CLI (matrix & trend)", () => {
  it("documents matrix and trend in --help while preserving existing commands", async () => {
    const helpRes = await runCli(["--help"]);
    assert.equal(helpRes.code, 0);
    assert.equal(helpRes.stdout, getHelpText());

    assert.match(helpRes.stdout, /geo-evidence audit <url>/);
    assert.match(helpRes.stdout, /geo-evidence batch <urls\.txt>/);
    assert.match(helpRes.stdout, /geo-evidence diff <before\.json> <after\.json>/);
    assert.match(helpRes.stdout, /geo-evidence render <url>/);
    assert.match(helpRes.stdout, /geo-evidence collect <plan\.csv>/);
    assert.match(
      helpRes.stdout,
      /geo-evidence matrix <plan\.csv> --targets <targets\.json>/
    );
    assert.match(helpRes.stdout, /geo-evidence measure <reviewed\.csv>/);
    assert.match(
      helpRes.stdout,
      /geo-evidence trend <oldest\.csv> <next\.csv> \[more\.csv \.\.\.\]/
    );
    assert.match(helpRes.stdout, /--targets/);
    assert.match(helpRes.stdout, /--dry-run/);
  });

  it("parses matrix and trend flags, preserves old parsed shapes, and rejects invalid or incompatible flags with exit 2", async () => {
    // 保留旧命令的解析对象结构
    assert.deepEqual(parseCliArgs(["audit", "https://example.com"]), {
      kind: "audit",
      url: "https://example.com/",
      format: "text",
      outputPath: null,
    });
    assert.deepEqual(
      parseCliArgs([
        "collect",
        "plan.csv",
        "--endpoint",
        "https://api.example.com/v1/chat/completions",
        "-o",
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
        "measure",
        "after.csv",
        "--baseline=before.csv",
        "-f",
        "json",
        "-o",
        "out.json",
      ]),
      {
        kind: "measure",
        reviewedPath: "after.csv",
        baselinePath: "before.csv",
        format: "json",
        outputPath: "out.json",
      }
    );

    // 新命令 matrix 解析（含 --targets=path、--output=path 与 --dry-run）
    assert.deepEqual(
      parseCliArgs([
        "matrix",
        "plan.csv",
        "--targets",
        "targets.json",
        "-o",
        "run-out",
      ]),
      {
        kind: "matrix",
        planPath: "plan.csv",
        targetsPath: "targets.json",
        outputDir: "run-out",
        dryRun: false,
      }
    );
    assert.deepEqual(
      parseCliArgs([
        "matrix",
        "plan.csv",
        "--targets=targets.json",
        "--output=run-out",
      ]),
      {
        kind: "matrix",
        planPath: "plan.csv",
        targetsPath: "targets.json",
        outputDir: "run-out",
        dryRun: false,
      }
    );
    assert.deepEqual(
      parseCliArgs([
        "matrix",
        "plan.csv",
        "--targets=targets.json",
        "--dry-run",
      ]),
      {
        kind: "matrix",
        planPath: "plan.csv",
        targetsPath: "targets.json",
        outputDir: null,
        dryRun: true,
      }
    );

    // 新命令 trend 解析（支持 2 个及以上 CSV 文件）
    assert.deepEqual(parseCliArgs(["trend", "r1.csv", "r2.csv"]), {
      kind: "trend",
      inputPaths: ["r1.csv", "r2.csv"],
      format: "text",
      outputPath: null,
    });
    assert.deepEqual(
      parseCliArgs([
        "trend",
        "r1.csv",
        "r2.csv",
        "r3.csv",
        "-f",
        "json",
        "-o",
        "trend.json",
      ]),
      {
        kind: "trend",
        inputPaths: ["r1.csv", "r2.csv", "r3.csv"],
        format: "json",
        outputPath: "trend.json",
      }
    );
    assert.deepEqual(
      parseCliArgs([
        "trend",
        "r1.csv",
        "r2.csv",
        "--format=html",
        "--output=trend.html",
      ]),
      {
        kind: "trend",
        inputPaths: ["r1.csv", "r2.csv"],
        format: "html",
        outputPath: "trend.html",
      }
    );

    const invalidCases = [
      // matrix 缺失必需参数或多余位置参数
      ["matrix"],
      ["matrix", "--targets", "targets.json", "--dry-run"],
      ["matrix", "plan.csv", "extra.csv", "--targets", "targets.json", "--dry-run"],
      ["matrix", "plan.csv", "-o", "out-dir"],
      ["matrix", "plan.csv", "--dry-run"],
      ["matrix", "plan.csv", "--targets"],
      ["matrix", "plan.csv", "--targets="],
      ["matrix", "plan.csv", "--targets", "targets.json"],
      ["matrix", "plan.csv", "--targets", "targets.json", "-o"],
      ["matrix", "plan.csv", "--targets", "targets.json", "--output="],
      // matrix --dry-run 与 --output 互斥（双顺序均应拒绝）
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "-o", "out-dir"],
      ["matrix", "plan.csv", "--targets", "targets.json", "-o", "out-dir", "--dry-run"],
      ["matrix", "plan.csv", "--targets=targets.json", "--output=out-dir", "--dry-run"],
      // matrix 不兼容旧参数
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "-f", "json"],
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--format=html"],
      [
        "matrix",
        "plan.csv",
        "--targets",
        "targets.json",
        "--dry-run",
        "--endpoint",
        "https://api.example.com/v1/chat/completions",
      ],
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--baseline", "old.csv"],
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--concurrency", "2"],
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--wait-ms", "100"],
      ["matrix", "plan.csv", "--targets", "targets.json", "--dry-run", "--browser-path", "/bin/true"],
      // trend 缺失参数、非法格式与不兼容参数
      ["trend"],
      ["trend", "only-one.csv"],
      ["trend", "a.csv", "b.csv", "--format", "xml"],
      ["trend", "a.csv", "b.csv", "--targets", "targets.json"],
      ["trend", "a.csv", "b.csv", "--targets=targets.json"],
      ["trend", "a.csv", "b.csv", "--dry-run"],
      ["trend", "a.csv", "b.csv", "--baseline", "old.csv"],
      [
        "trend",
        "a.csv",
        "b.csv",
        "--endpoint",
        "https://api.example.com/v1/chat/completions",
      ],
      ["trend", "a.csv", "b.csv", "--concurrency", "2"],
      ["trend", "a.csv", "b.csv", "--wait-ms", "100"],
      ["trend", "a.csv", "b.csv", "--browser-path", "/bin/true"],
      // 旧命令拒绝新参数 --targets / --dry-run
      ["audit", "http://127.0.0.1:8080/", "--targets", "targets.json"],
      ["audit", "http://127.0.0.1:8080/", "--dry-run"],
      ["batch", "urls.txt", "--targets=targets.json"],
      ["batch", "urls.txt", "--dry-run"],
      ["diff", "a.json", "b.json", "--targets", "targets.json"],
      ["diff", "a.json", "b.json", "--dry-run"],
      ["render", "http://127.0.0.1:8080/", "--targets", "targets.json"],
      ["render", "http://127.0.0.1:8080/", "--dry-run"],
      [
        "collect",
        "plan.csv",
        "--endpoint",
        "http://127.0.0.1:8080/",
        "-o",
        "out-dir",
        "--targets",
        "targets.json",
      ],
      [
        "collect",
        "plan.csv",
        "--endpoint",
        "http://127.0.0.1:8080/",
        "-o",
        "out-dir",
        "--dry-run",
      ],
      ["measure", "a.csv", "--targets", "targets.json"],
      ["measure", "a.csv", "--dry-run"],
    ];

    for (const args of invalidCases) {
      const res = await runCli(args);
      assert.equal(
        res.code,
        2,
        `Expected exit code 2 for ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
      );
      assert.match(res.stderr, /Usage error:/);
    }
  });

  it("previews matrix with --dry-run without env, endpoints, keys, or output creation", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-dry-"));
    const targetsFile = path.join(tmpDir, "targets.json");
    const badTargetsFile = path.join(tmpDir, "bad-targets.json");

    const syntheticTargets = [
      {
        platform: "alpha-ai",
        model: "alpha-v1",
        endpoint: "https://secret-alpha.example.invalid/v1/chat/completions",
        keyEnv: "GEO_ALPHA_SYNTHETIC_API_KEY",
      },
      {
        platform: "beta-ai",
        model: "beta-v2",
        endpoint: "https://secret-beta.example.invalid/v1/chat/completions",
        keyEnv: "GEO_BETA_SYNTHETIC_API_KEY",
      },
    ];

    try {
      await writeFile(targetsFile, JSON.stringify(syntheticTargets, null, 2), "utf8");
      await writeFile(badTargetsFile, "{not valid json", "utf8");

      // 支持 --targets <path> 与 --targets=<path>，且不需要配置对应环境变量
      for (const args of [
        ["matrix", EXAMPLE_PLAN_CSV, "--targets", targetsFile, "--dry-run"],
        ["matrix", EXAMPLE_PLAN_CSV, `--targets=${targetsFile}`, "--dry-run"],
      ]) {
        const res = await runCli(args);
        assert.equal(res.code, 0, `Unexpected stderr: ${res.stderr}`);
        assert.match(res.stdout, /\b10\b/);
        assert.match(res.stdout, /alpha-ai/);
        assert.match(res.stdout, /alpha-v1/);
        assert.match(res.stdout, /beta-ai/);
        assert.match(res.stdout, /beta-v2/);
        assert.match(res.stdout, /\b5\b/);
        assert.match(res.stdout, /no requests/i);

        // 绝不能泄露 endpoint 或密钥环境变量名
        assert.equal(res.stdout.includes("secret-alpha.example.invalid"), false);
        assert.equal(res.stdout.includes("secret-beta.example.invalid"), false);
        assert.equal(res.stdout.includes("GEO_ALPHA_SYNTHETIC_API_KEY"), false);
        assert.equal(res.stdout.includes("GEO_BETA_SYNTHETIC_API_KEY"), false);
        assert.equal(res.stderr.includes("secret-alpha.example.invalid"), false);
        assert.equal(res.stderr.includes("GEO_ALPHA_SYNTHETIC_API_KEY"), false);
      }

      // 畸形目标文件与缺失输入文件均返回退出码 1
      const badJsonRes = await runCli([
        "matrix",
        EXAMPLE_PLAN_CSV,
        "--targets",
        badTargetsFile,
        "--dry-run",
      ]);
      assert.equal(badJsonRes.code, 1);

      const missingTargetsRes = await runCli([
        "matrix",
        EXAMPLE_PLAN_CSV,
        "--targets",
        path.join(tmpDir, "missing-targets.json"),
        "--dry-run",
      ]);
      assert.equal(missingTargetsRes.code, 1);
      assert.match(missingTargetsRes.stderr, /Failed to read targets JSON/);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("guards plan and targets from overwrite and matches collect summary/exit behavior on matrix runs", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-matrix-run-"));
    const subDir = path.join(tmpDir, "sub");
    const runsHolderDir = path.join(tmpDir, "runs-holder");
    const planFile = path.join(tmpDir, "plan.csv");
    const planSymlink = path.join(tmpDir, "plan-symlink.csv");
    const planHardlink = path.join(tmpDir, "plan-hardlink.csv");
    const targetsFile = path.join(tmpDir, "targets.json");
    const targetsSymlink = path.join(tmpDir, "targets-symlink.json");
    const targetsHardlink = path.join(tmpDir, "targets-hardlink.json");
    const holderRunsCsv = path.join(runsHolderDir, "runs.csv");
    const partialTargetsFile = path.join(tmpDir, "partial-targets.json");
    const okOutDir = path.join(tmpDir, "matrix-ok");
    const partialOutDir = path.join(tmpDir, "matrix-partial");

    const server = await startFixtureServer((req, res) => {
      req.resume();
      req.on("end", () => {
        if (req.url === "/ok") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end(
            JSON.stringify({
              choices: [
                {
                  finish_reason: "stop",
                  message: { role: "assistant", content: "Synthetic matrix answer." },
                },
              ],
            })
          );
          return;
        }
        res.writeHead(500, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "simulated failure" }));
      });
    });

    try {
      await mkdir(subDir);
      await mkdir(runsHolderDir);

      // 从示例 plan.csv 取 1 行构造最小有效计划表
      const examplePlan = await readFile(EXAMPLE_PLAN_CSV, "utf8");
      const firstRow = parseRuns(examplePlan, "plan")[0];
      assert.ok(firstRow);
      const singleRowPlan = serializeRuns([firstRow]);

      const okTargetsJson = JSON.stringify([
        { platform: "mock-alpha", model: "alpha-1", endpoint: `${server.baseUrl}/ok` },
        { platform: "mock-beta", model: "beta-1", endpoint: `${server.baseUrl}/ok` },
      ]);
      const partialTargetsJson = JSON.stringify([
        { platform: "mock-alpha", model: "alpha-1", endpoint: `${server.baseUrl}/ok` },
        { platform: "mock-beta", model: "beta-1", endpoint: `${server.baseUrl}/fail` },
      ]);

      await writeFile(planFile, singleRowPlan, "utf8");
      await symlink(planFile, planSymlink);
      await link(planFile, planHardlink);
      await writeFile(targetsFile, okTargetsJson, "utf8");
      await symlink(targetsFile, targetsSymlink);
      await link(targetsFile, targetsHardlink);
      await writeFile(holderRunsCsv, singleRowPlan, "utf8");
      await writeFile(partialTargetsFile, partialTargetsJson, "utf8");

      // 输出路径不得覆盖 plan 或 targets 及其软/硬链接和相对路径别名
      const unsafeOutputs = [
        planFile,
        path.relative(process.cwd(), planFile),
        `${subDir}${path.sep}..${path.sep}plan.csv`,
        planSymlink,
        planHardlink,
        targetsFile,
        path.relative(process.cwd(), targetsFile),
        `${subDir}${path.sep}..${path.sep}targets.json`,
        targetsSymlink,
        targetsHardlink,
      ];
      for (const unsafeOut of unsafeOutputs) {
        const res = await runCli([
          "matrix",
          planFile,
          "--targets",
          targetsFile,
          "-o",
          unsafeOut,
        ]);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 when matrix -o targets ${unsafeOut}, got ${res.code} (stderr: ${res.stderr})`
        );
        assert.match(res.stderr, /Usage error:/);
      }

      // 输出目录下的 runs.csv 若指向计划文件同样必须拒绝
      const holderRes = await runCli([
        "matrix",
        holderRunsCsv,
        "--targets",
        targetsFile,
        "-o",
        runsHolderDir,
      ]);
      assert.equal(holderRes.code, 2);
      assert.match(holderRes.stderr, /Usage error:/);

      assert.equal(await readFile(planFile, "utf8"), singleRowPlan);
      assert.equal(await readFile(targetsFile, "utf8"), okTargetsJson);
      assert.equal(await readFile(holderRunsCsv, "utf8"), singleRowPlan);
      assert.equal(server.requests.length, 0);

      // 全部成功返回退出码 0 并写出 runs.csv
      const okRes = await runCli([
        "matrix",
        planFile,
        "--targets",
        targetsFile,
        "-o",
        okOutDir,
      ]);
      assert.equal(okRes.code, 0, `Unexpected stderr: ${okRes.stderr}`);
      assert.match(okRes.stdout, /Collected 2 run\(s\): 2 succeeded, 0 failed\./);
      assert.match(okRes.stdout, /Runs CSV:/);
      assert.ok((await stat(path.join(okOutDir, "runs.csv"))).isFile());

      // 部分失败返回退出码 1，同时仍输出汇总并落盘 runs.csv
      const partialRes = await runCli([
        "matrix",
        planFile,
        `--targets=${partialTargetsFile}`,
        "-o",
        partialOutDir,
      ]);
      assert.equal(partialRes.code, 1);
      assert.match(partialRes.stdout, /Collected 2 run\(s\): 1 succeeded, 1 failed\./);
      assert.match(partialRes.stderr, /1 of 2 run\(s\) failed/);
      assert.ok((await stat(path.join(partialOutDir, "runs.csv"))).isFile());
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("runs trend across 2+ rounds in text/json/html, exits 0 on incomparable rounds, enforces local-only reads, and guards all inputs", async () => {
    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-trend-cli-"));
    const subDir = path.join(tmpDir, "sub");
    const r1File = path.join(tmpDir, "r1.csv");
    const r2File = path.join(tmpDir, "r2.csv");
    const r3File = path.join(tmpDir, "r3.csv");
    const r1Symlink = path.join(tmpDir, "r1-symlink.csv");
    const r2Hardlink = path.join(tmpDir, "r2-hardlink.csv");
    const r3Symlink = path.join(tmpDir, "r3-symlink.csv");
    const htmlOutFile = path.join(tmpDir, "trend.html");
    const badCsvFile = path.join(tmpDir, "bad.csv");

    try {
      await mkdir(subDir);

      const beforeRaw = await readFile(EXAMPLE_BEFORE_CSV, "utf8");
      const afterRaw = await readFile(EXAMPLE_AFTER_CSV, "utf8");
      const round3Rows = parseRuns(afterRaw, "reviewed").map((row, idx) => ({
        ...row,
        campaign_id: "field-notes-C",
        run_id: `C${idx + 1}`,
        run_at: (row.run_at ?? "").replace("2026-11-08", "2026-11-15"),
      }));
      const round3Raw = serializeRuns(round3Rows);

      await writeFile(r1File, beforeRaw, "utf8");
      await writeFile(r2File, afterRaw, "utf8");
      await writeFile(r3File, round3Raw, "utf8");
      await symlink(r1File, r1Symlink);
      await link(r2File, r2Hardlink);
      await symlink(r3File, r3Symlink);
      await writeFile(badCsvFile, "not,valid,csv\n1,2,3\n", "utf8");

      // 默认 text 输出
      const textRes = await runCli(["trend", EXAMPLE_BEFORE_CSV, EXAMPLE_AFTER_CSV]);
      assert.equal(textRes.code, 0, `Unexpected stderr: ${textRes.stderr}`);
      assert.match(textRes.stdout, /field-notes-A/);
      assert.match(textRes.stdout, /field-notes-B/);

      // JSON 输出符合 0.5.0 契约，支持 3 轮以上输入
      const jsonRes = await runCli([
        "trend",
        r1File,
        r2File,
        r3File,
        "-f",
        "json",
      ]);
      assert.equal(jsonRes.code, 0, `Unexpected stderr: ${jsonRes.stderr}`);
      const parsed = JSON.parse(jsonRes.stdout);
      assert.equal(parsed.schemaVersion, "0.5.0");
      assert.equal(parsed.overall.length, 3);
      assert.deepEqual(
        parsed.overall.map((pt) => pt.campaignId),
        ["field-notes-A", "field-notes-B", "field-notes-C"]
      );
      assert.equal(parsed.overall[1].comparable, true);
      assert.equal(parsed.overall[2].comparable, true);
      assert.ok(
        parsed.models.some(
          (series) =>
            series.platform === "fixture" &&
            series.model === "demo-model" &&
            series.points.length === 3
        )
      );

      // HTML 写入文件，stdout 保持干净
      const htmlRes = await runCli([
        "trend",
        EXAMPLE_BEFORE_CSV,
        EXAMPLE_AFTER_CSV,
        "--format=html",
        "-o",
        htmlOutFile,
      ]);
      assert.equal(htmlRes.code, 0, `Unexpected stderr: ${htmlRes.stderr}`);
      assert.equal(htmlRes.stdout, "");
      const htmlContent = await readFile(htmlOutFile, "utf8");
      assert.match(htmlContent, /^<!DOCTYPE html>/);
      assert.match(htmlContent, /field-notes-A/);
      assert.match(htmlContent, /field-notes-B/);

      // 不可比轮次（时间倒序）返回退出码 0 且抑制 deltaPp
      const incompRes = await runCli([
        "trend",
        EXAMPLE_AFTER_CSV,
        EXAMPLE_BEFORE_CSV,
        "-f",
        "json",
      ]);
      assert.equal(incompRes.code, 0, `Unexpected stderr: ${incompRes.stderr}`);
      const incompParsed = JSON.parse(incompRes.stdout);
      assert.equal(incompParsed.overall[1].comparable, false);
      assert.equal(incompParsed.overall[1].deltaPp, null);

      // 禁止覆盖任一输入文件（含第 3 个输入以及相对路径、..、软链接、硬链接别名）
      const unsafeOutputs = [
        r1File,
        path.relative(process.cwd(), r1File),
        r1Symlink,
        r2File,
        r2Hardlink,
        r3File,
        `${subDir}${path.sep}..${path.sep}r3.csv`,
        r3Symlink,
      ];
      for (const unsafeOut of unsafeOutputs) {
        const res = await runCli(["trend", r1File, r2File, r3File, "-o", unsafeOut]);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 when trend -o targets ${unsafeOut}, got ${res.code} (stderr: ${res.stderr})`
        );
        assert.match(res.stderr, /Usage error:/);
      }
      assert.equal(await readFile(r1File, "utf8"), beforeRaw);
      assert.equal(await readFile(r2File, "utf8"), afterRaw);
      assert.equal(await readFile(r3File, "utf8"), round3Raw);

      // 仅读取本地文件；缺失文件、URL 路径、畸形 CSV 与不可写输出均返回退出码 1
      const missingRes = await runCli([
        "trend",
        path.join(tmpDir, "missing.csv"),
        EXAMPLE_AFTER_CSV,
      ]);
      assert.equal(missingRes.code, 1);
      assert.match(missingRes.stderr, /Failed to read reviewed CSV/);

      const urlInputRes = await runCli([
        "trend",
        "http://127.0.0.1:1/before.csv",
        EXAMPLE_AFTER_CSV,
      ]);
      assert.equal(urlInputRes.code, 1);
      assert.match(urlInputRes.stderr, /Failed to read reviewed CSV/);

      const badCsvRes = await runCli(["trend", badCsvFile, EXAMPLE_AFTER_CSV]);
      assert.equal(badCsvRes.code, 1);
      assert.match(badCsvRes.stderr, /Failed to analyze trend/);

      const badOutRes = await runCli([
        "trend",
        EXAMPLE_BEFORE_CSV,
        EXAMPLE_AFTER_CSV,
        "-o",
        path.join(tmpDir, "no-such-dir", "trend.txt"),
      ]);
      assert.equal(badOutRes.code, 1);
      assert.match(badOutRes.stderr, /Failed to write output file/);
    } finally {
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
