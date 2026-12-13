#!/usr/bin/env node

import { writeFile } from "node:fs/promises";
import { auditUrl } from "./audit.js";
import { getHelpText, parseCliArgs } from "./cli-args.js";
import { formatHtmlReport } from "./formatters/html.js";
import { formatJsonReport } from "./formatters/json.js";
import { formatTextReport } from "./formatters/text.js";
import { AuditRequestError, UsageError } from "./types.js";
import type { AuditReport, OutputFormat } from "./types.js";
import { TOOL_VERSION } from "./version.js";

function renderReport(report: AuditReport, format: OutputFormat): string {
  switch (format) {
    case "json":
      return formatJsonReport(report);
    case "html":
      return formatHtmlReport(report);
    case "text":
      return formatTextReport(report);
  }
}

async function main(): Promise<void> {
  const parsed = parseCliArgs(process.argv.slice(2));

  if (parsed.kind === "help") {
    process.stdout.write(getHelpText());
    return;
  }

  if (parsed.kind === "version") {
    process.stdout.write(`${TOOL_VERSION}\n`);
    return;
  }

  const report = await auditUrl(parsed.url);
  const rendered = renderReport(report, parsed.format);

  if (parsed.outputPath !== null) {
    try {
      await writeFile(parsed.outputPath, rendered, "utf8");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new AuditRequestError(
        `Failed to write output file "${parsed.outputPath}": ${msg}`
      );
    }
    return;
  }

  process.stdout.write(rendered);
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
