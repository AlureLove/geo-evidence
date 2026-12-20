import type {
  Group,
  MeasurementReport,
  Metric,
  MetricKey,
  Summary,
} from "../measure.js";
import { UsageError } from "../types.js";
import type { OutputFormat } from "../types.js";
import { TOOL_NAME } from "../version.js";
import { escapeHtml } from "./html.js";

export const MEASURE_SCOPE_NOTE =
  "Observed prompt-run measurement summary only. Repeated runs are correlated rather than independent customer surveys, and before/after differences are observational and do not establish causality.";

const METRIC_ORDER: readonly MetricKey[] = [
  "mention",
  "recommendation",
  "wrongRecommendation",
  "officialCitation",
  "accuracy",
  "coverage",
];

const METRIC_LABELS: Record<MetricKey, string> = {
  mention: "Mention rate",
  recommendation: "Valid recommendation rate",
  wrongRecommendation: "Wrong recommendation rate",
  officialCitation: "Official site citation rate",
  accuracy: "Fact accuracy rate",
  coverage: "Fact coverage rate",
};

const STATUS_ORDER = ["valid", "error", "not_run", "incomparable"] as const;
type RunStatusKey = (typeof STATUS_ORDER)[number];

const STATUS_LABELS: Record<RunStatusKey, string> = {
  valid: "Valid",
  error: "Error",
  not_run: "Not run",
  incomparable: "Incomparable",
};

interface AlignedGroup {
  label: string;
  baseline: Summary | null;
  current: Summary | null;
}

function alignGroups(
  currentGroups: Group[],
  baselineGroups: Group[]
): AlignedGroup[] {
  const baselineByLabel = new Map<string, Summary>();
  for (const group of baselineGroups) {
    if (!baselineByLabel.has(group.label)) {
      baselineByLabel.set(group.label, group.summary);
    }
  }

  const seen = new Set<string>();
  const aligned: AlignedGroup[] = [];

  for (const group of currentGroups) {
    seen.add(group.label);
    aligned.push({
      label: group.label,
      baseline: baselineByLabel.get(group.label) ?? null,
      current: group.summary,
    });
  }

  for (const group of baselineGroups) {
    if (!seen.has(group.label)) {
      seen.add(group.label);
      aligned.push({
        label: group.label,
        baseline: group.summary,
        current: null,
      });
    }
  }

  return aligned;
}

function formatRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) {
    return "N/A";
  }
  const pct = Math.round(rate * 1000) / 10;
  return `${(pct === 0 ? 0 : pct).toFixed(1)}%`;
}

function formatRatio(metric: Metric | null): string {
  if (!metric) {
    return "N/A";
  }
  return `${metric.numerator}/${metric.denominator}`;
}

function formatMetricCompact(metric: Metric | null): string {
  if (!metric) {
    return "N/A";
  }
  return `${metric.numerator}/${metric.denominator} (${formatRate(metric.rate)})`;
}

function formatDeltaPp(delta: number | null): string {
  if (delta === null || !Number.isFinite(delta)) {
    return "N/A";
  }
  const rounded = Math.round(delta * 10) / 10;
  if (rounded === 0) {
    return "0.0 pp";
  }
  const sign = rounded > 0 ? "+" : "";
  return `${sign}${rounded.toFixed(1)} pp`;
}

function getOverallDelta(
  report: MeasurementReport,
  key: MetricKey
): number | null {
  if (report.comparable !== true || report.deltaPp === null) {
    return null;
  }
  const value = report.deltaPp[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function getGroupDelta(
  comparable: boolean | null,
  baselineMetric: Metric | null,
  currentMetric: Metric | null
): number | null {
  // Compute grouped percentage-point deltas only when runs are comparable overall and both denominators are valid to avoid misleading direction signals.
  if (
    comparable !== true ||
    baselineMetric === null ||
    currentMetric === null ||
    baselineMetric.unknownIds.length > 0 ||
    currentMetric.unknownIds.length > 0 ||
    baselineMetric.rate === null ||
    currentMetric.rate === null ||
    !Number.isFinite(baselineMetric.rate) ||
    !Number.isFinite(currentMetric.rate)
  ) {
    return null;
  }
  return (currentMetric.rate - baselineMetric.rate) * 100;
}

function formatIdListText(ids: string[]): string {
  return ids.length > 0 ? ids.join(", ") : "none";
}

function formatStatusesText(summary: Summary): string {
  return STATUS_ORDER.map(
    (status) => `${status} ${summary.statuses[status]}`
  ).join(", ");
}

function exclusionLines(report: MeasurementReport): string[] {
  const lines: string[] = [];
  for (const [scope, summary] of [["Baseline", report.baseline], ["Current", report.current]] as const) {
    for (const { runId, status, reason } of summary?.exclusionReasons ?? []) {
      lines.push(`${scope} · ${runId} (${status}) — ${reason}`.replace(/[\u0000-\u001f\u007f-\u009f]/g, " "));
    }
  }
  return lines;
}

function appendSummaryLines(
  lines: string[],
  prefix: string,
  label: string,
  summary: Summary | null
): void {
  if (!summary) {
    lines.push(`${prefix}${label}: (not present)`);
    return;
  }
  lines.push(
    `${prefix}${label}: ${summary.total} runs | ${summary.uniquePrompts} unique prompts | ${formatStatusesText(summary)} | unverifiable claims ${summary.unverifiableClaims} | excluded ${summary.excludedIds.length}`
  );
  lines.push(
    `${prefix}  ${label} excluded IDs: ${formatIdListText(summary.excludedIds)}`
  );
}

function appendMetricLines(
  lines: string[],
  indent: string,
  hasBaseline: boolean,
  baseline: Summary | null,
  current: Summary | null,
  getDelta: (key: MetricKey) => number | null
): void {
  for (const key of METRIC_ORDER) {
    const label = METRIC_LABELS[key];
    const currMetric = current ? current.metrics[key] : null;
    const baseMetric = baseline ? baseline.metrics[key] : null;

    if (!hasBaseline) {
      const unknownCount = currMetric ? currMetric.unknownIds.length : 0;
      lines.push(
        `${indent}${label}: ${formatMetricCompact(currMetric)} | unknowns: ${unknownCount}`
      );
      if (currMetric) {
        lines.push(
          `${indent}  IDs: num=[${formatIdListText(currMetric.numeratorIds)}] den=[${formatIdListText(currMetric.denominatorIds)}] unknown=[${formatIdListText(currMetric.unknownIds)}]`
        );
      }
      continue;
    }

    const deltaText = formatDeltaPp(getDelta(key));
    const baseUnknown = baseMetric ? String(baseMetric.unknownIds.length) : "N/A";
    const currUnknown = currMetric ? String(currMetric.unknownIds.length) : "N/A";
    lines.push(
      `${indent}${label}: Before ${formatMetricCompact(baseMetric)} | After ${formatMetricCompact(currMetric)} | Delta ${deltaText} | Unknowns ${baseUnknown} -> ${currUnknown}`
    );
    lines.push(
      `${indent}  Before IDs: ${
        baseMetric
          ? `num=[${formatIdListText(baseMetric.numeratorIds)}] den=[${formatIdListText(baseMetric.denominatorIds)}] unknown=[${formatIdListText(baseMetric.unknownIds)}]`
          : "(not present)"
      }`
    );
    lines.push(
      `${indent}  After IDs:  ${
        currMetric
          ? `num=[${formatIdListText(currMetric.numeratorIds)}] den=[${formatIdListText(currMetric.denominatorIds)}] unknown=[${formatIdListText(currMetric.unknownIds)}]`
          : "(not present)"
      }`
    );
  }
}

export function formatMeasurementJson(report: MeasurementReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatMeasurementText(report: MeasurementReport): string {
  const lines: string[] = [];
  const hasBaseline = report.baseline !== null;

  if (report.demo) {
    lines.push(
      "Offline self-study demo · GEO Evidence Round A (v0.9.0, 2026-12-14 JST) vs Round B (v0.15.2, 2026-12-20 JST)"
    );
    lines.push(
      "Study note: Actual Gemini API (gemini-3.1-flash-lite, Google Search) self-study using sanitized labels only (no raw answers). Deltas are suppressed because Round B retains 3 discovery timeouts as errors (partial samples are not directly comparable) and multiple docs, release, and indexing factors changed between rounds; no causal or traffic claims."
    );
  }
  lines.push(`${TOOL_NAME} measure (schema ${report.schemaVersion})`);
  lines.push(`Scope: ${MEASURE_SCOPE_NOTE}`);

  if (!hasBaseline) {
    lines.push("Comparison: single snapshot (no baseline provided)");
  } else if (report.comparable === true) {
    lines.push("Comparison: baseline vs current | Comparable: yes");
  } else {
    lines.push(
      "Comparison: baseline vs current | Comparable: no (pp deltas suppressed)"
    );
  }

  if (report.warnings.length > 0) {
    lines.push("");
    lines.push(`Warnings (${report.warnings.length}):`);
    for (const warning of report.warnings) {
      lines.push(`  ! ${warning}`);
    }
  }

  lines.push("");
  lines.push("Sample & Statuses:");
  if (hasBaseline) {
    appendSummaryLines(lines, "  ", "Baseline", report.baseline);
  }
  appendSummaryLines(lines, "  ", "Current", report.current);
  for (const line of exclusionLines(report)) lines.push("  " + line);

  lines.push("");
  lines.push(hasBaseline ? "Metrics (Baseline -> Current):" : "Metrics:");
  appendMetricLines(
    lines,
    "  ",
    hasBaseline,
    report.baseline,
    report.current,
    (key) => getOverallDelta(report, key)
  );

  const alignedGroups = alignGroups(report.groups, report.baselineGroups);
  lines.push("");
  lines.push(`Groups (${alignedGroups.length}):`);
  if (alignedGroups.length === 0) {
    lines.push("  None.");
  } else {
    for (const group of alignedGroups) {
      let presenceTag = "";
      if (hasBaseline && group.baseline === null) {
        presenceTag = " [current only]";
      } else if (hasBaseline && group.current === null) {
        presenceTag = " [baseline only]";
      }
      lines.push("");
      lines.push(`  Group: ${group.label}${presenceTag}`);
      if (hasBaseline) {
        appendSummaryLines(lines, "    ", "Baseline", group.baseline);
      }
      appendSummaryLines(lines, "    ", "Current", group.current);
      appendMetricLines(
        lines,
        "    ",
        hasBaseline,
        group.baseline,
        group.current,
        (key) =>
          getGroupDelta(
            report.comparable,
            group.baseline ? group.baseline.metrics[key] : null,
            group.current ? group.current.metrics[key] : null
          )
      );
    }
  }

  if (report.demo) {
    lines.push("");
    lines.push(
      "Next steps (first run — separate from this self-study, no API key needed):"
    );
    lines.push(
      "  1. Audit a public page (inspects static HTML & sitemap, not proof of indexing):"
    );
    lines.push(
      `     ${TOOL_NAME} audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html`
    );
    lines.push(
      "  2. Check one real answer manually (requires a source checkout for examples/first-run/plan.csv; ask B1 in a fresh Gemini web chat, then verify against LICENSE):"
    );
    lines.push(
      "     git clone https://github.com/AlureLove/geo-evidence.git && cd geo-evidence && npm ci && npm run build"
    );
    lines.push(
      "     node dist/cli.js record examples/first-run/plan.csv -o first-question.html"
    );
    lines.push(
      "  3. Adapt to your own site: repeat audit on your public URL and copy examples/first-run/plan.csv for your own question."
    );
  }

  return `${lines.join("\n")}\n`;
}

function renderIdTagsHtml(ids: string[]): string {
  if (ids.length === 0) {
    return `<span class="muted">none</span>`;
  }
  return `<span class="id-list">${ids
    .map((id) => `<code>${escapeHtml(id)}</code>`)
    .join(" ")}</span>`;
}

function renderMetricCellHtml(metric: Metric | null): string {
  if (!metric) {
    return `<span class="muted">N/A</span>`;
  }
  const rateText = formatRate(metric.rate);
  const rateHtml =
    metric.rate === null
      ? `<span class="muted">${escapeHtml(rateText)}</span>`
      : `<strong>${escapeHtml(rateText)}</strong>`;
  return `<code>${escapeHtml(formatRatio(metric))}</code> ${rateHtml}`;
}

function renderMetricsTableHtml(
  hasBaseline: boolean,
  baseline: Summary | null,
  current: Summary | null,
  getDelta: (key: MetricKey) => number | null
): string {
  if (!hasBaseline) {
    const rows = METRIC_ORDER.map((key) => {
      const metric = current ? current.metrics[key] : null;
      const rateText = metric ? formatRate(metric.rate) : "N/A";
      const rateHtml =
        metric && metric.rate !== null
          ? `<strong>${escapeHtml(rateText)}</strong>`
          : `<span class="muted">${escapeHtml(rateText)}</span>`;
      const unknowns = metric ? String(metric.unknownIds.length) : "N/A";
      return `<tr>
        <th>${escapeHtml(METRIC_LABELS[key])}</th>
        <td><code>${escapeHtml(formatRatio(metric))}</code></td>
        <td>${rateHtml}</td>
        <td><code>${escapeHtml(unknowns)}</code></td>
      </tr>`;
    }).join("\n");

    return `<div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Num / Den</th>
            <th>Rate</th>
            <th>Unknowns</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>`;
  }

  const rows = METRIC_ORDER.map((key) => {
    const baseMetric = baseline ? baseline.metrics[key] : null;
    const currMetric = current ? current.metrics[key] : null;
    const delta = getDelta(key);
    const deltaText = formatDeltaPp(delta);
    const deltaHtml =
      delta === null
        ? `<span class="muted">${escapeHtml(deltaText)}</span>`
        : `<span class="pill pill-neutral">${escapeHtml(deltaText)}</span>`;
    const baseUnknown = baseMetric ? String(baseMetric.unknownIds.length) : "N/A";
    const currUnknown = currMetric ? String(currMetric.unknownIds.length) : "N/A";

    return `<tr>
      <th>${escapeHtml(METRIC_LABELS[key])}</th>
      <td>${renderMetricCellHtml(baseMetric)}</td>
      <td>${renderMetricCellHtml(currMetric)}</td>
      <td>${deltaHtml}</td>
      <td><code>${escapeHtml(baseUnknown)}</code> <span class="muted">&rarr;</span> <code>${escapeHtml(currUnknown)}</code></td>
    </tr>`;
  }).join("\n");

  return `<div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Metric</th>
          <th>Baseline</th>
          <th>Current</th>
          <th>Change (pp)</th>
          <th>Unknowns</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </div>`;
}

function renderEvidenceBlockHtml(metric: Metric | null): string {
  if (!metric) {
    return `<span class="muted">Not present</span>`;
  }
  return `<div class="id-group">
    <div><span class="id-label">Num:</span> ${renderIdTagsHtml(metric.numeratorIds)}</div>
    <div><span class="id-label">Den:</span> ${renderIdTagsHtml(metric.denominatorIds)}</div>
    <div><span class="id-label">Unk:</span> ${renderIdTagsHtml(metric.unknownIds)}</div>
  </div>`;
}

function renderEvidenceDetailsHtml(
  hasBaseline: boolean,
  baseline: Summary | null,
  current: Summary | null,
  openByDefault: boolean
): string {
  const openAttr = openByDefault ? " open" : "";

  if (!hasBaseline) {
    const rows = METRIC_ORDER.map((key) => {
      const metric = current ? current.metrics[key] : null;
      return `<tr>
        <th>${escapeHtml(METRIC_LABELS[key])}</th>
        <td>${metric ? renderIdTagsHtml(metric.numeratorIds) : `<span class="muted">none</span>`}</td>
        <td>${metric ? renderIdTagsHtml(metric.denominatorIds) : `<span class="muted">none</span>`}</td>
        <td>${metric ? renderIdTagsHtml(metric.unknownIds) : `<span class="muted">none</span>`}</td>
      </tr>`;
    }).join("\n");

    return `<details class="evidence-details"${openAttr}>
      <summary>Evidence run IDs (numerator / denominator / unknown)</summary>
      <div class="table-wrap">
        <table class="evidence-table">
          <thead>
            <tr>
              <th>Metric</th>
              <th>Numerator IDs</th>
              <th>Denominator IDs</th>
              <th>Unknown IDs</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </div>
    </details>`;
  }

  const rows = METRIC_ORDER.map((key) => {
    const baseMetric = baseline ? baseline.metrics[key] : null;
    const currMetric = current ? current.metrics[key] : null;
    return `<tr>
      <th>${escapeHtml(METRIC_LABELS[key])}</th>
      <td>${renderEvidenceBlockHtml(baseMetric)}</td>
      <td>${renderEvidenceBlockHtml(currMetric)}</td>
    </tr>`;
  }).join("\n");

  return `<details class="evidence-details"${openAttr}>
    <summary>Traceable evidence run IDs (before &amp; after)</summary>
    <div class="table-wrap">
      <table class="evidence-table">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Before (Baseline IDs)</th>
            <th>After (Current IDs)</th>
          </tr>
        </thead>
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  </details>`;
}

function renderSummaryComparisonTableHtml(
  hasBaseline: boolean,
  baseline: Summary | null,
  current: Summary | null
): string {
  const statusRows = STATUS_ORDER.map((status) => {
    const label = STATUS_LABELS[status];
    const currVal = current ? String(current.statuses[status]) : "N/A";
    if (!hasBaseline) {
      return `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(currVal)}</td></tr>`;
    }
    const baseVal = baseline ? String(baseline.statuses[status]) : "N/A";
    return `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(baseVal)}</td><td>${escapeHtml(currVal)}</td></tr>`;
  }).join("\n");

  if (!hasBaseline) {
    const c = current;
    return `<div class="table-wrap">
      <table>
        <tbody>
          <tr><th>Total runs</th><td>${escapeHtml(c ? String(c.total) : "N/A")}</td></tr>
          <tr><th>Unique prompts</th><td>${escapeHtml(c ? String(c.uniquePrompts) : "N/A")}</td></tr>
          ${statusRows}
          <tr><th>Unverifiable claims</th><td>${escapeHtml(c ? String(c.unverifiableClaims) : "N/A")}</td></tr>
          <tr><th>Excluded / missing IDs</th><td>${c ? renderIdTagsHtml(c.excludedIds) : `<span class="muted">none</span>`}</td></tr>
        </tbody>
      </table>
    </div>`;
  }

  return `<div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Field</th>
          <th>Before (Baseline)</th>
          <th>After (Current)</th>
        </tr>
      </thead>
      <tbody>
        <tr><th>Total runs</th><td>${escapeHtml(baseline ? String(baseline.total) : "N/A")}</td><td>${escapeHtml(current ? String(current.total) : "N/A")}</td></tr>
        <tr><th>Unique prompts</th><td>${escapeHtml(baseline ? String(baseline.uniquePrompts) : "N/A")}</td><td>${escapeHtml(current ? String(current.uniquePrompts) : "N/A")}</td></tr>
        ${statusRows}
        <tr><th>Unverifiable claims</th><td>${escapeHtml(baseline ? String(baseline.unverifiableClaims) : "N/A")}</td><td>${escapeHtml(current ? String(current.unverifiableClaims) : "N/A")}</td></tr>
        <tr><th>Excluded / missing IDs</th><td>${baseline ? renderIdTagsHtml(baseline.excludedIds) : `<span class="muted">Not present</span>`}</td><td>${current ? renderIdTagsHtml(current.excludedIds) : `<span class="muted">Not present</span>`}</td></tr>
      </tbody>
    </table>
  </div>`;
}

function renderGroupCardHtml(
  group: AlignedGroup,
  hasBaseline: boolean,
  comparable: boolean | null
): string {
  let presencePill = "";
  if (hasBaseline && group.baseline === null) {
    presencePill = `<span class="pill pill-info">CURRENT ONLY</span>`;
  } else if (hasBaseline && group.current === null) {
    presencePill = `<span class="pill pill-warn">BASELINE ONLY</span>`;
  }

  const metaParts: string[] = [];
  if (hasBaseline && group.baseline) {
    metaParts.push(
      `Before: ${group.baseline.total} runs (${group.baseline.uniquePrompts} prompts, ${group.baseline.statuses.valid} valid)`
    );
  }
  if (group.current) {
    metaParts.push(
      `${hasBaseline ? "After" : "Sample"}: ${group.current.total} runs (${group.current.uniquePrompts} prompts, ${group.current.statuses.valid} valid)`
    );
  }

  return `<article class="group-card">
    <div class="group-header">
      <h3>${escapeHtml(group.label)}</h3>
      ${presencePill}
      <span class="group-meta">${escapeHtml(metaParts.join(" · "))}</span>
    </div>
    ${renderSummaryComparisonTableHtml(hasBaseline, group.baseline, group.current)}
    <div class="group-metrics">
      ${renderMetricsTableHtml(hasBaseline, group.baseline, group.current, (key) =>
        getGroupDelta(
          comparable,
          group.baseline ? group.baseline.metrics[key] : null,
          group.current ? group.current.metrics[key] : null
        )
      )}
    </div>
    ${renderEvidenceDetailsHtml(hasBaseline, group.baseline, group.current, false)}
  </article>`;
}

export function formatMeasurementHtml(report: MeasurementReport): string {
  const exclusions = exclusionLines(report);
  const hasBaseline = report.baseline !== null;
  const alignedGroups = alignGroups(report.groups, report.baselineGroups);

  const badgeHtml = !hasBaseline
    ? `<span class="pill pill-info">SINGLE SNAPSHOT</span>`
    : report.comparable === true
      ? `<span class="pill pill-pass">COMPARABLE</span>`
      : `<span class="pill pill-warn">NOT COMPARABLE &middot; DELTAS SUPPRESSED</span>`;

  const subtitleText = hasBaseline && report.baseline
    ? `Schema ${report.schemaVersion} · Baseline: ${report.baseline.total} run(s) / ${report.baseline.uniquePrompts} prompt(s) · Current: ${report.current.total} run(s) / ${report.current.uniquePrompts} prompt(s)`
    : `Schema ${report.schemaVersion} · ${report.current.total} run(s) across ${report.current.uniquePrompts} unique prompt(s)`;

  const warningsHtml =
    report.warnings.length > 0
      ? `<section class="warnings-panel" aria-label="Measurement warnings">
          <h2>Warnings (${escapeHtml(String(report.warnings.length))})</h2>
          <ul>
            ${report.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("\n")}
          </ul>
        </section>`
      : "";

  const c = report.current;
  const b = report.baseline;
  const formatCount = (currVal: number, baseVal: number | null): string =>
    baseVal === null ? String(currVal) : `${baseVal} → ${currVal}`;

  const groupsHtml =
    alignedGroups.length > 0
      ? alignedGroups
          .map((group) =>
            renderGroupCardHtml(group, hasBaseline, report.comparable)
          )
          .join("\n")
      : `<section class="panel"><p class="muted">No group breakdowns available.</p></section>`;

  const demoNoteHtml = report.demo
    ? `<p class="demo-note"><strong>Actual self-study (sanitized labels, no raw answers):</strong> GEO Evidence Round A (<code>v0.9.0</code>, 2026-12-14 JST) vs Round B (<code>v0.15.2</code>, 2026-12-20 JST) on Gemini API <code>gemini-3.1-flash-lite</code> with Google Search. Deltas are suppressed because Round B retains 3 discovery timeouts as errors (partial samples are not directly comparable) and multiple docs, release, and indexing factors changed between rounds; no causal or traffic claims.</p>`
    : "";

  const demoStepsHtml = report.demo
    ? `<h2>First Steps (No API Key)</h2>
  <section class="panel demo-steps" aria-label="First steps">
    <p class="muted">Separate from the self-study above. Step 1 works from any directory with installed <code>${escapeHtml(TOOL_NAME)}</code>; Step 2 uses <code>examples/first-run/plan.csv</code>, which requires a local source checkout (<code>https://github.com/AlureLove/geo-evidence</code>).</p>
    <ol>
      <li><strong>Audit a public page</strong> (inspects static HTML and sitemap, not proof of indexing):<br><code>${escapeHtml(TOOL_NAME)} audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html</code></li>
      <li><strong>Check one real answer manually</strong> (requires a source checkout for <code>examples/first-run/plan.csv</code>; ask <code>B1</code> in a fresh Gemini web chat, then verify against <code>LICENSE</code>: MIT, modify and redistribute while retaining notices):<br><code>git clone https://github.com/AlureLove/geo-evidence.git &amp;&amp; cd geo-evidence &amp;&amp; npm ci &amp;&amp; npm run build</code><br><code>node dist/cli.js record examples/first-run/plan.csv -o first-question.html</code></li>
      <li><strong>Adapt to your own site:</strong> repeat <code>audit</code> on your own public URL and copy <code>examples/first-run/plan.csv</code> for your own question.</li>
    </ol>
  </section>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>${escapeHtml(TOOL_NAME)} Measurement Report${report.demo ? " · Offline self-study demo" : ""}</title>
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
  .container { max-width: 1120px; margin: 0 auto; }
  header, .panel, .group-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 18px 22px;
    margin-bottom: 18px;
  }
  .header-row, .group-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  h1 { margin: 0; font-size: 1.45rem; }
  h2 { margin: 24px 0 12px 0; font-size: 1.15rem; }
  h3 { margin: 0; font-size: 1.02rem; }
  .subtitle { color: var(--muted); font-size: 0.92rem; margin: 0 0 12px 0; }
  .group-meta { margin-left: auto; font-size: 0.84rem; color: var(--muted); }
  .scope-note {
    background: var(--neutral-bg);
    border-left: 4px solid #64748b;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 0.9rem;
    color: var(--neutral-fg);
    margin: 0;
  }
  .demo-note {
    background: var(--info-bg);
    border-left: 4px solid #0284c7;
    padding: 10px 14px;
    border-radius: 6px;
    font-size: 0.9rem;
    color: var(--info-fg);
    margin: 10px 0 0 0;
  }
  .demo-steps ol { margin: 8px 0 0 0; padding-left: 20px; }
  .demo-steps li { margin-bottom: 8px; }
  .demo-steps li:last-child { margin-bottom: 0; }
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
    grid-template-columns: repeat(4, minmax(0, 1fr));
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
  .count-value { font-size: 1.25rem; font-weight: 700; display: block; }
  .count-label { font-size: 0.78rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; }
  .table-wrap { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid var(--border); vertical-align: top; }
  th { color: var(--muted); font-weight: 600; white-space: nowrap; }
  tr:last-child td, tr:last-child th { border-bottom: none; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.85em;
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
  .pill-pass { background: var(--pass-bg); color: var(--pass-fg); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-fg); }
  .pill-fail { background: var(--fail-bg); color: var(--fail-fg); }
  .pill-info { background: var(--info-bg); color: var(--info-fg); }
  .pill-neutral { background: var(--neutral-bg); color: var(--neutral-fg); }
  .group-card { border-left: 4px solid #64748b; }
  .group-metrics { margin-top: 14px; }
  .evidence-details { margin-top: 12px; }
  .evidence-details summary { cursor: pointer; font-size: 0.86rem; font-weight: 600; color: var(--muted); user-select: none; }
  .evidence-table { margin-top: 8px; font-size: 0.85rem; }
  .id-group > div { margin-bottom: 4px; }
  .id-group > div:last-child { margin-bottom: 0; }
  .id-label { font-weight: 600; color: var(--muted); margin-right: 4px; }
  .id-list { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .muted { color: var(--muted); font-size: 0.88rem; }
  @media (max-width: 720px) {
    body { padding: 12px; }
    .counts-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    header, .panel, .group-card { padding: 14px; }
    .group-meta { margin-left: 0; width: 100%; }
  }
</style>
</head>
<body>
<div class="container">
  <header>
    <div class="header-row">
      <h1>${escapeHtml(TOOL_NAME)} Measurement Report${report.demo ? " · Offline self-study demo" : ""}</h1>
      ${badgeHtml}
    </div>
    <p class="subtitle">${escapeHtml(subtitleText)}</p>
    <p class="scope-note">${escapeHtml(MEASURE_SCOPE_NOTE)}</p>
    ${demoNoteHtml}
  </header>

  ${warningsHtml}

  <h2>${hasBaseline ? "Metrics (Before vs After)" : "Metrics"}</h2>
  <section class="panel">
    ${renderMetricsTableHtml(hasBaseline, report.baseline, report.current, (key) =>
      getOverallDelta(report, key)
    )}
    ${renderEvidenceDetailsHtml(hasBaseline, report.baseline, report.current, true)}
  </section>

  <section class="counts-grid" aria-label="Run status summary">
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.total, b ? b.total : null))}</span><span class="count-label">Total Runs</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.uniquePrompts, b ? b.uniquePrompts : null))}</span><span class="count-label">Unique Prompts</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.statuses.valid, b ? b.statuses.valid : null))}</span><span class="count-label">Valid</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.statuses.error, b ? b.statuses.error : null))}</span><span class="count-label">Error</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.statuses.not_run, b ? b.statuses.not_run : null))}</span><span class="count-label">Not Run</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.statuses.incomparable, b ? b.statuses.incomparable : null))}</span><span class="count-label">Incomparable</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.unverifiableClaims, b ? b.unverifiableClaims : null))}</span><span class="count-label">Unverifiable Claims</span></div>
    <div class="count-box"><span class="count-value">${escapeHtml(formatCount(c.excludedIds.length, b ? b.excludedIds.length : null))}</span><span class="count-label">Excluded Runs</span></div>
  </section>

  <h2>Sample &amp; Status Breakdown</h2>
  <section class="panel">
    ${renderSummaryComparisonTableHtml(hasBaseline, report.baseline, report.current)}
    ${exclusions.length ? `<h3>Reasons for exclusion</h3><ul>${exclusions.map(line => `<li>${escapeHtml(line)}</li>`).join("")}</ul>` : ""}
  </section>

  <h2>Per-Group Drilldowns (${escapeHtml(String(alignedGroups.length))})</h2>
  <section>
    ${groupsHtml}
  </section>

  ${demoStepsHtml}
</div>
</body>
</html>
`;
}

export function formatMeasurement(
  report: MeasurementReport,
  format: OutputFormat
): string {
  switch (format) {
    case "json":
      return formatMeasurementJson(report);
    case "html":
      return formatMeasurementHtml(report);
    case "text":
      return formatMeasurementText(report);
    default: {
      const unknownFormat: never = format;
      throw new UsageError(
        `Unsupported measurement output format "${String(unknownFormat)}". Expected "text", "json", or "html".`
      );
    }
  }
}
