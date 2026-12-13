import type { AuditReport, CheckStatus } from "../types.js";

function formatStatusBadge(status: CheckStatus): string {
  switch (status) {
    case "pass":
      return "[PASS]";
    case "warn":
      return "[WARN]";
    case "fail":
      return "[FAIL]";
    case "info":
      return "[INFO]";
  }
}

export function formatTextReport(report: AuditReport): string {
  const lines: string[] = [];

  lines.push(`${report.tool.name} v${report.tool.version} (schema ${report.schemaVersion})`);
  lines.push(`Audited at:   ${report.auditedAt}`);
  lines.push(`Input URL:    ${report.target.inputUrl}`);
  lines.push(`Final URL:    ${report.target.finalUrl}`);
  lines.push(
    `HTTP Status:  ${report.target.status} (${report.target.contentType ?? "no content-type"}, ${report.target.bytesRead} bytes, ${report.target.fetchDurationMs}ms)`
  );

  if (report.target.redirectChain.length > 0) {
    lines.push(`Redirects:    ${report.target.redirectChain.length}`);
    for (const hop of report.target.redirectChain) {
      lines.push(`  - [${hop.status}] ${hop.from} -> ${hop.to}`);
    }
  }

  lines.push("");
  lines.push(`Scope: ${report.scopeNote}`);
  lines.push("");
  lines.push(
    `Summary: ${report.counts.total} checks | ${report.counts.pass} pass | ${report.counts.warn} warn | ${report.counts.fail} fail | ${report.counts.info} info`
  );

  lines.push("");
  lines.push("Origin probes:");
  for (const probe of [report.probes.robots, report.probes.sitemap, report.probes.llms]) {
    const statusLabel = probe.status !== null ? `HTTP ${probe.status}` : "ERR";
    const errSuffix = probe.error ? ` (${probe.error})` : "";
    lines.push(`  - ${probe.url} -> ${statusLabel} [${probe.classification}]${errSuffix}`);
  }

  lines.push("");
  lines.push("Checks:");
  for (const check of report.checks) {
    lines.push(`${formatStatusBadge(check.status)} ${check.id} (${check.category}) — ${check.title}`);
    lines.push(`  Summary: ${check.summary}`);
    lines.push(`  Action:  ${check.suggestion}`);
  }

  return `${lines.join("\n")}\n`;
}
