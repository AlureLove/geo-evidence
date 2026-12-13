import type { BatchItemResult, BatchReport } from "../batch.js";
import type {
  AuditCounts,
  CheckResult,
  CheckStatus,
  OutputFormat,
  ProbeSummary,
} from "../types.js";
import { TOOL_NAME, TOOL_VERSION } from "../version.js";
import { escapeHtml } from "./html.js";

function aggregateCounts(report: BatchReport): AuditCounts {
  const counts: AuditCounts = {
    total: 0,
    pass: 0,
    warn: 0,
    fail: 0,
    info: 0,
  };
  for (const item of report.results) {
    if (!item.report) {
      continue;
    }
    counts.total += item.report.counts.total;
    counts.pass += item.report.counts.pass;
    counts.warn += item.report.counts.warn;
    counts.fail += item.report.counts.fail;
    counts.info += item.report.counts.info;
  }
  return counts;
}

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

function formatBatchJson(report: BatchReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function formatBatchText(report: BatchReport): string {
  const counts = aggregateCounts(report);
  const lines: string[] = [];

  lines.push(`${TOOL_NAME} v${TOOL_VERSION} batch (schema ${report.schemaVersion})`);
  lines.push(
    `Summary: ${report.total} URLs | ${report.succeeded} succeeded | ${report.failed} failed`
  );
  lines.push(
    `Findings: ${counts.total} checks | ${counts.pass} pass | ${counts.warn} warn | ${counts.fail} fail | ${counts.info} info`
  );

  for (const item of report.results) {
    lines.push("");
    if (!item.report) {
      lines.push(`[ERROR] Line ${item.line}: ${item.url}`);
      lines.push(`  Error: ${item.error ?? "Unknown error"}`);
      continue;
    }

    const r = item.report;
    lines.push(`[OK] Line ${item.line}: ${item.url}`);
    if (r.target.finalUrl !== item.url) {
      lines.push(`  Final URL:   ${r.target.finalUrl}`);
    }
    lines.push(
      `  HTTP Status: ${r.target.status} (${r.target.contentType ?? "no content-type"}, ${r.target.bytesRead} bytes, ${r.target.fetchDurationMs}ms)`
    );
    lines.push(
      `  Counts:      ${r.counts.total} checks | ${r.counts.pass} pass | ${r.counts.warn} warn | ${r.counts.fail} fail | ${r.counts.info} info`
    );
    lines.push("  Checks:");
    for (const check of r.checks) {
      lines.push(
        `    ${formatStatusBadge(check.status)} ${check.id} (${check.category}) — ${check.title}`
      );
      lines.push(`      Summary: ${check.summary}`);
      lines.push(`      Action:  ${check.suggestion}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function renderProbeRow(probe: ProbeSummary): string {
  const statusText = probe.status !== null ? String(probe.status) : "Error";
  return `<tr>
  <td><code>${escapeHtml(probe.url)}</code></td>
  <td>${escapeHtml(statusText)}</td>
  <td><span class="pill pill-neutral">${escapeHtml(probe.classification)}</span></td>
  <td>${escapeHtml(probe.contentType ?? "-")}</td>
  <td>${escapeHtml(probe.error ?? "-")}</td>
</tr>`;
}

function renderCheckCard(check: CheckResult): string {
  const evidenceJson = JSON.stringify(check.evidence, null, 2);
  return `<article class="check-card status-${escapeHtml(check.status)}">
  <div class="check-header">
    <span class="pill pill-${escapeHtml(check.status)}">${escapeHtml(check.status.toUpperCase())}</span>
    <code class="check-id">${escapeHtml(check.id)}</code>
    <span class="check-title">${escapeHtml(check.title)}</span>
    <span class="check-cat">${escapeHtml(check.category)}</span>
  </div>
  <p class="check-summary">${escapeHtml(check.summary)}</p>
  <p class="check-suggestion"><strong>Suggestion:</strong> ${escapeHtml(check.suggestion)}</p>
  <details class="evidence-box">
    <summary>Observed evidence</summary>
    <pre><code>${escapeHtml(evidenceJson)}</code></pre>
  </details>
</article>`;
}

function renderSummaryRow(item: BatchItemResult, index: number): string {
  const anchor = `#page-${index}`;
  if (!item.report) {
    return `<tr>
  <td>${escapeHtml(String(item.line))}</td>
  <td><a href="${anchor}"><code>${escapeHtml(item.url)}</code></a></td>
  <td><span class="pill pill-fail">ERROR</span></td>
  <td>-</td>
  <td>${escapeHtml(item.error ?? "Unknown error")}</td>
</tr>`;
  }

  const c = item.report.counts;
  const countsSummary = `${c.pass} pass · ${c.warn} warn · ${c.fail} fail · ${c.info} info`;
  return `<tr>
  <td>${escapeHtml(String(item.line))}</td>
  <td><a href="${anchor}"><code>${escapeHtml(item.url)}</code></a></td>
  <td><span class="pill pill-pass">OK</span></td>
  <td>${escapeHtml(String(item.report.target.status))}</td>
  <td>${escapeHtml(countsSummary)}</td>
</tr>`;
}

function renderPageDetail(item: BatchItemResult, index: number): string {
  const sectionId = `page-${index}`;

  if (!item.report) {
    return `<section class="panel page-section page-error" id="${sectionId}">
  <div class="page-header">
    <span class="pill pill-fail">ERROR</span>
    <span class="page-line">Line ${escapeHtml(String(item.line))}</span>
    <code>${escapeHtml(item.url)}</code>
  </div>
  <p class="error-message">${escapeHtml(item.error ?? "Unknown error")}</p>
</section>`;
  }

  const r = item.report;
  const redirectHtml =
    r.target.redirectChain.length > 0
      ? `<ol class="redirect-list">${r.target.redirectChain
          .map(
            (hop) =>
              `<li><span class="pill pill-neutral">${escapeHtml(String(hop.status))}</span> <code>${escapeHtml(hop.from)}</code> &rarr; <code>${escapeHtml(hop.to)}</code></li>`
          )
          .join("")}</ol>`
      : `<p class="muted">None (direct response)</p>`;

  const probeRows = [r.probes.robots, r.probes.sitemap, r.probes.llms]
    .map(renderProbeRow)
    .join("\n");

  const checkCards = r.checks.map(renderCheckCard).join("\n");

  return `<section class="panel page-section" id="${sectionId}">
  <div class="page-header">
    <span class="pill pill-pass">OK</span>
    <span class="page-line">Line ${escapeHtml(String(item.line))}</span>
    <code>${escapeHtml(item.url)}</code>
    <span class="page-counts">
      <span class="pill pill-pass">${escapeHtml(String(r.counts.pass))} pass</span>
      <span class="pill pill-warn">${escapeHtml(String(r.counts.warn))} warn</span>
      <span class="pill pill-fail">${escapeHtml(String(r.counts.fail))} fail</span>
      <span class="pill pill-info">${escapeHtml(String(r.counts.info))} info</span>
    </span>
  </div>

  <h3>Target Response</h3>
  <table>
    <tbody>
      <tr><th>Input URL</th><td><code>${escapeHtml(r.target.inputUrl)}</code></td></tr>
      <tr><th>Final URL</th><td><code>${escapeHtml(r.target.finalUrl)}</code></td></tr>
      <tr><th>Final Origin</th><td><code>${escapeHtml(r.target.finalOrigin)}</code></td></tr>
      <tr><th>HTTP Status</th><td>${escapeHtml(String(r.target.status))}</td></tr>
      <tr><th>Content-Type</th><td>${escapeHtml(r.target.contentType ?? "-")}</td></tr>
      <tr><th>Size / Duration</th><td>${escapeHtml(String(r.target.bytesRead))} bytes / ${escapeHtml(String(r.target.fetchDurationMs))} ms</td></tr>
      <tr><th>Redirects</th><td>${redirectHtml}</td></tr>
    </tbody>
  </table>

  <h3>Origin Probes</h3>
  <table>
    <thead>
      <tr>
        <th>Probe URL</th>
        <th>Status</th>
        <th>Classification</th>
        <th>Content-Type</th>
        <th>Error</th>
      </tr>
    </thead>
    <tbody>
      ${probeRows}
    </tbody>
  </table>

  <h3>Checks (${escapeHtml(String(r.checks.length))})</h3>
  <div class="checks-list">
    ${checkCards}
  </div>
</section>`;
}

function formatBatchHtml(report: BatchReport): string {
  const counts = aggregateCounts(report);
  const summaryRows = report.results
    .map((item, idx) => renderSummaryRow(item, idx))
    .join("\n");
  const pageDetails = report.results
    .map((item, idx) => renderPageDetail(item, idx))
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>${escapeHtml(TOOL_NAME)} Batch Report (${escapeHtml(String(report.total))} URLs)</title>
<style>
  :root {
    --bg: #f8fafc;
    --surface: #ffffff;
    --border: #e2e8f0;
    --text: #0f172a;
    --muted: #475569;
    --pass-bg: #dcfce7;
    --pass-fg: #166534;
    --warn-bg: #fef9c3;
    --warn-fg: #854d0e;
    --fail-bg: #fee2e2;
    --fail-fg: #991b1b;
    --info-bg: #e0f2fe;
    --info-fg: #075985;
    --neutral-bg: #f1f5f9;
    --neutral-fg: #334155;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 24px;
    background: var(--bg);
    color: var(--text);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5;
  }
  .container { max-width: 1080px; margin: 0 auto; }
  header {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 20px 24px;
    margin-bottom: 18px;
  }
  h1 { margin: 0 0 6px 0; font-size: 1.45rem; }
  h2 { margin: 24px 0 12px 0; font-size: 1.15rem; }
  h3 { margin: 16px 0 8px 0; font-size: 0.98rem; color: var(--muted); }
  a { color: #0369a1; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .subtitle { color: var(--muted); font-size: 0.92rem; margin: 0; }
  .counts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(115px, 1fr));
    gap: 12px;
    margin: 18px 0;
  }
  .count-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px 14px;
    text-align: center;
  }
  .count-value { font-size: 1.45rem; font-weight: 700; display: block; }
  .count-label { font-size: 0.78rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 18px;
    overflow-x: auto;
  }
  .page-error { border-left: 4px solid #ef4444; }
  .page-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
  }
  .page-line { font-size: 0.85rem; font-weight: 600; color: var(--muted); }
  .page-counts { margin-left: auto; display: flex; flex-wrap: wrap; gap: 6px; }
  .error-message { margin: 8px 0 0 0; color: var(--fail-fg); font-size: 0.92rem; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-weight: 600; white-space: nowrap; }
  tr:last-child td { border-bottom: none; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.86em;
    background: var(--neutral-bg);
    padding: 1px 5px;
    border-radius: 4px;
    word-break: break-all;
  }
  .pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 0.76rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .pill-pass { background: var(--pass-bg); color: var(--pass-fg); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-fg); }
  .pill-fail { background: var(--fail-bg); color: var(--fail-fg); }
  .pill-info { background: var(--info-bg); color: var(--info-fg); }
  .pill-neutral { background: var(--neutral-bg); color: var(--neutral-fg); }
  .check-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 4px solid var(--border);
    border-radius: 8px;
    padding: 12px 16px;
    margin-bottom: 10px;
  }
  .check-card.status-pass { border-left-color: #22c55e; }
  .check-card.status-warn { border-left-color: #eab308; }
  .check-card.status-fail { border-left-color: #ef4444; }
  .check-card.status-info { border-left-color: #0ea5e9; }
  .check-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 6px; }
  .check-title { font-weight: 600; }
  .check-cat { margin-left: auto; font-size: 0.8rem; color: var(--muted); }
  .check-summary { margin: 0 0 6px 0; }
  .check-suggestion { margin: 0 0 8px 0; font-size: 0.9rem; color: var(--muted); }
  .evidence-box summary { cursor: pointer; font-size: 0.85rem; color: var(--muted); user-select: none; }
  .evidence-box pre {
    margin: 8px 0 0 0;
    padding: 12px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 6px;
    overflow-x: auto;
    font-size: 0.82rem;
    line-height: 1.45;
  }
  .evidence-box pre code { background: transparent; padding: 0; color: inherit; word-break: normal; }
  .redirect-list { margin: 0; padding-left: 20px; font-size: 0.88rem; }
  .muted { color: var(--muted); margin: 0; font-size: 0.9rem; }
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>${escapeHtml(TOOL_NAME)} Batch Technical Evidence Report</h1>
    <p class="subtitle">Version ${escapeHtml(TOOL_VERSION)} &middot; Schema ${escapeHtml(report.schemaVersion)}</p>
  </header>

  <section class="counts-grid" aria-label="Batch summary counts">
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.total))}</span><span class="count-label">Total URLs</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.succeeded))}</span><span class="count-label">Succeeded</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.failed))}</span><span class="count-label">Failed</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(counts.pass))}</span><span class="count-label">Checks Pass</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(counts.warn))}</span><span class="count-label">Checks Warn</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(counts.fail))}</span><span class="count-label">Checks Fail</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(counts.info))}</span><span class="count-label">Checks Info</span></div>
  </section>

  <h2>Summary</h2>
  <section class="panel">
    <table>
      <thead>
        <tr>
          <th>Line</th>
          <th>URL</th>
          <th>Status</th>
          <th>HTTP</th>
          <th>Findings / Error</th>
        </tr>
      </thead>
      <tbody>
        ${summaryRows}
      </tbody>
    </table>
  </section>

  <h2>Per-Page Details (${escapeHtml(String(report.results.length))})</h2>
  ${pageDetails}
</div>
</body>
</html>
`;
}

export function formatBatch(report: BatchReport, format: OutputFormat): string {
  switch (format) {
    case "json":
      return formatBatchJson(report);
    case "html":
      return formatBatchHtml(report);
    case "text":
      return formatBatchText(report);
  }
}
