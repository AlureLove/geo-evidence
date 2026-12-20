import {
  DEFAULT_BATCH_CONCURRENCY,
  MAX_BATCH_CONCURRENCY,
  MIN_BATCH_CONCURRENCY,
} from "./batch.js";
import { MAX_SITEMAP_CHILDREN, validateHttpUrl } from "./fetcher.js";
import { UsageError } from "./types.js";
import type { OutputFormat } from "./types.js";
import { TOOL_NAME, TOOL_VERSION } from "./version.js";

export const DEFAULT_RENDER_WAIT_MS = 1000;
export const MIN_RENDER_WAIT_MS = 0;
export const MAX_RENDER_WAIT_MS = 10_000;

type SitemapOptions = { maxSitemapBytes?: number; sitemapChildren?: number };

export type ParsedCliCommand =
  | { kind: "demo"; format: OutputFormat; outputPath: string | null }
  | { kind: "record"; planPath: string; outputPath: string }
  | { kind: "import"; planPath: string; recordsPath: string; outputDir: string; partial?: boolean }
  | { kind: "review-plan"; captureDir: string; factsPath: string; outputPath: string }
  | { kind: "help" }
  | { kind: "version" }
  | {
      kind: "audit";
      sitemap?: SitemapOptions;
      url: string;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "batch";
      sitemap?: SitemapOptions;
      inputPath: string;
      concurrency: number;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "diff";
      beforePath: string;
      afterPath: string;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "render";
      url: string;
      waitMs: number;
      browserPath: string | null;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "collect";
      planPath: string;
      endpoint: string;
      outputDir: string;
    }
  | {
      kind: "matrix";
      planPath: string;
      targetsPath: string;
      budgetPath?: string;
      outputDir: string;
      dryRun: false;
    }
  | {
      kind: "matrix";
      planPath: string;
      targetsPath: string;
      budgetPath?: string;
      outputDir: null;
      dryRun: true;
    }
  | {
      kind: "probe";
      targetsPath: string;
      live: boolean;
      format: "text" | "json";
    }
  | {
      kind: "measure";
      reviewedPath: string;
      baselinePath: string | null;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "trend";
      inputPaths: string[];
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "monitor";
      sitemap?: SitemapOptions;
      inputPath: string;
      historyDir: string;
      concurrency: number;
      failOnRegression: boolean;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "history";
      historyDir: string;
      format: OutputFormat;
      outputPath: string | null;
    };

type Subcommand =
  | "demo"
  | "record"
  | "import"
  | "review-plan"
  | "audit"
  | "batch"
  | "diff"
  | "render"
  | "collect"
  | "matrix"
  | "probe"
  | "measure"
  | "trend"
  | "monitor"
  | "history";

const VALID_COMMANDS = new Set<Subcommand>([
  "demo",
  "record",
  "import",
  "review-plan",
  "audit",
  "batch",
  "diff",
  "render",
  "collect",
  "matrix",
  "probe",
  "measure",
  "trend",
  "monitor",
  "history",
]);
const VALID_FORMATS = new Set<OutputFormat>(["text", "json", "html"]);

function parseIntegerInRange(
  flagName: string,
  rawValue: string,
  min: number,
  max: number
): number {
  if (!/^\d+$/.test(rawValue)) {
    throw new UsageError(
      `Invalid value "${rawValue}" for ${flagName}. Expected an integer between ${min} and ${max}.`
    );
  }
  const parsed = Number.parseInt(rawValue, 10);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new UsageError(
      `Invalid value "${rawValue}" for ${flagName}. Expected an integer between ${min} and ${max}.`
    );
  }
  return parsed;
}

export function getHelpText(): string {
  return `${TOOL_NAME} v${TOOL_VERSION}

Usage:
  ${TOOL_NAME} demo [--format text|json|html] [--output <file>]  (offline, sanitized A/B self-study)
  ${TOOL_NAME} record <web-plan.csv> --output <new-recorder.html>
  ${TOOL_NAME} import <web-plan.csv> <answers.json> [--partial] --output <new-dir>
  ${TOOL_NAME} review-plan <capture-dir> <facts.md> --output <new-plan.csv>
  ${TOOL_NAME} audit <url> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} batch <urls.txt> [--concurrency N] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} diff <before.json> <after.json> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} render <url> [--wait-ms N] [--browser-path <path>] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} collect <plan.csv> --endpoint <url> --output <new-dir>
  ${TOOL_NAME} matrix <plan.csv> --targets <targets.json> [--budget <budget.json>] [--output <new-dir>] [--dry-run]
  ${TOOL_NAME} probe --targets <targets.json> [--live] [--format text|json]
  ${TOOL_NAME} measure <reviewed.csv> [--baseline <old.csv>] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} trend <oldest.csv> <next.csv> [more.csv ...] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} monitor <urls.txt> --history <dir> [--concurrency N] [--fail-on-regression] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} history <dir> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} --help
  ${TOOL_NAME} --version

Options:
  --format, -f <format>     Output format: text (default), json, html (probe: text|json; not supported for collect/matrix/record/import/review-plan)
  --output, -o <path>       Write a report or new review plan, or use a new directory for collect/matrix/import (not supported for probe)
  --max-sitemap-bytes <N>   (audit/batch/monitor) Per sitemap, 1..52428800 bytes (default: 2097152)
  --sitemap-children <N>    (audit/batch/monitor) Inspect 0..10 same-origin sitemaps from the root index and robots.txt (default: 0)
  --concurrency <N>         (batch/monitor) Max concurrent audits: integer 1..8 (default: 3)
  --history <dir>           (monitor) Required history directory for timestamped run snapshots
  --fail-on-regression      (monitor) Exit with code 1 when the latest round has comparable check regressions
  --wait-ms <N>             (render) Extra wait time in ms: integer 0..10000 (default: 1000)
  --browser-path <path>     (render) Explicit Chromium/Chrome executable path
  --endpoint <url>          (collect) Required HTTP(S) endpoint URL (reads GEO_API_KEY from env)
  --targets <targets.json>  (matrix/probe) Required JSON file listing target models and endpoints
  --budget <budget.json>    (matrix) Optional local budget file to estimate USD cost and enforce pre-run limits (estimates do not cap billing)
  --dry-run                 (matrix) Preview target request counts without sending requests or creating output
  --live                    (probe) Send one minimal, potentially billable API call per ready target (default: offline)
  --partial                 (import) Keep missing plan rows as not_run in a new snapshot
  --baseline <old.csv>      (measure) Optional baseline reviewed CSV for before/after comparison
  --help, -h                Show this help message
  --version, -v             Show tool version

Exit codes:
  0  Completed (even if audits, diffs, measure, trend, or history reports have findings, regressions, noncomparable rounds, or past fetch errors)
  1  Request, I/O, validation, malformed input file, budget limit exceeded, runtime error, any failed/missing/skipped item in batch/collect/matrix/probe/monitor, or latest comparable regression with monitor --fail-on-regression
  2  CLI usage, argument, or unsafe output overwrite error
`;
}

export function parseCliArgs(argv: string[]): ParsedCliCommand {
  if (argv.length === 0) {
    throw new UsageError(`Missing command. Run "${TOOL_NAME} --help" for usage.`);
  }

  if (argv.includes("--help") || argv.includes("-h")) {
    return { kind: "help" };
  }

  if (
    argv.length === 1 &&
    (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "-V")
  ) {
    return { kind: "version" };
  }

  const rawCommand = argv[0] ?? "";
  if (!VALID_COMMANDS.has(rawCommand as Subcommand)) {
    throw new UsageError(
      `Unknown command "${rawCommand}". Expected one of: demo, record, import, review-plan, audit, batch, diff, render, collect, matrix, probe, measure, trend, monitor, history. Run "${TOOL_NAME} --help" for usage.`
    );
  }
  const command = rawCommand as Subcommand;

  let format: OutputFormat = "text";
  let outputPath: string | null = null;
  let concurrency = DEFAULT_BATCH_CONCURRENCY;
  let historyDir: string | null = null;
  let failOnRegression = false;
  let waitMs = DEFAULT_RENDER_WAIT_MS;
  let browserPath: string | null = null;
  let endpoint: string | null = null;
  let targetsPath: string | null = null;
  let budgetPath: string | null = null;
  let dryRun = false;
  const sitemap: SitemapOptions = {};
  let partial = false;
  let live = false;
  let baselinePath: string | null = null;
  const positionals: string[] = [];

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i] ?? "";

    const [flag] = arg.split("=", 1);
    if (flag === "--max-sitemap-bytes" || flag === "--sitemap-children") {
      if (command !== "audit" && command !== "batch" && command !== "monitor") {
        throw new UsageError(`Option ${flag} requires audit, batch or monitor.`);
      }
      const raw = arg === flag ? argv[++i] ?? "" : arg.slice(flag.length + 1);
      if (flag === "--max-sitemap-bytes") {
        sitemap.maxSitemapBytes = parseIntegerInRange(flag, raw, 1, 50 * 1024 * 1024);
      } else {
        sitemap.sitemapChildren = parseIntegerInRange(flag, raw, 0, MAX_SITEMAP_CHILDREN);
      }
      continue;
    }

    if (arg === "--partial" && command === "import") {
      partial = true;
      continue;
    }

    if ((command === "record" || command === "import" || command === "review-plan") &&
        (arg === "--format" || arg === "-f" || arg.startsWith("--format="))) {
      throw new UsageError(`Format options are not supported for ${command}.`);
    }

    if (arg === "--format" || arg === "-f") {
      if (command === "collect" || command === "matrix") {
        throw new UsageError(
          `Option ${arg} is not supported for the "${command}" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new UsageError(
          command === "probe"
            ? `Option ${arg} requires a value (text or json).`
            : `Option ${arg} requires a value (text, json, or html).`
        );
      }
      i++;
      if (command === "probe") {
        if (next !== "text" && next !== "json") {
          throw new UsageError(
            `Invalid format "${next}" for the "probe" command. Expected one of: text, json.`
          );
        }
      } else if (!VALID_FORMATS.has(next as OutputFormat)) {
        throw new UsageError(
          `Invalid format "${next}". Expected one of: text, json, html.`
        );
      }
      format = next as OutputFormat;
      continue;
    }

    if (arg.startsWith("--format=")) {
      if (command === "collect" || command === "matrix") {
        throw new UsageError(
          `Option --format is not supported for the "${command}" command.`
        );
      }
      const value = arg.slice("--format=".length);
      if (command === "probe") {
        if (value !== "text" && value !== "json") {
          throw new UsageError(
            `Invalid format "${value}" for the "probe" command. Expected one of: text, json.`
          );
        }
      } else if (!VALID_FORMATS.has(value as OutputFormat)) {
        throw new UsageError(
          `Invalid format "${value}". Expected one of: text, json, html.`
        );
      }
      format = value as OutputFormat;
      continue;
    }

    if (arg === "--output" || arg === "-o") {
      if (command === "probe") {
        throw new UsageError(
          `Option ${arg} is not supported for the "probe" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError(
          command === "collect" || command === "matrix"
            ? `Option ${arg} requires a non-empty output directory path.`
            : `Option ${arg} requires a file path.`
        );
      }
      i++;
      outputPath = next;
      continue;
    }

    if (arg.startsWith("--output=")) {
      if (command === "probe") {
        throw new UsageError(
          `Option --output is not supported for the "probe" command.`
        );
      }
      const value = arg.slice("--output=".length);
      if (value.trim().length === 0) {
        throw new UsageError(
          command === "collect" || command === "matrix"
            ? "Option --output requires a non-empty output directory path."
            : "Option --output requires a non-empty file path."
        );
      }
      outputPath = value;
      continue;
    }

    if (arg === "--concurrency") {
      if (command !== "batch" && command !== "monitor") {
        throw new UsageError(
          `Option --concurrency is only supported for the "batch" and "monitor" commands.`
        );
      }
      const next = argv[i + 1];
      if (next === undefined) {
        throw new UsageError(
          `Option --concurrency requires an integer value between ${MIN_BATCH_CONCURRENCY} and ${MAX_BATCH_CONCURRENCY}.`
        );
      }
      i++;
      concurrency = parseIntegerInRange(
        "--concurrency",
        next,
        MIN_BATCH_CONCURRENCY,
        MAX_BATCH_CONCURRENCY
      );
      continue;
    }

    if (arg.startsWith("--concurrency=")) {
      if (command !== "batch" && command !== "monitor") {
        throw new UsageError(
          `Option --concurrency is only supported for the "batch" and "monitor" commands.`
        );
      }
      const value = arg.slice("--concurrency=".length);
      concurrency = parseIntegerInRange(
        "--concurrency",
        value,
        MIN_BATCH_CONCURRENCY,
        MAX_BATCH_CONCURRENCY
      );
      continue;
    }

    if (arg === "--history") {
      if (command !== "monitor") {
        throw new UsageError(
          `Option --history is only supported for the "monitor" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError("Option --history requires a non-empty directory path.");
      }
      i++;
      historyDir = next;
      continue;
    }

    if (arg.startsWith("--history=")) {
      if (command !== "monitor") {
        throw new UsageError(
          `Option --history is only supported for the "monitor" command.`
        );
      }
      const value = arg.slice("--history=".length);
      if (value.trim().length === 0) {
        throw new UsageError("Option --history requires a non-empty directory path.");
      }
      historyDir = value;
      continue;
    }

    if (arg === "--fail-on-regression") {
      if (command !== "monitor") {
        throw new UsageError(
          `Option --fail-on-regression is only supported for the "monitor" command.`
        );
      }
      failOnRegression = true;
      continue;
    }

    if (arg === "--wait-ms") {
      if (command !== "render") {
        throw new UsageError(
          `Option --wait-ms is only supported for the "render" command.`
        );
      }
      const next = argv[i + 1];
      if (next === undefined) {
        throw new UsageError(
          `Option --wait-ms requires an integer value between ${MIN_RENDER_WAIT_MS} and ${MAX_RENDER_WAIT_MS}.`
        );
      }
      i++;
      waitMs = parseIntegerInRange(
        "--wait-ms",
        next,
        MIN_RENDER_WAIT_MS,
        MAX_RENDER_WAIT_MS
      );
      continue;
    }

    if (arg.startsWith("--wait-ms=")) {
      if (command !== "render") {
        throw new UsageError(
          `Option --wait-ms is only supported for the "render" command.`
        );
      }
      const value = arg.slice("--wait-ms=".length);
      waitMs = parseIntegerInRange(
        "--wait-ms",
        value,
        MIN_RENDER_WAIT_MS,
        MAX_RENDER_WAIT_MS
      );
      continue;
    }

    if (arg === "--browser-path") {
      if (command !== "render") {
        throw new UsageError(
          `Option --browser-path is only supported for the "render" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError("Option --browser-path requires a non-empty file path.");
      }
      i++;
      browserPath = next;
      continue;
    }

    if (arg.startsWith("--browser-path=")) {
      if (command !== "render") {
        throw new UsageError(
          `Option --browser-path is only supported for the "render" command.`
        );
      }
      const value = arg.slice("--browser-path=".length);
      if (value.trim().length === 0) {
        throw new UsageError("Option --browser-path requires a non-empty file path.");
      }
      browserPath = value;
      continue;
    }

    if (arg === "--endpoint") {
      if (command !== "collect") {
        throw new UsageError(
          `Option --endpoint is only supported for the "collect" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError(
          "Option --endpoint requires an http:// or https:// URL."
        );
      }
      i++;
      endpoint = next;
      continue;
    }

    if (arg.startsWith("--endpoint=")) {
      if (command !== "collect") {
        throw new UsageError(
          `Option --endpoint is only supported for the "collect" command.`
        );
      }
      const value = arg.slice("--endpoint=".length);
      if (value.trim().length === 0) {
        throw new UsageError(
          "Option --endpoint requires an http:// or https:// URL."
        );
      }
      endpoint = value;
      continue;
    }

    if (arg === "--targets") {
      if (command !== "matrix" && command !== "probe") {
        throw new UsageError(
          `Option --targets is only supported for the "matrix" and "probe" commands.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError("Option --targets requires a non-empty file path.");
      }
      i++;
      targetsPath = next;
      continue;
    }

    if (arg.startsWith("--targets=")) {
      if (command !== "matrix" && command !== "probe") {
        throw new UsageError(
          `Option --targets is only supported for the "matrix" and "probe" commands.`
        );
      }
      const value = arg.slice("--targets=".length);
      if (value.trim().length === 0) {
        throw new UsageError("Option --targets requires a non-empty file path.");
      }
      targetsPath = value;
      continue;
    }

    if (arg === "--budget") {
      if (command !== "matrix") {
        throw new UsageError(
          `Option --budget is only supported for the "matrix" command.`
        );
      }
      if (budgetPath !== null) {
        throw new UsageError(
          `Option --budget may only be specified once for the "matrix" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError("Option --budget requires a non-empty file path.");
      }
      i++;
      budgetPath = next;
      continue;
    }

    if (arg.startsWith("--budget=")) {
      if (command !== "matrix") {
        throw new UsageError(
          `Option --budget is only supported for the "matrix" command.`
        );
      }
      if (budgetPath !== null) {
        throw new UsageError(
          `Option --budget may only be specified once for the "matrix" command.`
        );
      }
      const value = arg.slice("--budget=".length);
      if (value.trim().length === 0) {
        throw new UsageError("Option --budget requires a non-empty file path.");
      }
      budgetPath = value;
      continue;
    }

    if (arg === "--dry-run") {
      if (command !== "matrix") {
        throw new UsageError(
          `Option --dry-run is only supported for the "matrix" command.`
        );
      }
      dryRun = true;
      continue;
    }

    if (arg === "--live") {
      if (command !== "probe") {
        throw new UsageError(
          `Option --live is only supported for the "probe" command.`
        );
      }
      live = true;
      continue;
    }

    if (arg === "--baseline") {
      if (command !== "measure") {
        throw new UsageError(
          `Option --baseline is only supported for the "measure" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError("Option --baseline requires a non-empty file path.");
      }
      i++;
      baselinePath = next;
      continue;
    }

    if (arg.startsWith("--baseline=")) {
      if (command !== "measure") {
        throw new UsageError(
          `Option --baseline is only supported for the "measure" command.`
        );
      }
      const value = arg.slice("--baseline=".length);
      if (value.trim().length === 0) {
        throw new UsageError("Option --baseline requires a non-empty file path.");
      }
      baselinePath = value;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new UsageError(
        `Unknown option "${arg}". Run "${TOOL_NAME} --help" for usage.`
      );
    }

    positionals.push(arg);
  }

  switch (command) {
    case "demo": {
      if (positionals.length) throw new UsageError("demo uses bundled examples and takes no inputs.");
      return { kind: "demo", format, outputPath };
    }

    case "record": {
      const [planPath] = positionals;
      if (positionals.length !== 1 || !planPath?.trim() || !outputPath?.trim()) {
        throw new UsageError("record requires one plan and a new --output HTML path.");
      }
      return { kind: "record", planPath, outputPath };
    }
    case "import":
    case "review-plan": {
      const [first, second] = positionals;
      if (positionals.length !== 2 || !first?.trim() || !second?.trim() || !outputPath?.trim()) {
        throw new UsageError(`${command} requires two inputs and a new --output path.`);
      }
      return command === "import"
        ? { kind: "import", planPath: first, recordsPath: second, outputDir: outputPath, ...(partial ? { partial } : {}) }
        : { kind: "review-plan", captureDir: first, factsPath: second, outputPath };
    }

    case "audit": {
      if (positionals.length === 0) {
        throw new UsageError(`Missing <url> argument. Usage: ${TOOL_NAME} audit <url>`);
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <url>.`
        );
      }
      const validated = validateHttpUrl(positionals[0] ?? "");
      return {
        kind: "audit",
        ...(Object.keys(sitemap).length ? { sitemap } : {}),
        url: validated.href,
        format,
        outputPath,
      };
    }

    case "batch": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <urls.txt> argument. Usage: ${TOOL_NAME} batch <urls.txt>`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <urls.txt> file.`
        );
      }
      const inputPath = positionals[0] ?? "";
      if (inputPath.trim().length === 0) {
        throw new UsageError(
          `Missing <urls.txt> argument. Usage: ${TOOL_NAME} batch <urls.txt>`
        );
      }
      return {
        kind: "batch",
        ...(Object.keys(sitemap).length ? { sitemap } : {}),
        inputPath,
        concurrency,
        format,
        outputPath,
      };
    }

    case "diff": {
      if (positionals.length < 2) {
        throw new UsageError(
          `Missing <before.json> and <after.json> arguments. Usage: ${TOOL_NAME} diff <before.json> <after.json>`
        );
      }
      if (positionals.length > 2) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[2]}". Provide exactly two files: <before.json> <after.json>.`
        );
      }
      const beforePath = positionals[0] ?? "";
      const afterPath = positionals[1] ?? "";
      if (beforePath.trim().length === 0 || afterPath.trim().length === 0) {
        throw new UsageError(
          `Missing <before.json> and <after.json> arguments. Usage: ${TOOL_NAME} diff <before.json> <after.json>`
        );
      }
      return {
        kind: "diff",
        beforePath,
        afterPath,
        format,
        outputPath,
      };
    }

    case "render": {
      if (positionals.length === 0) {
        throw new UsageError(`Missing <url> argument. Usage: ${TOOL_NAME} render <url>`);
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <url>.`
        );
      }
      const validated = validateHttpUrl(positionals[0] ?? "");
      return {
        kind: "render",
        url: validated.href,
        waitMs,
        browserPath,
        format,
        outputPath,
      };
    }

    case "collect": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <plan.csv> argument. Usage: ${TOOL_NAME} collect <plan.csv> --endpoint <url> --output <new-dir>`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <plan.csv> file.`
        );
      }
      const planPath = positionals[0] ?? "";
      if (planPath.trim().length === 0) {
        throw new UsageError(
          `Missing <plan.csv> argument. Usage: ${TOOL_NAME} collect <plan.csv> --endpoint <url> --output <new-dir>`
        );
      }
      if (endpoint === null) {
        throw new UsageError(
          `Missing required option --endpoint <url> for the "collect" command.`
        );
      }
      let validatedEndpoint: URL;
      try {
        validatedEndpoint = validateHttpUrl(endpoint);
      } catch {
        throw new UsageError("Invalid --endpoint. Provide a complete HTTP or HTTPS URL without credentials.");
      }
      if (outputPath === null || outputPath.trim().length === 0) {
        throw new UsageError(
          `Missing required option --output <new-dir> for the "collect" command.`
        );
      }
      return {
        kind: "collect",
        planPath,
        endpoint: validatedEndpoint.href,
        outputDir: outputPath,
      };
    }

    case "matrix": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <plan.csv> argument. Usage: ${TOOL_NAME} matrix <plan.csv> --targets <targets.json> [--budget <budget.json>] [--output <new-dir>] [--dry-run]`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <plan.csv> file.`
        );
      }
      const planPath = positionals[0] ?? "";
      if (planPath.trim().length === 0) {
        throw new UsageError(
          `Missing <plan.csv> argument. Usage: ${TOOL_NAME} matrix <plan.csv> --targets <targets.json> [--budget <budget.json>] [--output <new-dir>] [--dry-run]`
        );
      }
      if (targetsPath === null) {
        throw new UsageError(
          `Missing required option --targets <targets.json> for the "matrix" command.`
        );
      }
      // Disallow specifying an output directory in preview mode to avoid implying that files will be written to disk.
      if (dryRun && outputPath !== null) {
        throw new UsageError(
          `Option --output cannot be used with --dry-run for the "matrix" command.`
        );
      }
      if (dryRun) {
        return budgetPath !== null
          ? {
              kind: "matrix",
              planPath,
              targetsPath,
              budgetPath,
              outputDir: null,
              dryRun: true,
            }
          : {
              kind: "matrix",
              planPath,
              targetsPath,
              outputDir: null,
              dryRun: true,
            };
      }
      if (outputPath === null || outputPath.trim().length === 0) {
        throw new UsageError(
          `Missing required option --output <new-dir> for the "matrix" command (or pass --dry-run to preview).`
        );
      }
      return budgetPath !== null
        ? {
            kind: "matrix",
            planPath,
            targetsPath,
            budgetPath,
            outputDir: outputPath,
            dryRun: false,
          }
        : {
            kind: "matrix",
            planPath,
            targetsPath,
            outputDir: outputPath,
            dryRun: false,
          };
    }

    case "probe": {
      if (positionals.length > 0) {
        throw new UsageError(
          `Unexpected argument "${positionals[0] ?? ""}". The "probe" command does not accept positional arguments. Usage: ${TOOL_NAME} probe --targets <targets.json> [--live] [--format text|json]`
        );
      }
      if (targetsPath === null) {
        throw new UsageError(
          `Missing required option --targets <targets.json> for the "probe" command.`
        );
      }
      const probeFormat: "text" | "json" = format === "json" ? "json" : "text";
      return {
        kind: "probe",
        targetsPath,
        live,
        format: probeFormat,
      };
    }

    case "measure": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <reviewed.csv> argument. Usage: ${TOOL_NAME} measure <reviewed.csv> [--baseline <old.csv>]`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <reviewed.csv> file.`
        );
      }
      const reviewedPath = positionals[0] ?? "";
      if (reviewedPath.trim().length === 0) {
        throw new UsageError(
          `Missing <reviewed.csv> argument. Usage: ${TOOL_NAME} measure <reviewed.csv> [--baseline <old.csv>]`
        );
      }
      return {
        kind: "measure",
        reviewedPath,
        baselinePath,
        format,
        outputPath,
      };
    }

    case "trend": {
      if (positionals.length < 2) {
        throw new UsageError(
          `Missing reviewed CSV arguments. Usage: ${TOOL_NAME} trend <oldest.csv> <next.csv> [more.csv ...]`
        );
      }
      if (positionals.some((item) => item.trim().length === 0)) {
        throw new UsageError(
          `Missing reviewed CSV arguments. Usage: ${TOOL_NAME} trend <oldest.csv> <next.csv> [more.csv ...]`
        );
      }
      return {
        kind: "trend",
        inputPaths: [...positionals],
        format,
        outputPath,
      };
    }

    case "monitor": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <urls.txt> argument. Run "${TOOL_NAME} --help" for usage.`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one <urls.txt> file.`
        );
      }
      const inputPath = positionals[0] ?? "";
      if (inputPath.trim().length === 0) {
        throw new UsageError(
          `Missing <urls.txt> argument. Run "${TOOL_NAME} --help" for usage.`
        );
      }
      if (historyDir === null || historyDir.trim().length === 0) {
        throw new UsageError(
          `Missing required option --history <dir> for the "monitor" command.`
        );
      }
      return {
        kind: "monitor",
        ...(Object.keys(sitemap).length ? { sitemap } : {}),
        inputPath,
        historyDir,
        concurrency,
        failOnRegression,
        format,
        outputPath,
      };
    }

    case "history": {
      if (positionals.length === 0) {
        throw new UsageError(
          `Missing <dir> argument. Run "${TOOL_NAME} --help" for usage.`
        );
      }
      if (positionals.length > 1) {
        throw new UsageError(
          `Unexpected extra argument "${positionals[1]}". Provide exactly one history directory.`
        );
      }
      const targetHistoryDir = positionals[0] ?? "";
      if (targetHistoryDir.trim().length === 0) {
        throw new UsageError(
          `Missing <dir> argument. Run "${TOOL_NAME} --help" for usage.`
        );
      }
      return {
        kind: "history",
        historyDir: targetHistoryDir,
        format,
        outputPath,
      };
    }
  }
}
