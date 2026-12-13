import type { AuditReport, CheckResult, ProbeSummary } from "../types.js";

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

export function formatHtmlReport(report: AuditReport): string {
  const redirectHtml =
    report.target.redirectChain.length > 0
      ? `<ol class="redirect-list">${report.target.redirectChain
          .map(
            (hop) =>
              `<li><span class="pill pill-neutral">${escapeHtml(String(hop.status))}</span> <code>${escapeHtml(hop.from)}</code> &rarr; <code>${escapeHtml(hop.to)}</code></li>`
          )
          .join("")}</ol>`
      : "<p class=\"muted\">None (direct response)</p>";

  const probeRows = [
    report.probes.robots,
    report.probes.sitemap,
    report.probes.llms,
  ]
    .map(renderProbeRow)
    .join("\n");

  const checkCards = report.checks.map(renderCheckCard).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>${escapeHtml(report.tool.name)} Report — ${escapeHtml(report.target.finalUrl)}</title>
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
  .container { max-width: 1024px; margin: 0 auto; }
  header {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 20px 24px;
    margin-bottom: 18px;
  }
  h1 { margin: 0 0 6px 0; font-size: 1.45rem; }
  h2 { margin: 24px 0 12px 0; font-size: 1.15rem; }
  .subtitle { color: var(--muted); font-size: 0.92rem; margin: 0 0 12px 0; }
  .scope-note {
    background: var(--neutral-bg);
    border-left: 4px solid #64748b;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 0.9rem;
    color: var(--neutral-fg);
    margin: 12px 0 0 0;
  }
  .counts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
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
  .count-value { font-size: 1.5rem; font-weight: 700; display: block; }
  .count-label { font-size: 0.82rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 18px;
    overflow-x: auto;
  }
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
    padding: 14px 18px;
    margin-bottom: 12px;
  }
  .check-card.status-pass { border-left-color: #22c55e; }
  .check-card.status-warn { border-left-color: #eab308; }
  .check-card.status-fail { border-left-color: #ef4444; }
  .check-card.status-info { border-left-color: #0ea5e9; }
  .check-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 8px; }
  .check-title { font-weight: 600; }
  .check-cat { margin-left: auto; font-size: 0.8rem; color: var(--muted); }
  .check-summary { margin: 0 0 6px 0; }
  .check-suggestion { margin: 0 0 8px 0; font-size: 0.92rem; color: var(--muted); }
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
    <h1>${escapeHtml(report.tool.name)} Technical Evidence Report</h1>
    <p class="subtitle">Version ${escapeHtml(report.tool.version)} &middot; Schema ${escapeHtml(report.schemaVersion)} &middot; Audited ${escapeHtml(report.auditedAt)}</p>
    <p class="scope-note">${escapeHtml(report.scopeNote)}</p>
  </header>

  <section class="counts-grid" aria-label="Check status counts">
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.counts.total))}</span><span class="count-label">Total Checks</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.counts.pass))}</span><span class="count-label">Pass</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.counts.warn))}</span><span class="count-label">Warn</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.counts.fail))}</span><span class="count-label">Fail</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.counts.info))}</span><span class="count-label">Info</span></div>
  </section>

  <h2>Target Response</h2>
  <section class="panel">
    <table>
      <tbody>
        <tr><th>Input URL</th><td><code>${escapeHtml(report.target.inputUrl)}</code></td></tr>
        <tr><th>Final URL</th><td><code>${escapeHtml(report.target.finalUrl)}</code></td></tr>
        <tr><th>Final Origin</th><td><code>${escapeHtml(report.target.finalOrigin)}</code></td></tr>
        <tr><th>HTTP Status</th><td>${escapeHtml(String(report.target.status))}</td></tr>
        <tr><th>Content-Type</th><td>${escapeHtml(report.target.contentType ?? "-")}</td></tr>
        <tr><th>Size / Duration</th><td>${escapeHtml(String(report.target.bytesRead))} bytes / ${escapeHtml(String(report.target.fetchDurationMs))} ms</td></tr>
        <tr><th>Redirects</th><td>${redirectHtml}</td></tr>
      </tbody>
    </table>
  </section>

  <h2>Origin Probes</h2>
  <section class="panel">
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
  </section>

  <h2>Checks (${escapeHtml(String(report.checks.length))})</h2>
  <section>
    ${checkCards}
  </section>
</div>
</body>
</html>
`;
}
