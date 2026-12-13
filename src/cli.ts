#!/usr/bin/env node

import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { auditUrl } from "./audit.js";
import { auditBatch } from "./batch.js";
import { getHelpText, parseCliArgs } from "./cli-args.js";
import { collectMatrix, collectRuns, previewMatrix } from "./collect.js";
import { diffReports } from "./diff.js";
import { formatBatch } from "./formatters/batch.js";
import { formatDiff } from "./formatters/diff.js";
import { formatHtmlReport } from "./formatters/html.js";
import { formatJsonReport } from "./formatters/json.js";
import { formatMeasurement } from "./formatters/measure.js";
import { formatRender } from "./formatters/render.js";
import { formatTextReport } from "./formatters/text.js";
import { formatTrend } from "./formatters/trend.js";
import { measureRuns } from "./measure.js";
import { renderUrl } from "./render.js";
import { trendRuns } from "./trend.js";
import { AuditRequestError, UsageError } from "./types.js";
import type { AuditReport, OutputFormat } from "./types.js";
import { TOOL_NAME, TOOL_VERSION } from "./version.js";

function renderAuditReport(report: AuditReport, format: OutputFormat): string {
  switch (format) {
    case "json":
      return formatJsonReport(report);
    case "html":
      return formatHtmlReport(report);
    case "text":
      return formatTextReport(report);
  }
}

async function resolveCanonicalPath(targetPath: string): Promise<string> {
  const resolved = path.resolve(targetPath);
  try {
    return await realpath(resolved);
  } catch {
    // 输出文件可能尚未创建，尝试解析其父目录以消除父目录软链接差异
    const parentDir = path.dirname(resolved);
    try {
      const realParent = await realpath(parentDir);
      return path.join(realParent, path.basename(resolved));
    } catch {
      return resolved;
    }
  }
}

async function tryStatFileIdentity(
  targetPath: string
): Promise<{ dev: bigint; ino: bigint } | null> {
  try {
    const info = await stat(targetPath, { bigint: true });
    return { dev: info.dev, ino: info.ino };
  } catch {
    return null;
  }
}

async function assertOutputDoesNotOverwriteInputs(
  outputPath: string,
  inputPaths: string[]
): Promise<void> {
  const resolvedOut = path.resolve(outputPath);
  const canonicalOut = await resolveCanonicalPath(outputPath);
  const outStat = await tryStatFileIdentity(outputPath);

  for (const inputPath of inputPaths) {
    const resolvedIn = path.resolve(inputPath);
    if (resolvedOut === resolvedIn) {
      throw new UsageError(
        `Output path "${outputPath}" must not overwrite input file "${inputPath}".`
      );
    }

    const canonicalIn = await resolveCanonicalPath(inputPath);
    if (canonicalOut === canonicalIn) {
      throw new UsageError(
        `Output path "${outputPath}" resolves to the same path as input file "${inputPath}".`
      );
    }

    // 通过 dev+ino 捕获硬链接以及大小写不敏感文件系统上的同文件覆盖
    const inStat = await tryStatFileIdentity(inputPath);
    if (
      outStat !== null &&
      inStat !== null &&
      outStat.dev === inStat.dev &&
      outStat.ino === inStat.ino &&
      outStat.ino !== 0n
    ) {
      throw new UsageError(
        `Output path "${outputPath}" refers to the same file as input file "${inputPath}".`
      );
    }
  }
}

async function writeOutput(content: string, outputPath: string | null): Promise<void> {
  if (outputPath !== null) {
    try {
      await writeFile(outputPath, content, "utf8");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new AuditRequestError(
        `Failed to write output file "${outputPath}": ${msg}`
      );
    }
    return;
  }

  process.stdout.write(content);
}

async function readTextFile(filePath: string, label: string): Promise<string> {
  try {
    return await readFile(filePath, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new AuditRequestError(`Failed to read ${label} "${filePath}": ${msg}`);
  }
}

async function readJsonFile(filePath: string): Promise<unknown> {
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new AuditRequestError(`Failed to read JSON file "${filePath}": ${msg}`);
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new AuditRequestError(`Malformed JSON file "${filePath}": ${msg}`);
  }
}

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));

  switch (parsed.kind) {
    case "help": {
      process.stdout.write(getHelpText());
      return;
    }

    case "version": {
      process.stdout.write(`${TOOL_VERSION}\n`);
      return;
    }

    case "audit": {
      const report = await auditUrl(parsed.url);
      const rendered = renderAuditReport(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }

    case "batch": {
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotOverwriteInputs(parsed.outputPath, [
          parsed.inputPath,
        ]);
      }

      let rawList: string;
      try {
        rawList = await readFile(parsed.inputPath, "utf8");
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(
          `Failed to read URL list "${parsed.inputPath}": ${msg}`
        );
      }

      const report = await auditBatch(rawList, parsed.concurrency);
      const rendered = formatBatch(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);

      if (report.failed > 0) {
        process.stderr.write(
          `Batch completed with ${report.failed} of ${report.total} URL(s) failed.\n`
        );
        process.exitCode = 1;
      }
      return;
    }

    case "diff": {
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotOverwriteInputs(parsed.outputPath, [
          parsed.beforePath,
          parsed.afterPath,
        ]);
      }

      const beforeData = await readJsonFile(parsed.beforePath);
      const afterData = await readJsonFile(parsed.afterPath);

      let report: ReturnType<typeof diffReports>;
      try {
        report = diffReports(beforeData, afterData);
      } catch (err) {
        // diff 输入文件结构非法属于输入文件异常，统一映射为退出码 1
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to diff reports: ${msg}`);
      }

      const rendered = formatDiff(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }

    case "render": {
      const options: { waitMs?: number; browserPath?: string } = {
        waitMs: parsed.waitMs,
      };
      if (parsed.browserPath !== null) {
        options.browserPath = parsed.browserPath;
      }

      const report = await renderUrl(parsed.url, options);
      const rendered = formatRender(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }

    case "collect": {
      // 防止输出目录或其 runs.csv 覆盖计划输入文件
      await assertOutputDoesNotOverwriteInputs(parsed.outputDir, [parsed.planPath]);
      await assertOutputDoesNotOverwriteInputs(
        path.join(parsed.outputDir, "runs.csv"),
        [parsed.planPath]
      );

      const csvText = await readTextFile(parsed.planPath, "plan CSV");

      let result: { total: number; succeeded: number; failed: number };
      try {
        result = await collectRuns(csvText, {
          endpoint: parsed.endpoint,
          outputDir: parsed.outputDir,
          apiKey: process.env.GEO_API_KEY,
        });
      } catch (err) {
        // 计划校验、目录冲突或请求失败统一映射为退出码 1
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to collect runs: ${msg}`);
      }

      const runsCsvPath = path.join(parsed.outputDir, "runs.csv");
      const summaryLines = [
        `Collected ${result.total} run(s): ${result.succeeded} succeeded, ${result.failed} failed.`,
        `Runs CSV: ${runsCsvPath}`,
        `Reminder: Manually review the collected answers and fill the review columns in ${runsCsvPath} before running "${TOOL_NAME} measure".`,
      ];
      process.stdout.write(`${summaryLines.join("\n")}\n`);

      if (result.failed > 0) {
        process.stderr.write(
          `Collection completed with ${result.failed} of ${result.total} run(s) failed.\n`
        );
        process.exitCode = 1;
      }
      return;
    }

    case "matrix": {
      if (parsed.dryRun) {
        const csvText = await readTextFile(parsed.planPath, "plan CSV");
        const targetsJson = await readTextFile(parsed.targetsPath, "targets JSON");

        let preview: ReturnType<typeof previewMatrix>;
        try {
          preview = previewMatrix(csvText, targetsJson);
        } catch (err) {
          // 计划或目标配置校验失败属于输入文件异常，统一映射为退出码 1
          const msg = err instanceof Error ? err.message : String(err);
          throw new AuditRequestError(`Failed to preview matrix: ${msg}`);
        }

        // 预览只输出计数与平台/模型信息，绝不输出 endpoint 或密钥相关字段
        const previewLines = [
          `Matrix dry run: ${preview.total} total request(s) across ${preview.targets.length} target(s).`,
          ...preview.targets.map(
            (target) =>
              `  - ${target.platform} / ${target.model}: ${target.requests} request(s)`
          ),
          "No requests were made and no output directory was created.",
        ];
        process.stdout.write(`${previewLines.join("\n")}\n`);
        return;
      }

      const inputPaths = [parsed.planPath, parsed.targetsPath];
      // 防止输出目录或其产物路径覆盖计划文件或目标配置文件
      await assertOutputDoesNotOverwriteInputs(parsed.outputDir, inputPaths);
      await assertOutputDoesNotOverwriteInputs(
        path.join(parsed.outputDir, "runs.csv"),
        inputPaths
      );
      await assertOutputDoesNotOverwriteInputs(
        path.join(parsed.outputDir, "answers"),
        inputPaths
      );

      const csvText = await readTextFile(parsed.planPath, "plan CSV");
      const targetsJson = await readTextFile(parsed.targetsPath, "targets JSON");

      let result: Awaited<ReturnType<typeof collectMatrix>>;
      try {
        result = await collectMatrix(csvText, targetsJson, {
          outputDir: parsed.outputDir,
          env: process.env,
        });
      } catch (err) {
        // 计划或目标配置校验、目录冲突或请求失败统一映射为退出码 1
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to collect matrix runs: ${msg}`);
      }

      const runsCsvPath = path.join(parsed.outputDir, "runs.csv");
      const summaryLines = [
        `Collected ${result.total} run(s): ${result.succeeded} succeeded, ${result.failed} failed.`,
        `Runs CSV: ${runsCsvPath}`,
        `Reminder: Manually review the collected answers and fill the review columns in ${runsCsvPath} before running "${TOOL_NAME} measure" or "${TOOL_NAME} trend".`,
      ];
      process.stdout.write(`${summaryLines.join("\n")}\n`);

      if (result.failed > 0) {
        process.stderr.write(
          `Matrix collection completed with ${result.failed} of ${result.total} run(s) failed.\n`
        );
        process.exitCode = 1;
      }
      return;
    }

    case "measure": {
      if (parsed.outputPath !== null) {
        const inputPaths =
          parsed.baselinePath !== null
            ? [parsed.reviewedPath, parsed.baselinePath]
            : [parsed.reviewedPath];
        await assertOutputDoesNotOverwriteInputs(parsed.outputPath, inputPaths);
      }

      const csvText = await readTextFile(parsed.reviewedPath, "reviewed CSV");
      const baselineCsvText =
        parsed.baselinePath !== null
          ? await readTextFile(parsed.baselinePath, "baseline CSV")
          : undefined;

      let report: Awaited<ReturnType<typeof measureRuns>>;
      try {
        report = await measureRuns(csvText, baselineCsvText);
      } catch (err) {
        // CSV 校验与度量解析失败属于输入文件异常，统一映射为退出码 1
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to measure runs: ${msg}`);
      }

      const rendered = formatMeasurement(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }

    case "trend": {
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotOverwriteInputs(
          parsed.outputPath,
          parsed.inputPaths
        );
      }

      const csvTexts: string[] = [];
      for (const inputPath of parsed.inputPaths) {
        csvTexts.push(await readTextFile(inputPath, "reviewed CSV"));
      }

      let report: ReturnType<typeof trendRuns>;
      try {
        report = trendRuns(csvTexts);
      } catch (err) {
        // CSV 校验与趋势分析失败属于输入文件异常，统一映射为退出码 1
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to analyze trend: ${msg}`);
      }

      const rendered = formatTrend(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }
  }
}

main().catch((err: unknown) => {
  if (err instanceof UsageError) {
    process.stderr.write(`Usage error: ${err.message}\n`);
    process.exitCode = 2;
    return;
  }

  const msg = err instanceof Error ? err.message : String(err);
  process.stderr.write(`Error: ${msg}\n`);
  process.exitCode = 1;
});
