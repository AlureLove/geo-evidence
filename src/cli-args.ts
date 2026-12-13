import { validateHttpUrl } from "./fetcher.js";
import { UsageError } from "./types.js";
import type { OutputFormat } from "./types.js";
import { TOOL_NAME, TOOL_VERSION } from "./version.js";

export type ParsedCliCommand =
  | { kind: "help" }
  | { kind: "version" }
  | {
      kind: "audit";
      url: string;
      format: OutputFormat;
      outputPath: string | null;
    };

const VALID_FORMATS = new Set<OutputFormat>(["text", "json", "html"]);

export function getHelpText(): string {
  return `${TOOL_NAME} v${TOOL_VERSION}

Usage:
  ${TOOL_NAME} audit <url> [--format text|json|html] [--output <file>]
  ${TOOL_NAME} --help
  ${TOOL_NAME} --version

Options:
  --format, -f <format>  Output format: text (default), json, html
  --output, -o <file>    Write report to file instead of stdout
  --help, -h             Show this help message
  --version, -v          Show tool version

Exit codes:
  0  Audit completed (even if checks report warn/fail findings)
  1  Main request, non-HTML response, or output file write failure
  2  CLI usage or argument error
`;
}

export function parseCliArgs(argv: string[]): ParsedCliCommand {
  if (argv.length === 0) {
    throw new UsageError(`Missing command. Run "${TOOL_NAME} --help" for usage.`);
  }

  if (argv.includes("--help") || argv.includes("-h")) {
    return { kind: "help" };
  }

  if (argv.length === 1 && (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "-V")) {
    return { kind: "version" };
  }

  const command = argv[0];
  if (command !== "audit") {
    throw new UsageError(
      `Unknown command "${command}". Expected "audit <url>". Run "${TOOL_NAME} --help" for usage.`
    );
  }

  let format: OutputFormat = "text";
  let outputPath: string | null = null;
  const positionals: string[] = [];

  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i] ?? "";

    if (arg === "--format" || arg === "-f") {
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
      if (!next || next.startsWith("-")) {
        throw new UsageError(`Option ${arg} requires a file path.`);
      }
      i++;
      outputPath = next;
      continue;
    }

    if (arg.startsWith("--output=")) {
      const value = arg.slice("--output=".length);
      if (!value) {
        throw new UsageError("Option --output requires a non-empty file path.");
      }
      outputPath = value;
      continue;
    }

    if (arg.startsWith("-")) {
      throw new UsageError(`Unknown option "${arg}". Run "${TOOL_NAME} --help" for usage.`);
    }

    positionals.push(arg);
  }

  if (positionals.length === 0) {
    throw new UsageError("Missing <url> argument. Usage: geo-evidence audit <url>");
  }

  if (positionals.length > 1) {
    throw new UsageError(
      `Unexpected extra argument "${positionals[1]}". Provide exactly one <url>.`
    );
  }

  const rawUrl = positionals[0] ?? "";
  const validated = validateHttpUrl(rawUrl);

  return {
    kind: "audit",
    url: validated.href,
    format,
    outputPath,
  };
}
