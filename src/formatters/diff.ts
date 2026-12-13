import type { ChangeKind, CheckChange, DiffReport } from "../diff.js";
import { UsageError } from "../types.js";
import type { CheckResult, CheckStatus, OutputFormat } from "../types.js";
import { escapeHtml } from "./html.js";

const DIFF_SCOPE_NOTE =
  "Offline check-by-check evidence diff only. It does not assign a score or infer search indexing, ranking, or AI recommendations.";

const KIND_ORDER: readonly ChangeKind[] = [
  "improved",
  "regressed",
  "changed",
  "added",
  "removed",
  "unchanged",
];

const KIND_LABELS: Record<ChangeKind, string> = {
  improved: "Improved",
  regressed: "Regressed",
  changed: "Changed",
  added: "Added",
  removed: "Removed",
  unchanged: "Unchanged",
};

const KIND_CLASSES: Record<ChangeKind, string> = {
  improved: "improved",
  regressed: "regressed",
  changed: "changed",
  added: "added",
  removed: "removed",
  unchanged: "unchanged",
};

const STATUS_CLASSES: Record<CheckStatus, string> = {
  pass: "pass",
  warn: "warn",
  fail: "fail",
  info: "info",
};

// Recursively sort object keys before displaying evidence so semantically identical records with different key orders are easier to compare.
function sortJsonValue(value: unknown, depth = 0): unknown {
  if (depth > 64 || value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sortJsonValue(item, depth + 1));
  }

  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry !== undefined) {
      Object.defineProperty(sorted, key, {
        value: sortJsonValue(entry, depth + 1),
        enumerable: true,
        configurable: true,
        writable: true,
      });
    }
  }
  return sorted;
}

function formatEvidenceJson(evidence: Record<string, unknown>, pretty: boolean): string {
  const sorted = sortJsonValue(evidence);
  return pretty ? JSON.stringify(sorted, null, 2) : JSON.stringify(sorted);
}

function formatStatusLabel(check: CheckResult | null): string {
  return check ? check.status : "none";
}

function safeKindClass(kind: ChangeKind): string {
  return Object.prototype.hasOwnProperty.call(KIND_CLASSES, kind)
    ? KIND_CLASSES[kind]
    : "neutral";
}

function safeStatusClass(status: CheckStatus): string {
  return Object.prototype.hasOwnProperty.call(STATUS_CLASSES, status)
    ? STATUS_CLASSES[status]
    : "neutral";
}

function renderStatusPill(check: CheckResult | null): string {
  if (!check) {
    return `<span class="pill pill-neutral">NONE</span>`;
  }
  const safeClass = safeStatusClass(check.status);
  return `<span class="pill pill-${safeClass}">${escapeHtml(check.status.toUpperCase())}</span>`;
}

function renderEvidencePane(label: string, check: CheckResult | null): string {
  if (!check) {
    return `<div class="evidence-pane">
      <div class="evidence-pane-header">
        <span class="pane-label">${escapeHtml(label)}</span>
        ${renderStatusPill(null)}
      </div>
      <p class="muted">Not present in this report.</p>
    </div>`;
  }

  const evidenceJson = formatEvidenceJson(check.evidence, true);
  return `<div class="evidence-pane">
    <div class="evidence-pane-header">
      <span class="pane-label">${escapeHtml(label)}</span>
      ${renderStatusPill(check)}
    </div>
    <pre><code>${escapeHtml(evidenceJson)}</code></pre>
  </div>`;
}

function renderChangeCard(change: CheckChange, collapsed: boolean): string {
  const kindClass = safeKindClass(change.kind);
  const title = change.after?.title ?? change.before?.title ?? "";
  const category = change.after?.category ?? change.before?.category ?? "";

  const evidenceComparison = `<div class="evidence-grid">
    ${renderEvidencePane("Before", change.before)}
    ${renderEvidencePane("After", change.after)}
  </div>`;

  const evidenceBody = collapsed
    ? `<details class="evidence-details">
        <summary>Observed evidence (before &amp; after)</summary>
        ${evidenceComparison}
      </details>`
    : evidenceComparison;

  return `<article class="change-card kind-${kindClass}">
    <div class="change-header">
      <span class="pill pill-kind-${kindClass}">${escapeHtml(change.kind.toUpperCase())}</span>
      <code class="check-id">${escapeHtml(change.id)}</code>
      <span class="status-transition">${renderStatusPill(change.before)} <span class="arrow" aria-hidden="true">&rarr;</span> ${renderStatusPill(change.after)}</span>
      <span class="check-title">${escapeHtml(title)}</span>
      ${category ? `<span class="check-cat">${escapeHtml(category)}</span>` : ""}
    </div>
    ${evidenceBody}
  </article>`;
}

export function formatDiffJson(report: DiffReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatDiffText(report: DiffReport): string {
  const lines: string[] = [];

  lines.push(`geo-evidence diff (schema ${report.schemaVersion})`);

  if (report.warnings.length > 0) {
    lines.push("");
    lines.push(`Warnings (${report.warnings.length}):`);
    for (const warning of report.warnings) {
      lines.push(`  ! ${warning}`);
    }
  }

  lines.push("");
  lines.push(
    `Counts: ${KIND_ORDER.map((kind) => `${report.counts[kind]} ${kind}`).join(" | ")}`
  );
  lines.push(
    `Comparable: ${report.comparable ? "yes" : "no (directional labels suppressed)"}`
  );
  lines.push(
    `Before: ${report.before.finalUrl} | auditedAt ${report.before.auditedAt} | v${report.before.version} (schema ${report.before.schemaVersion})`
  );
  lines.push(
    `After:  ${report.after.finalUrl} | auditedAt ${report.after.auditedAt} | v${report.after.version} (schema ${report.after.schemaVersion})`
  );
  lines.push(`Scope:  ${DIFF_SCOPE_NOTE}`);

  const changedItems = report.changes.filter((change) => change.kind !== "unchanged");
  const unchangedItems = report.changes.filter((change) => change.kind === "unchanged");

  lines.push("");
  lines.push(`Changes (${changedItems.length}):`);
  if (changedItems.length === 0) {
    lines.push("  None.");
  } else {
    for (const change of changedItems) {
      const beforeStatus = formatStatusLabel(change.before);
      const afterStatus = formatStatusLabel(change.after);
      const title = change.after?.title ?? change.before?.title ?? "";
      lines.push(
        `[${change.kind.toUpperCase()}] ${change.id} (${beforeStatus} -> ${afterStatus})${title ? ` — ${title}` : ""}`
      );
      lines.push(
        `  Before [${beforeStatus}]: ${change.before ? formatEvidenceJson(change.before.evidence, false) : "(not present)"}`
      );
      lines.push(
        `  After  [${afterStatus}]: ${change.after ? formatEvidenceJson(change.after.evidence, false) : "(not present)"}`
      );
    }
  }

  lines.push("");
  lines.push(`Unchanged (${unchangedItems.length}):`);
  if (unchangedItems.length === 0) {
    lines.push("  None.");
  } else {
    for (const change of unchangedItems) {
      const status = formatStatusLabel(change.after ?? change.before);
      lines.push(`  [UNCHANGED] ${change.id} (${status} -> ${status})`);
    }
  }

  return `${lines.join("\n")}\n`;
}

export function formatDiffHtml(report: DiffReport): string {
  const warningsHtml =
    report.warnings.length > 0
      ? `<section class="warnings-panel" aria-label="Comparability warnings">
          <h2>Warnings (${escapeHtml(String(report.warnings.length))})</h2>
          <ul>
            ${report.warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join("\n")}
          </ul>
        </section>`
      : "";

  const countsHtml = KIND_ORDER.map((kind) => {
    const safeClass = KIND_CLASSES[kind];
    return `<div class="count-box count-${safeClass}">
      <span class="count-value">${escapeHtml(String(report.counts[kind]))}</span>
      <span class="count-label">${escapeHtml(KIND_LABELS[kind])}</span>
    </div>`;
  }).join("\n");

  const changedItems = report.changes.filter((change) => change.kind !== "unchanged");
  const unchangedItems = report.changes.filter((change) => change.kind === "unchanged");

  const changedHtml =
    changedItems.length > 0
      ? changedItems.map((change) => renderChangeCard(change, false)).join("\n")
      : `<div class="panel"><p class="muted">No check status or evidence changes detected.</p></div>`;

  const unchangedHtml =
    unchangedItems.length > 0
      ? unchangedItems.map((change) => renderChangeCard(change, true)).join("\n")
      : `<div class="panel"><p class="muted">No unchanged checks.</p></div>`;

  const comparableBadge = report.comparable
    ? `<span class="pill pill-pass">COMPARABLE</span>`
    : `<span class="pill pill-warn">NOT COMPARABLE &middot; DIRECTION SUPPRESSED</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>geo-evidence Diff Report — ${escapeHtml(report.after.finalUrl)}</title>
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
    --changed-bg: #ede9fe;
    --changed-fg: #5b21b6;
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
  header {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 20px 24px;
    margin-bottom: 18px;
  }
  .header-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 6px; }
  h1 { margin: 0; font-size: 1.45rem; }
  h2 { margin: 24px 0 12px 0; font-size: 1.15rem; }
  .subtitle { color: var(--muted); font-size: 0.92rem; margin: 0 0 12px 0; }
  .scope-note {
    background: var(--neutral-bg);
    border-left: 4px solid #64748b;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 0.9rem;
    color: var(--neutral-fg);
    margin: 0;
  }
  .warnings-panel {
    background: #fffbeb;
    border: 1px solid #f59e0b;
    border-left: 5px solid #d97706;
    border-radius: 10px;
    padding: 16px 20px;
    margin-bottom: 18px;
  }
  .warnings-panel h2 { margin: 0 0 8px 0; color: #92400e; font-size: 1.05rem; }
  .warnings-panel ul { margin: 0; padding-left: 20px; color: #78350f; }
  .warnings-panel li { margin-bottom: 4px; }
  .counts-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
    gap: 12px;
    margin: 18px 0;
  }
  .count-box {
    background: var(--surface);
    border: 1px solid var(--border);
    border-top: 3px solid var(--border);
    border-radius: 8px;
    padding: 12px 14px;
    text-align: center;
  }
  .count-improved { border-top-color: #22c55e; }
  .count-regressed { border-top-color: #ef4444; }
  .count-changed { border-top-color: #8b5cf6; }
  .count-added { border-top-color: #0ea5e9; }
  .count-removed { border-top-color: #f59e0b; }
  .count-unchanged { border-top-color: #94a3b8; }
  .count-value { font-size: 1.5rem; font-weight: 700; display: block; }
  .count-label { font-size: 0.8rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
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
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .pill-pass, .pill-kind-improved { background: var(--pass-bg); color: var(--pass-fg); }
  .pill-warn, .pill-kind-removed { background: var(--warn-bg); color: var(--warn-fg); }
  .pill-fail, .pill-kind-regressed { background: var(--fail-bg); color: var(--fail-fg); }
  .pill-info, .pill-kind-added { background: var(--info-bg); color: var(--info-fg); }
  .pill-kind-changed { background: var(--changed-bg); color: var(--changed-fg); }
  .pill-neutral, .pill-kind-unchanged { background: var(--neutral-bg); color: var(--neutral-fg); }
  .change-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-left: 4px solid var(--border);
    border-radius: 8px;
    padding: 14px 18px;
    margin-bottom: 12px;
  }
  .change-card.kind-improved { border-left-color: #22c55e; }
  .change-card.kind-regressed { border-left-color: #ef4444; }
  .change-card.kind-changed { border-left-color: #8b5cf6; }
  .change-card.kind-added { border-left-color: #0ea5e9; }
  .change-card.kind-removed { border-left-color: #f59e0b; }
  .change-card.kind-unchanged { border-left-color: #94a3b8; }
  .change-header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 10px; }
  .status-transition { display: inline-flex; align-items: center; gap: 4px; }
  .arrow { color: var(--muted); font-weight: 600; }
  .check-title { font-weight: 600; }
  .check-cat { margin-left: auto; font-size: 0.8rem; color: var(--muted); }
  .evidence-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    margin-top: 8px;
  }
  @media (max-width: 720px) {
    .evidence-grid { grid-template-columns: 1fr; }
  }
  .evidence-pane {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 10px 12px;
    background: #f8fafc;
    min-width: 0;
  }
  .evidence-pane-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 8px;
  }
  .pane-label { font-size: 0.82rem; font-weight: 700; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .evidence-pane pre {
    margin: 0;
    padding: 10px;
    background: #0f172a;
    color: #e2e8f0;
    border-radius: 6px;
    overflow-x: auto;
    font-size: 0.8rem;
    line-height: 1.45;
  }
  .evidence-pane pre code { background: transparent; padding: 0; color: inherit; word-break: normal; }
  .evidence-details summary { cursor: pointer; font-size: 0.85rem; color: var(--muted); user-select: none; }
  .muted { color: var(--muted); margin: 0; font-size: 0.88rem; }
</style>
</head>
<body>
<div class="container">
  <header>
    <div class="header-row">
      <h1>geo-evidence Technical Evidence Diff Report</h1>
      ${comparableBadge}
    </div>
    <p class="subtitle">Diff Schema ${escapeHtml(report.schemaVersion)} &middot; ${escapeHtml(String(report.changes.length))} total check(s) compared</p>
    <p class="scope-note">${escapeHtml(DIFF_SCOPE_NOTE)}</p>
  </header>

  ${warningsHtml}

  <section class="counts-grid" aria-label="Diff change counts">
    ${countsHtml}
  </section>

  <h2>Audited Snapshots</h2>
  <section class="panel">
    <table>
      <thead>
        <tr>
          <th>Field</th>
          <th>Before</th>
          <th>After</th>
        </tr>
      </thead>
      <tbody>
        <tr><th>Final URL</th><td><code>${escapeHtml(report.before.finalUrl)}</code></td><td><code>${escapeHtml(report.after.finalUrl)}</code></td></tr>
        <tr><th>Audited At</th><td>${escapeHtml(report.before.auditedAt)}</td><td>${escapeHtml(report.after.auditedAt)}</td></tr>
        <tr><th>Tool Version</th><td>${escapeHtml(report.before.version)}</td><td>${escapeHtml(report.after.version)}</td></tr>
        <tr><th>Schema Version</th><td>${escapeHtml(report.before.schemaVersion)}</td><td>${escapeHtml(report.after.schemaVersion)}</td></tr>
        <tr><th>Check Count</th><td>${escapeHtml(String(report.before.checkCount))}</td><td>${escapeHtml(String(report.after.checkCount))}</td></tr>
      </tbody>
    </table>
  </section>

  <h2>Changes (${escapeHtml(String(changedItems.length))})</h2>
  <section>
    ${changedHtml}
  </section>

  <h2>Unchanged (${escapeHtml(String(unchangedItems.length))})</h2>
  <section>
    ${unchangedHtml}
  </section>
</div>
</body>
</html>
`;
}

export function formatDiff(report: DiffReport, format: OutputFormat): string {
  switch (format) {
    case "json":
      return formatDiffJson(report);
    case "html":
      return formatDiffHtml(report);
    case "text":
      return formatDiffText(report);
    default: {
      const unknownFormat: never = format;
      throw new UsageError(
        `Unsupported diff output format "${String(unknownFormat)}". Expected "text", "json", or "html".`
      );
    }
  }
}
