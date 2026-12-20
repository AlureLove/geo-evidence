#!/usr/bin/env node

import {
  lstat,
  readdir,
  readFile,
  readlink,
  realpath,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderRecorder } from "./recorder.js";
import { importAnswers, parseConsumerPlan, prepareReview } from "./review.js";
import { auditUrl } from "./audit.js";
import { auditBatch } from "./batch.js";
import { estimateMatrixBudget } from "./budget.js";
import type { MatrixBudgetReport } from "./budget.js";
import { getHelpText, parseCliArgs } from "./cli-args.js";
import {
  collectMatrix,
  collectRuns,
  previewMatrix,
  probeTargets,
} from "./collect.js";
import type {
  MatrixTargetPreview,
  ProbeItem,
  UsageTotals,
} from "./collect.js";
import { diffReports } from "./diff.js";
import { formatBatch } from "./formatters/batch.js";
import { formatDiff } from "./formatters/diff.js";
import { formatHtmlReport } from "./formatters/html.js";
import { formatJsonReport } from "./formatters/json.js";
import { formatMeasurement } from "./formatters/measure.js";
import { formatMonitor } from "./formatters/monitor.js";
import { formatRender } from "./formatters/render.js";
import { formatTextReport } from "./formatters/text.js";
import { formatTrend } from "./formatters/trend.js";
import { measureRuns } from "./measure.js";
import { captureMonitor, readMonitorHistory } from "./monitor.js";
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

async function resolveCanonicalPath(
  targetPath: string,
  maxSymlinkHops: number = 40
): Promise<string> {
  const resolved = path.resolve(targetPath);
  try {
    return await realpath(resolved);
  } catch {
    // Walk upward until an existing ancestor or symlink is found so nested aliases and dangling symlinks resolve consistently.
    const trailingSegments: string[] = [];
    let current = resolved;

    while (true) {
      try {
        const info = await lstat(current);
        if (info.isSymbolicLink() && maxSymlinkHops > 0) {
          const linkTarget = await readlink(current);
          const nextPath = path.join(
            path.resolve(path.dirname(current), linkTarget),
            ...trailingSegments
          );
          return await resolveCanonicalPath(nextPath, maxSymlinkHops - 1);
        }
        const realCurrent = await realpath(current);
        return path.join(realCurrent, ...trailingSegments);
      } catch {
        const parent = path.dirname(current);
        if (parent === current) {
          return resolved;
        }
        trailingSegments.unshift(path.basename(current));
        current = parent;
      }
    }
  }
}

function normalizePathForComparison(targetPath: string): string {
  const normalized = path.resolve(targetPath);
  if (process.platform === "darwin" || process.platform === "win32") {
    return normalized.toLowerCase();
  }
  return normalized;
}

function isSameOrInsidePath(candidatePath: string, dirPath: string): boolean {
  const rel = path.relative(
    normalizePathForComparison(dirPath),
    normalizePathForComparison(candidatePath)
  );
  const isOutside =
    rel === ".." ||
    rel.startsWith(`..${path.sep}`) ||
    (path.sep !== "/" && rel.startsWith("../")) ||
    path.isAbsolute(rel);
  return !isOutside;
}

async function hasMatchingFileIdentityInDir(
  dirPath: string,
  target: { dev: bigint; ino: bigint },
  visitedDirs: Set<string> = new Set()
): Promise<boolean> {
  if (target.ino === 0n) {
    return false;
  }

  const dirStat = await tryStatFileIdentity(dirPath);
  if (dirStat === null) {
    return false;
  }
  if (dirStat.dev === target.dev && dirStat.ino === target.ino) {
    return true;
  }

  const dirKey = `${dirStat.dev}:${dirStat.ino}`;
  if (visitedDirs.has(dirKey)) {
    return false;
  }
  visitedDirs.add(dirKey);

  const entries = await readdir(dirPath, { withFileTypes: true }).catch(
    () => null
  );
  if (entries === null) {
    return false;
  }

  for (const entry of entries) {
    const entryPath = path.join(dirPath, entry.name);
    const entryStat = await tryStatFileIdentity(entryPath);
    if (
      entryStat !== null &&
      entryStat.dev === target.dev &&
      entryStat.ino === target.ino
    ) {
      return true;
    }
    if (entry.isDirectory()) {
      if (await hasMatchingFileIdentityInDir(entryPath, target, visitedDirs)) {
        return true;
      }
    }
  }

  return false;
}

async function assertOutputDoesNotConflictWithHistory(
  outputPath: string,
  historyDir: string
): Promise<void> {
  const runsDir = path.join(historyDir, "runs");
  const resolvedOut = path.resolve(outputPath);
  const resolvedHistory = path.resolve(historyDir);
  const resolvedRuns = path.resolve(runsDir);
  const canonicalOut = await resolveCanonicalPath(outputPath);
  const canonicalHistory = await resolveCanonicalPath(historyDir);
  const canonicalRuns = await resolveCanonicalPath(runsDir);

  if (
    normalizePathForComparison(resolvedOut) ===
      normalizePathForComparison(resolvedHistory) ||
    normalizePathForComparison(canonicalOut) ===
      normalizePathForComparison(canonicalHistory)
  ) {
    throw new UsageError(
      `Output path "${outputPath}" must not overwrite history directory "${historyDir}".`
    );
  }

  if (
    isSameOrInsidePath(resolvedOut, resolvedRuns) ||
    isSameOrInsidePath(canonicalOut, canonicalRuns)
  ) {
    throw new UsageError(
      `Output path "${outputPath}" must not write inside history runs directory "${runsDir}".`
    );
  }

  const outStat = await tryStatFileIdentity(outputPath);
  if (outStat !== null && outStat.ino !== 0n) {
    const historyStat = await tryStatFileIdentity(historyDir);
    if (
      historyStat !== null &&
      outStat.dev === historyStat.dev &&
      outStat.ino === historyStat.ino
    ) {
      throw new UsageError(
        `Output path "${outputPath}" refers to history directory "${historyDir}".`
      );
    }

    if (await hasMatchingFileIdentityInDir(runsDir, outStat)) {
      throw new UsageError(
        `Output path "${outputPath}" refers to a file inside history runs directory "${runsDir}".`
      );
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

    // Use dev+ino to catch hard links and same-file overwrites on case-insensitive filesystems.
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

function sanitizeInlineText(raw: string): string {
  return raw
    .replace(/https?:\/\/\S+/gi, "[redacted-url]")
    .replace(/[\u0000-\u001F\u007F-\u009F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isProbeIssue(item: ProbeItem): boolean {
  return (
    item.keyStatus === "missing" ||
    item.status === "error" ||
    item.status === "skipped"
  );
}

function formatProbeText(items: ProbeItem[], live: boolean): string {
  const modeLabel = live ? "live" : "offline";
  const lines: string[] = [
    `Probe (${modeLabel}): ${items.length} target(s).`,
  ];

  for (const item of items) {
    const requestedSearch = item.search ? "on" : "off";
    const parts = [
      `status=${item.status}`,
      `key=${item.keyStatus}`,
      `search requested=${requestedSearch} observed=${item.searchTriggered}`,
      `citations=${item.citations}`,
    ];
    if (item.error !== undefined) {
      const safeError = sanitizeInlineText(item.error);
      if (safeError.length > 0) {
        parts.push(`error=${safeError}`);
      }
    }
    lines.push(
      `  - ${item.platform} / ${item.model} [provider=${item.provider}]: ${parts.join(", ")}`
    );
  }

  if (live) {
    lines.push(
      "Note: --live sends one minimal, potentially billable API call per ready target."
    );
  } else {
    lines.push(
      "Note: Offline probe makes no network requests. Pass --live to send one minimal, potentially billable API call per ready target."
    );
  }
  lines.push(
    "Scope: API probe results do not prove consumer product behavior."
  );

  return `${lines.join("\n")}\n`;
}

function formatMatrixPreviewTarget(target: MatrixTargetPreview): string {
  const details: string[] = [];
  if (target.provider !== undefined) {
    details.push(`provider=${target.provider}`);
  }
  if (target.search !== undefined) {
    details.push(`search=${target.search ? "on" : "off"}`);
  }
  const suffix = details.length > 0 ? ` [${details.join(", ")}]` : "";
  return `  - ${target.platform} / ${target.model}${suffix}: ${target.requests} request(s)`;
}

function formatBudgetUsd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return "unavailable";
  }
  const normalized = Object.is(amount, -0) ? 0 : amount;
  return `$${normalized.toFixed(6)} USD`;
}

function formatMatrixBudgetLines(report: MatrixBudgetReport): string[] {
  const decision = report.withinBudget ? "within budget" : "exceeds budget";
  return [
    "Budget estimate (pre-run):",
    ...report.targets.map(
      (target) =>
        `  - ${target.platform} / ${target.model}: ${target.requests} request(s), input=${formatBudgetUsd(target.inputUsd)}, output=${formatBudgetUsd(target.outputUsd)}, search=${formatBudgetUsd(target.searchUsd)}, estimated=${formatBudgetUsd(target.estimatedUsd)}`
    ),
    `Budget total: ${report.totalRequests} / ${report.maxRequests} request(s), estimated ${formatBudgetUsd(report.estimatedUsd)} / limit ${formatBudgetUsd(report.maxEstimatedUsd)}.`,
    `Budget decision: ${decision}.`,
    "Warning: Pre-run estimates are for planning only and do not cap provider billing or enforce hard spend limits.",
  ];
}

function formatBudgetExceededError(report: MatrixBudgetReport): string {
  const reasons: string[] = [];
  if (report.totalRequests > report.maxRequests) {
    reasons.push(
      `total requests ${report.totalRequests} exceeds maxRequests ${report.maxRequests}`
    );
  }
  if (
    report.estimatedUsd > report.maxEstimatedUsd ||
    (!report.withinBudget && reasons.length === 0)
  ) {
    reasons.push(
      `estimated cost ${formatBudgetUsd(report.estimatedUsd)} exceeds maxEstimatedUsd ${formatBudgetUsd(report.maxEstimatedUsd)}`
    );
  }
  return `Matrix budget exceeded: ${reasons.join("; ")}.`;
}

function formatUsd(amount: number): string {
  if (!Number.isFinite(amount)) {
    return "unavailable";
  }
  if (amount === 0) {
    return "$0.0000";
  }
  const abs = Math.abs(amount);
  if (abs < 0.000001) {
    return "<$0.000001";
  }
  if (abs < 0.0001) {
    return `$${amount.toFixed(6)}`;
  }
  return `$${amount.toFixed(4)}`;
}

function formatMatrixUsageLines(
  usage: UsageTotals,
  totalRuns: number
): string[] {
  const lines: string[] = [];

  if (usage.reportedRuns === 0) {
    lines.push(
      `Usage: unavailable (0/${totalRuns} runs reported token usage).`
    );
  } else {
    const coverageLabel =
      usage.reportedRuns < totalRuns
        ? `partial, ${usage.reportedRuns}/${totalRuns} runs reported`
        : `${usage.reportedRuns}/${totalRuns} runs reported`;
    lines.push(
      `Usage: ${usage.inputTokens} input, ${usage.outputTokens} output tokens (${coverageLabel}).`
    );
  }

  if (usage.estimatedUsd === null || usage.pricedRuns === 0) {
    lines.push(
      `Estimated USD: unavailable (${usage.pricedRuns}/${totalRuns} runs priced; excludes tools, not a bill).`
    );
  } else {
    // Estimates based solely on token unit prices never include search or tool fees, so explicitly mark them as partial, excludes tools, and not a bill.
    const priceLabel =
      usage.pricedRuns < totalRuns
        ? `partial, ${usage.pricedRuns}/${totalRuns} runs priced; excludes tools, not a bill`
        : `partial estimate, ${usage.pricedRuns}/${totalRuns} runs priced; excludes tools, not a bill`;
    lines.push(
      `Estimated USD: ${formatUsd(usage.estimatedUsd)} (${priceLabel}).`
    );
  }

  return lines;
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

    case "demo": {
      const sample = (name: string) =>
        fileURLToPath(new URL(`../examples/self-test/${name}.csv`, import.meta.url));
      const inputs = [sample("round-b"), sample("round-a")] as const;
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotOverwriteInputs(parsed.outputPath, [...inputs]);
      }
      const report = measureRuns(await readFile(inputs[0], "utf8"), await readFile(inputs[1], "utf8"));
      report.demo = true;
      await writeOutput(formatMeasurement(report, parsed.format), parsed.outputPath);
      return;
    }

    case "record": {
      const plan = await readTextFile(parsed.planPath, "consumer plan");
      const rows = parseConsumerPlan(plan);
      try {
        await writeFile(parsed.outputPath, renderRecorder(rows), { encoding: "utf8", flag: "wx", mode: 0o600 });
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "EEXIST") {
          throw new UsageError(`Output "${parsed.outputPath}" already exists. Choose a new recorder file with -o.`);
        }
        throw err;
      }
      process.stdout.write(`Offline recorder saved for ${rows.length} runs. Keep this file and its exports private.\n`);
      return;
    }

    case "import": {
      await assertOutputDoesNotOverwriteInputs(parsed.outputDir, [parsed.planPath, parsed.recordsPath]);
      const plan = await readTextFile(parsed.planPath, "consumer plan");
      const records = await readTextFile(parsed.recordsPath, "observations");
      const count = await importAnswers(plan, records, parsed.outputDir, {
        partial: parsed.partial,
        onWarning: message => process.stderr.write(`Warning: ${message}\n`),
      }).catch((err: unknown) => {
        if (err instanceof UsageError) throw new AuditRequestError(err.message);
        throw err;
      });
      process.stdout.write(`Imported ${count} observations. Review runs.csv before measuring.\n`);
      return;
    }

    case "review-plan": {
      const facts = await readTextFile(parsed.factsPath, "verified facts");
      const plan = await prepareReview(parsed.captureDir, facts).catch((err: unknown) => {
        if (err instanceof UsageError) throw new AuditRequestError(err.message);
        throw err;
      });
      // Refuse any pre-existing destination, including the source evidence.
      await writeFile(parsed.outputPath, plan, { encoding: "utf8", flag: "wx", mode: 0o600 });
      process.stdout.write("Local review plan saved. No data sent. Check privacy and verify all suggestions manually.\n");
      return;
    }

    case "audit": {
      const report = await auditUrl(parsed.url, parsed.sitemap);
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

      const report = await auditBatch(rawList, parsed.concurrency, parsed.sitemap);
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
        // Map invalid diff input file structure as an input file error to exit code 1.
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
      // Prevent the output directory or its runs.csv from overwriting the plan input file.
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
        // Map plan validation errors, directory conflicts, and request failures uniformly to exit code 1.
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
        const budgetJson =
          parsed.budgetPath !== undefined
            ? await readTextFile(parsed.budgetPath, "budget JSON")
            : undefined;

        let preview: ReturnType<typeof previewMatrix>;
        try {
          preview = previewMatrix(csvText, targetsJson);
        } catch (err) {
          // Map plan or target config validation failures as input file errors to exit code 1.
          const msg = err instanceof Error ? err.message : String(err);
          throw new AuditRequestError(`Failed to preview matrix: ${msg}`);
        }

        let budgetReport: MatrixBudgetReport | undefined;
        if (budgetJson !== undefined) {
          try {
            budgetReport = estimateMatrixBudget(csvText, targetsJson, budgetJson);
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            throw new AuditRequestError(
              `Failed to estimate matrix budget: ${sanitizeInlineText(msg)}`
            );
          }
        }

        // Preview outputs only counts and platform/model info (plus provider and search when provider is explicit), never endpoints or key-related fields.
        const previewLines = [
          `Matrix dry run: ${preview.total} total request(s) across ${preview.targets.length} target(s).`,
          ...preview.targets.map(formatMatrixPreviewTarget),
          ...(budgetReport !== undefined
            ? formatMatrixBudgetLines(budgetReport)
            : []),
          "No requests were made and no output directory was created.",
        ];
        process.stdout.write(`${previewLines.join("\n")}\n`);

        if (budgetReport !== undefined && !budgetReport.withinBudget) {
          throw new AuditRequestError(formatBudgetExceededError(budgetReport));
        }
        return;
      }

      const inputPaths =
        parsed.budgetPath !== undefined
          ? [parsed.planPath, parsed.targetsPath, parsed.budgetPath]
          : [parsed.planPath, parsed.targetsPath];
      // Prevent the output directory or its artifact paths from overwriting the plan, target config, or budget file.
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

      if (parsed.budgetPath !== undefined) {
        const budgetJson = await readTextFile(parsed.budgetPath, "budget JSON");
        let budgetReport: MatrixBudgetReport;
        try {
          budgetReport = estimateMatrixBudget(csvText, targetsJson, budgetJson);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          throw new AuditRequestError(
            `Failed to estimate matrix budget: ${sanitizeInlineText(msg)}`
          );
        }

        process.stdout.write(
          `${formatMatrixBudgetLines(budgetReport).join("\n")}\n`
        );
        if (!budgetReport.withinBudget) {
          throw new AuditRequestError(formatBudgetExceededError(budgetReport));
        }
      }

      let result: Awaited<ReturnType<typeof collectMatrix>>;
      try {
        result = await collectMatrix(csvText, targetsJson, {
          outputDir: parsed.outputDir,
          env: process.env,
        });
      } catch (err) {
        // Map plan or target config validation errors, directory conflicts, and request failures uniformly to exit code 1.
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to collect matrix runs: ${msg}`);
      }

      const runsCsvPath = path.join(parsed.outputDir, "runs.csv");
      const summaryLines = [
        `Collected ${result.total} run(s): ${result.succeeded} succeeded, ${result.failed} failed.`,
        ...(result.usage !== undefined
          ? formatMatrixUsageLines(result.usage, result.total)
          : []),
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

    case "probe": {
      const targetsJson = await readTextFile(parsed.targetsPath, "targets JSON");

      let items: ProbeItem[];
      try {
        items = await probeTargets(targetsJson, {
          live: parsed.live,
          env: process.env,
        });
      } catch (err) {
        // Map target config validation failures as input file errors to exit code 1.
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to probe targets: ${msg}`);
      }

      const rendered =
        parsed.format === "json"
          ? `${JSON.stringify(items, null, 2)}\n`
          : formatProbeText(items, parsed.live);
      process.stdout.write(rendered);

      const issueCount = items.filter(isProbeIssue).length;
      if (issueCount > 0) {
        process.stderr.write(
          `Probe completed with ${issueCount} of ${items.length} target(s) reporting missing key, error, or skipped status.\n`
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
        // Map CSV validation and metric parsing failures as input file errors to exit code 1.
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
        // Map CSV validation and trend analysis failures as input file errors to exit code 1.
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to analyze trend: ${msg}`);
      }

      const rendered = formatTrend(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);
      return;
    }

    case "monitor": {
      await assertOutputDoesNotOverwriteInputs(parsed.historyDir, [
        parsed.inputPath,
      ]);
      await assertOutputDoesNotOverwriteInputs(
        path.join(parsed.historyDir, "runs"),
        [parsed.inputPath]
      );
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotOverwriteInputs(parsed.outputPath, [
          parsed.inputPath,
        ]);
        await assertOutputDoesNotConflictWithHistory(
          parsed.outputPath,
          parsed.historyDir
        );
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

      const report = await captureMonitor(
        rawList,
        parsed.historyDir,
        parsed.concurrency,
        parsed.sitemap
      );
      const rendered = formatMonitor(report, parsed.format);
      await writeOutput(rendered, parsed.outputPath);

      const latestRound = report.rounds.at(-1);
      const failedPages = latestRound
        ? latestRound.pages.filter(
            (page) => page.error !== null || page.counts === null
          ).length
        : 0;
      const latestRegressions = latestRound
        ? latestRound.pages.reduce(
            (sum, page) =>
              page.comparable === true ? sum + page.regressed.length : sum,
            0
          )
        : 0;

      if (failedPages > 0) {
        process.stderr.write(
          `Monitor completed with ${failedPages} of ${latestRound?.pages.length ?? 0} URL(s) failed.\n`
        );
        process.exitCode = 1;
      }
      if (parsed.failOnRegression && latestRegressions > 0) {
        process.stderr.write(
          `Monitor detected ${latestRegressions} comparable check regression(s) in the latest round.\n`
        );
        process.exitCode = 1;
      }
      return;
    }

    case "history": {
      if (parsed.outputPath !== null) {
        await assertOutputDoesNotConflictWithHistory(
          parsed.outputPath,
          parsed.historyDir
        );
      }

      let report: Awaited<ReturnType<typeof readMonitorHistory>>;
      try {
        report = await readMonitorHistory(parsed.historyDir);
      } catch (err) {
        if (err instanceof AuditRequestError) {
          throw err;
        }
        const msg = err instanceof Error ? err.message : String(err);
        throw new AuditRequestError(`Failed to read monitor history: ${msg}`);
      }

      const rendered = formatMonitor(report, parsed.format);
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
