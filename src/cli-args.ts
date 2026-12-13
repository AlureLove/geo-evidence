import {
  DEFAULT_BATCH_CONCURRENCY,
  MAX_BATCH_CONCURRENCY,
  MIN_BATCH_CONCURRENCY,
} from "./batch.js";
import { validateHttpUrl } from "./fetcher.js";
import { UsageError } from "./types.js";
import type { OutputFormat } from "./types.js";
import { TOOL_NAME, TOOL_VERSION } from "./version.js";

export const DEFAULT_RENDER_WAIT_MS = 1000;
export const MIN_RENDER_WAIT_MS = 0;
export const MAX_RENDER_WAIT_MS = 10_000;

export type ParsedCliCommand =
  | { kind: "help" }
  | { kind: "version" }
  | {
      kind: "audit";
      url: string;
      format: OutputFormat;
      outputPath: string | null;
    }
  | {
      kind: "batch";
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
      kind: "measure";
      reviewedPath: string;
      baselinePath: string | null;
      format: OutputFormat;
      outputPath: string | null;
    };

type Subcommand =
  | "audit"
  | "batch"
  | "diff"
  | "render"
  | "collect"
  | "measure";

const VALID_COMMANDS = new Set<Subcommand>([
  "audit",
  "batch",
  "diff",
  "render",
  "collect",
  "measure",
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
  ${TOOL_NAME} audit <url> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} batch <urls.txt> [--concurrency N] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} diff <before.json> <after.json> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} render <url> [--wait-ms N] [--browser-path <path>] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} collect <plan.csv> --endpoint <url> --output <new-dir>
  ${TOOL_NAME} measure <reviewed.csv> [--baseline <old.csv>] [--format text|json|html] [--output <file>]
  ${TOOL_NAME} --help
  ${TOOL_NAME} --version

Options:
  --format, -f <format>     Output format: text (default), json, html (not supported for collect)
  --output, -o <path>       Write report to file, or (collect) required new output directory
  --concurrency <N>         (batch) Max concurrent audits: integer 1..8 (default: 3)
  --wait-ms <N>             (render) Extra wait time in ms: integer 0..10000 (default: 1000)
  --browser-path <path>     (render) Explicit Chromium/Chrome executable path
  --endpoint <url>          (collect) Required HTTP(S) endpoint URL (reads GEO_API_KEY from env)
  --baseline <old.csv>      (measure) Optional baseline reviewed CSV for before/after comparison
  --help, -h                Show this help message
  --version, -v             Show tool version

Exit codes:
  0  Completed (even if audits, diffs, or measure reports have findings, regressions, or noncomparable baselines)
  1  Request, I/O, validation, malformed input file, runtime error, or any failed item in batch/collect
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
      `Unknown command "${rawCommand}". Expected one of: audit, batch, diff, render, collect, measure. Run "${TOOL_NAME} --help" for usage.`
    );
  }
  const command = rawCommand as Subcommand;

  let format: OutputFormat = "text";
  let outputPath: string | null = null;
  let concurrency = DEFAULT_BATCH_CONCURRENCY;
  let waitMs = DEFAULT_RENDER_WAIT_MS;
  let browserPath: string | null = null;
  let endpoint: string | null = null;
  let baselinePath: string | null = null;
  const positionals: string[] = [];

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i] ?? "";

    if (arg === "--format" || arg === "-f") {
      if (command === "collect") {
        throw new UsageError(
          `Option ${arg} is not supported for the "collect" command.`
        );
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new UsageError(`Option ${arg} requires a value (text, json, or html).`);
      }
      i++;
      if (!VALID_FORMATS.has(next as OutputFormat)) {
        throw new UsageError(
          `Invalid format "${next}". Expected one of: text, json, html.`
        );
      }
      format = next as OutputFormat;
      continue;
    }

    if (arg.startsWith("--format=")) {
      if (command === "collect") {
        throw new UsageError(
          `Option --format is not supported for the "collect" command.`
        );
      }
      const value = arg.slice("--format=".length);
      if (!VALID_FORMATS.has(value as OutputFormat)) {
        throw new UsageError(
          `Invalid format "${value}". Expected one of: text, json, html.`
        );
      }
      format = value as OutputFormat;
      continue;
    }

    if (arg === "--output" || arg === "-o") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-") || next.trim().length === 0) {
        throw new UsageError(
          command === "collect"
            ? `Option ${arg} requires a non-empty output directory path.`
            : `Option ${arg} requires a file path.`
        );
      }
      i++;
      outputPath = next;
      continue;
    }

    if (arg.startsWith("--output=")) {
      const value = arg.slice("--output=".length);
      if (value.trim().length === 0) {
        throw new UsageError(
          command === "collect"
            ? "Option --output requires a non-empty output directory path."
            : "Option --output requires a non-empty file path."
        );
      }
      outputPath = value;
      continue;
    }

    if (arg === "--concurrency") {
      if (command !== "batch") {
        throw new UsageError(
          `Option --concurrency is only supported for the "batch" command.`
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
      if (command !== "batch") {
        throw new UsageError(
          `Option --concurrency is only supported for the "batch" command.`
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
  }
}
