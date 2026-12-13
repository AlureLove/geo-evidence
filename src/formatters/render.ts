import type { CheckChange } from "../diff.js";
import type { RenderReport } from "../render.js";
import type { CheckResult, CheckStatus, OutputFormat } from "../types.js";
import { escapeHtml } from "./html.js";

function formatStatusTag(status: CheckStatus): string {
  return `[${status.toUpperCase()}]`;
}

function formatKindTag(kind: CheckChange["kind"]): string {
  return `[${kind.toUpperCase()}]`;
}

function getChangeMetadata(change: CheckChange): { title: string; category: string } {
  const sample = change.after ?? change.before;
  return {
    title: sample?.title ?? change.id,
    category: sample?.category ?? "unknown",
  };
}

function formatTextSide(label: string, check: CheckResult | null): string {
  if (!check) {
    return `  ${label}: (not present)`;
  }
  return `  ${label}: ${formatStatusTag(check.status)} ${check.summary}`;
}

function formatRenderText(report: RenderReport): string {
  const lines: string[] = [];
  const changed = report.changes.filter((item) => item.kind !== "unchanged");
  const unchanged = report.changes.filter((item) => item.kind === "unchanged");

  lines.push(`geo-evidence render comparison (schema ${report.schemaVersion})`);
  lines.push(`Audited at:   ${report.auditedAt}`);
  lines.push(`Input URL:    ${report.inputUrl}`);
  lines.push(`Initial URL:  ${report.initialUrl}`);
  lines.push(`Final URL:    ${report.finalUrl}`);
  lines.push(`Wait:         ${report.waitMs}ms after DOMContentLoaded`);
  lines.push(`Browser:      ${report.browserVersion}`);
  lines.push("");
  lines.push(
    `Summary: ${report.changes.length} checks | ${changed.length} different | ${unchanged.length} unchanged`
  );

  if (report.warnings.length > 0) {
    lines.push("");
    lines.push("Warnings:");
    for (const warning of report.warnings) {
      lines.push(`  - ${warning}`);
    }
  }

  lines.push("");
  lines.push("Differences:");
  if (changed.length === 0) {
    lines.push("  None (initial HTML and rendered DOM produced identical check results).");
  } else {
    for (const change of changed) {
      const meta = getChangeMetadata(change);
      lines.push(`${formatKindTag(change.kind)} ${change.id} (${meta.category}) — ${meta.title}`);
      lines.push(formatTextSide("Initial ", change.before));
      lines.push(formatTextSide("Rendered", change.after));
    }
  }

  if (unchanged.length > 0) {
    lines.push("");
    lines.push("Unchanged:");
    for (const change of unchanged) {
      const sample = change.after ?? change.before;
      const statusLabel = sample ? formatStatusTag(sample.status) : "[NONE]";
      const summary = sample ? sample.summary : "No check data.";
      lines.push(`  [UNCHANGED] ${change.id} — ${statusLabel} ${summary}`);
    }
  }

  return `${lines.join("\n")}\n`;
}

function renderSideColumn(
  heading: string,
  check: CheckResult | null,
  expandEvidence: boolean
): string {
  if (!check) {
    return `<div class="side-panel">
      <div class="side-header"><strong>${escapeHtml(heading)}</strong><span class="pill pill-neutral">NONE</span></div>
      <p class="muted">Not present in this snapshot.</p>
    </div>`;
  }

  const evidenceJson = JSON.stringify(check.evidence, null, 2);
  const openAttr = expandEvidence ? " open" : "";

  return `<div class="side-panel">
    <div class="side-header">
      <strong>${escapeHtml(heading)}</strong>
      <span class="pill pill-${escapeHtml(check.status)}">${escapeHtml(check.status.toUpperCase())}</span>
    </div>
    <p class="check-summary">${escapeHtml(check.summary)}</p>
    <details class="evidence-box"${openAttr}>
      <summary>Evidence</summary>
      <pre><code>${escapeHtml(evidenceJson)}</code></pre>
    </details>
  </div>`;
}

function renderChangeCard(change: CheckChange, expandEvidence: boolean): string {
  const meta = getChangeMetadata(change);
  return `<article class="change-card kind-${escapeHtml(change.kind)}">
  <div class="change-header">
    <span class="pill pill-kind-${escapeHtml(change.kind)}">${escapeHtml(change.kind.toUpperCase())}</span>
    <code>${escapeHtml(change.id)}</code>
    <span class="change-title">${escapeHtml(meta.title)}</span>
    <span class="change-cat">${escapeHtml(meta.category)}</span>
  </div>
  <div class="compare-grid">
    ${renderSideColumn("Initial HTML", change.before, expandEvidence)}
    ${renderSideColumn("Rendered DOM", change.after, expandEvidence)}
  </div>
</article>`;
}

function formatRenderHtml(report: RenderReport): string {
  const changed = report.changes.filter((item) => item.kind !== "unchanged");
  const unchanged = report.changes.filter((item) => item.kind === "unchanged");

  const warningsHtml =
    report.warnings.length > 0
      ? `<ul class="warning-list">${report.warnings
          .map((warning) => `<li>${escapeHtml(warning)}</li>`)
          .join("")}</ul>`
      : `<p class="muted">None</p>`;

  const changedHtml =
    changed.length > 0
      ? changed.map((item) => renderChangeCard(item, true)).join("\n")
      : `<section class="panel"><p class="muted">No differences detected between initial HTML and rendered DOM.</p></section>`;

  const unchangedHtml =
    unchanged.length > 0
      ? unchanged.map((item) => renderChangeCard(item, false)).join("\n")
      : `<section class="panel"><p class="muted">None</p></section>`;

  const locationChangedNote =
    report.finalUrl !== report.initialUrl
      ? ` <span class="pill pill-warn">LOCATION CHANGED</span>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>geo-evidence Render Comparison — ${escapeHtml(report.finalUrl)}</title>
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
    --changed-bg: #ede9fe;
    --changed-fg: #5b21b6;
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
  .container { max-width: 1120px; margin: 0 auto; }
  header, .panel {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 18px 22px;
    margin-bottom: 18px;
  }
  .panel { overflow-x: auto; }
  h1 { margin: 0 0 6px 0; font-size: 1.45rem; }
  h2 { margin: 22px 0 12px 0; font-size: 1.15rem; }
  .subtitle { color: var(--muted); font-size: 0.92rem; margin: 0 0 12px 0; }
  .warning-box {
    background: var(--warn-bg);
    border-left: 4px solid #ca8a04;
    border-radius: 6px;
    padding: 10px 14px;
    color: var(--warn-fg);
    font-size: 0.9rem;
  }
  .warning-list { margin: 0; padding-left: 18px; }
  .counts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: 12px;
    margin-bottom: 18px;
  }
  .count-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px 14px;
    text-align: center;
  }
  .count-value { font-size: 1.4rem; font-weight: 700; display: block; }
  .count-label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-weight: 600; white-space: nowrap; width: 190px; }
  tr:last-child td, tr:last-child th { border-bottom: none; }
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
    font-size: 0.74rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .pill-pass, .pill-kind-improved { background: var(--pass-bg); color: var(--pass-fg); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-fg); }
  .pill-fail, .pill-kind-regressed, .pill-kind-removed { background: var(--fail-bg); color: var(--fail-fg); }
  .pill-info, .pill-kind-added { background: var(--info-bg); color: var(--info-fg); }
  .pill-kind-changed { background: var(--changed-bg); color: var(--changed-fg); }
  .pill-neutral, .pill-kind-unchanged { background: var(--neutral-bg); color: var(--neutral-fg); }
  .change-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 4px solid var(--border);
    border-radius: 8px;
    padding: 14px 16px;
    margin-bottom: 12px;
  }
  .change-card.kind-changed { border-left-color: #7c3aed; }
  .change-card.kind-improved { border-left-color: #22c55e; }
  .change-card.kind-regressed, .change-card.kind-removed { border-left-color: #ef4444; }
  .change-card.kind-added { border-left-color: #0ea5e9; }
  .change-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
  .change-title { font-weight: 600; }
  .change-cat { margin-left: auto; font-size: 0.8rem; color: var(--muted); }
  .compare-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
    gap: 12px;
  }
  .side-panel {
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 12px;
    min-width: 0;
  }
  .side-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
  .check-summary { margin: 0 0 8px 0; font-size: 0.92rem; }
  .evidence-box summary { cursor: pointer; font-size: 0.84rem; color: var(--muted); user-select: none; }
  .evidence-box pre {
    margin: 8px 0 0 0;
    padding: 10px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 6px;
    overflow-x: auto;
    font-size: 0.8rem;
    line-height: 1.4;
  }
  .evidence-box pre code { background: transparent; padding: 0; color: inherit; word-break: normal; }
  .muted { color: var(--muted); margin: 0; font-size: 0.9rem; }
</style>
</head>
<body>
<div class="container">
  <header>
    <h1>geo-evidence Render Comparison Report</h1>
    <p class="subtitle">Schema ${escapeHtml(report.schemaVersion)} &middot; Chromium ${escapeHtml(report.browserVersion)} &middot; Audited ${escapeHtml(report.auditedAt)}</p>
    <div class="warning-box">
      ${warningsHtml}
    </div>
  </header>

  <section class="counts-grid" aria-label="Render comparison summary">
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.changes.length))}</span><span class="count-label">Checks</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(changed.length))}</span><span class="count-label">Different</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(unchanged.length))}</span><span class="count-label">Unchanged</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(String(report.waitMs))} ms</span><span class="count-label">Wait</span></div>
  </section>

  <h2>Navigation Context</h2>
  <section class="panel">
    <table>
      <tbody>
        <tr><th>Input URL</th><td><code>${escapeHtml(report.inputUrl)}</code></td></tr>
        <tr><th>Initial Response URL</th><td><code>${escapeHtml(report.initialUrl)}</code></td></tr>
        <tr><th>Final DOM URL</th><td><code>${escapeHtml(report.finalUrl)}</code>${locationChangedNote}</td></tr>
        <tr><th>Wait Setting</th><td>${escapeHtml(String(report.waitMs))} ms after DOMContentLoaded</td></tr>
        <tr><th>Browser Version</th><td>${escapeHtml(report.browserVersion)}</td></tr>
      </tbody>
    </table>
  </section>

  <h2>Changed Checks (${escapeHtml(String(changed.length))})</h2>
  <section>
    ${changedHtml}
  </section>

  <h2>Unchanged Checks (${escapeHtml(String(unchanged.length))})</h2>
  <section>
    ${unchangedHtml}
  </section>
</div>
</body>
</html>
`;
}

export function formatRender(report: RenderReport, format: OutputFormat): string {
  switch (format) {
    case "json":
      return `${JSON.stringify(report, null, 2)}\n`;
    case "html":
      return formatRenderHtml(report);
    case "text":
      return formatRenderText(report);
  }
}
