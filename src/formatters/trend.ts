import type { Metric, MetricKey, Summary } from "../measure.js";
import type { TrendPoint, TrendReport } from "../trend.js";
import { UsageError } from "../types.js";
import type { OutputFormat } from "../types.js";
import { TOOL_NAME } from "../version.js";
import { escapeHtml } from "./html.js";

export const TREND_SCOPE_NOTE =
  "Changes compare adjacent rounds in percentage points (pp). Repeated answers can be correlated. These observations do not establish causality.";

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

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidMetric(value: unknown): value is Metric {
  if (!isPlainObject(value)) {
    return false;
  }
  const rate = value["rate"];
  return (
    isFiniteNumber(value["numerator"]) &&
    isFiniteNumber(value["denominator"]) &&
    (rate === null || isFiniteNumber(rate)) &&
    isStringArray(value["numeratorIds"]) &&
    isStringArray(value["denominatorIds"]) &&
    isStringArray(value["unknownIds"])
  );
}

function isValidSummary(value: unknown): value is Summary {
  if (!isPlainObject(value)) {
    return false;
  }
  const statuses = value["statuses"];
  const metrics = value["metrics"];
  if (!isPlainObject(statuses) || !isPlainObject(metrics)) {
    return false;
  }
  for (const statusKey of STATUS_ORDER) {
    if (!isFiniteNumber(statuses[statusKey])) {
      return false;
    }
  }
  for (const metricKey of METRIC_ORDER) {
    if (!isValidMetric(metrics[metricKey])) {
      return false;
    }
  }
  return (
    isFiniteNumber(value["total"]) &&
    isFiniteNumber(value["uniquePrompts"]) &&
    isFiniteNumber(value["unverifiableClaims"]) &&
    isStringArray(value["excludedIds"])
  );
}

function isValidDeltaPp(value: unknown): value is Record<MetricKey, number | null> {
  if (!isPlainObject(value)) {
    return false;
  }
  for (const metricKey of METRIC_ORDER) {
    const entry = value[metricKey];
    if (entry !== null && !isFiniteNumber(entry)) {
      return false;
    }
  }
  return true;
}

function assertValidTrendPoint(value: unknown, label: string): void {
  if (!isPlainObject(value)) {
    throw new UsageError(`Malformed trend report: ${label} must be an object.`);
  }
  if (typeof value["campaignId"] !== "string") {
    throw new UsageError(`Malformed trend report: ${label}.campaignId must be a string.`);
  }
  const summary = value["summary"];
  if (summary !== null && !isValidSummary(summary)) {
    throw new UsageError(`Malformed trend report: ${label}.summary is invalid.`);
  }
  const comparable = value["comparable"];
  if (comparable !== null && typeof comparable !== "boolean") {
    throw new UsageError(
      `Malformed trend report: ${label}.comparable must be a boolean or null.`
    );
  }
  const deltaPp = value["deltaPp"];
  if (deltaPp !== null && !isValidDeltaPp(deltaPp)) {
    throw new UsageError(`Malformed trend report: ${label}.deltaPp is invalid.`);
  }
  if (!isStringArray(value["warnings"])) {
    throw new UsageError(
      `Malformed trend report: ${label}.warnings must be an array of strings.`
    );
  }
}

function assertValidTrendReport(report: unknown): asserts report is TrendReport {
  if (!isPlainObject(report)) {
    throw new UsageError("Malformed trend report: expected an object.");
  }
  if (report["schemaVersion"] !== "0.5.0") {
    throw new UsageError(
      `Malformed trend report: unsupported schemaVersion "${String(report["schemaVersion"])}". Expected "0.5.0".`
    );
  }
  const overall = report["overall"];
  if (!Array.isArray(overall) || overall.length === 0) {
    throw new UsageError(
      "Malformed trend report: overall must be a non-empty array of TrendPoint entries."
    );
  }
  for (let i = 0; i < overall.length; i++) {
    assertValidTrendPoint(overall[i], `overall[${i}]`);
  }

  const models = report["models"];
  if (!Array.isArray(models)) {
    throw new UsageError("Malformed trend report: models must be an array.");
  }
  for (let i = 0; i < models.length; i++) {
    const entry = models[i];
    if (!isPlainObject(entry)) {
      throw new UsageError(`Malformed trend report: models[${i}] must be an object.`);
    }
    if (typeof entry["platform"] !== "string" || typeof entry["model"] !== "string") {
      throw new UsageError(
        `Malformed trend report: models[${i}] requires string platform and model.`
      );
    }
    const points = entry["points"];
    if (!Array.isArray(points)) {
      throw new UsageError(
        `Malformed trend report: models[${i}].points must be an array.`
      );
    }
    for (let j = 0; j < points.length; j++) {
      assertValidTrendPoint(points[j], `models[${i}].points[${j}]`);
    }
  }
}

function formatRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) {
    return "N/A";
  }
  const pct = Math.round(rate * 1000) / 10;
  return `${(pct === 0 ? 0 : pct).toFixed(1)}%`;
}

function clampRatePercent(rate: number): string {
  const clamped = Math.max(0, Math.min(100, rate * 100));
  return clamped.toFixed(1);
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

function formatIdListText(ids: string[]): string {
  return ids.length > 0 ? ids.join(", ") : "none";
}

function formatPointStatusText(point: TrendPoint, index: number): string {
  if (point.summary === null) {
    return "missing";
  }
  if (index === 0) {
    return "initial";
  }
  if (point.comparable === true) {
    return "comparable";
  }
  if (point.comparable === false) {
    return "not comparable (deltas suppressed)";
  }
  return "no previous adjacent data";
}

function getPointDelta(point: TrendPoint, key: MetricKey): number | null {
  if (point.comparable !== true || point.deltaPp === null) {
    return null;
  }
  const val = point.deltaPp[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function countPointWarnings(points: readonly TrendPoint[]): number {
  let total = 0;
  for (const point of points) {
    total += point.warnings.length;
  }
  return total;
}

function appendSeriesText(
  lines: string[],
  indent: string,
  points: readonly TrendPoint[]
): void {
  lines.push(`${indent}Rounds (${points.length}):`);
  for (let i = 0; i < points.length; i++) {
    const point = points[i];
    if (!point) {
      continue;
    }
    const statusLabel = formatPointStatusText(point, i);
    if (point.summary === null) {
      lines.push(`${indent}  ${point.campaignId}: MISSING [${statusLabel}]`);
      continue;
    }
    const s = point.summary;
    const statusBreakdown = STATUS_ORDER.map(
      (st) => `${st}=${s.statuses[st]}`
    ).join(", ");
    lines.push(
      `${indent}  ${point.campaignId}: valid ${s.statuses.valid}/${s.total} | ${s.uniquePrompts} prompts | ${statusBreakdown} | unverifiable claims ${s.unverifiableClaims} | excluded ${s.excludedIds.length} [${statusLabel}]`
    );
    if (s.excludedIds.length > 0) {
      lines.push(
        `${indent}    Excluded IDs: ${formatIdListText(s.excludedIds)}`
      );
    }
  }

  const warningCount = countPointWarnings(points);
  if (warningCount > 0) {
    lines.push(`${indent}Warnings (${warningCount}):`);
    for (const point of points) {
      for (const warning of point.warnings) {
        lines.push(`${indent}  ! [${point.campaignId}] ${warning}`);
      }
    }
  }

  lines.push(`${indent}Metrics:`);
  for (const key of METRIC_ORDER) {
    lines.push(`${indent}  ${METRIC_LABELS[key]}:`);
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      if (!point) {
        continue;
      }
      if (point.summary === null) {
        lines.push(`${indent}    ${point.campaignId}: MISSING`);
        continue;
      }
      const metric = point.summary.metrics[key];
      const ratio = `${metric.numerator}/${metric.denominator}`;
      const rate = formatRate(metric.rate);
      const deltaStr =
        i === 0 ? "initial" : formatDeltaPp(getPointDelta(point, key));
      const unkCount = metric.unknownIds.length;
      lines.push(
        `${indent}    ${point.campaignId}: ${ratio} (${rate}) | delta ${deltaStr} | unknowns ${unkCount}`
      );
      lines.push(
        `${indent}      IDs: num=[${formatIdListText(metric.numeratorIds)}] den=[${formatIdListText(metric.denominatorIds)}] unknown=[${formatIdListText(metric.unknownIds)}]`
      );
    }
  }
}

export function formatTrendJson(report: TrendReport): string {
  assertValidTrendReport(report);
  return `${JSON.stringify(report, null, 2)}\n`;
}

export function formatTrendText(report: TrendReport): string {
  assertValidTrendReport(report);

  const lines: string[] = [];
  const roundLabels = report.overall.map((p) => p.campaignId);

  lines.push(`${TOOL_NAME} trend (schema ${report.schemaVersion})`);
  lines.push(`Scope: ${TREND_SCOPE_NOTE}`);
  lines.push(`Rounds (${roundLabels.length}): ${roundLabels.join(" -> ")}`);
  lines.push(`Models (${report.models.length})`);

  lines.push("");
  lines.push("Overall Trend:");
  appendSeriesText(lines, "  ", report.overall);

  lines.push("");
  lines.push(`Per-Model Trends (${report.models.length}):`);
  if (report.models.length === 0) {
    lines.push("  None.");
  } else {
    for (const entry of report.models) {
      const presentCount = entry.points.filter((p) => p.summary !== null).length;
      lines.push("");
      lines.push(
        `  Model: ${entry.platform} / ${entry.model} (present in ${presentCount}/${entry.points.length} rounds)`
      );
      appendSeriesText(lines, "    ", entry.points);
    }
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

function renderPointStatusPillHtml(point: TrendPoint, index: number): string {
  if (point.summary === null) {
    return `<span class="pill pill-missing">MISSING</span>`;
  }
  if (index === 0) {
    return `<span class="pill pill-info">INITIAL</span>`;
  }
  if (point.comparable === true) {
    return `<span class="pill pill-pass">COMPARABLE</span>`;
  }
  if (point.comparable === false) {
    return `<span class="pill pill-warn">NOT COMPARABLE</span>`;
  }
  return `<span class="pill pill-warn">NO PREV</span>`;
}

function renderWarningsPanelHtml(
  points: readonly TrendPoint[],
  heading: string,
  compact: boolean
): string {
  const items: string[] = [];
  for (const point of points) {
    for (const warning of point.warnings) {
      items.push(
        `<li><code>${escapeHtml(point.campaignId)}</code> ${escapeHtml(warning)}</li>`
      );
    }
  }
  if (items.length === 0) {
    return "";
  }
  const panelClass = compact ? "warnings-inline" : "warnings-panel";
  const tag = compact ? "h4" : "h2";
  return `<section class="${panelClass}" aria-label="${escapeHtml(heading)}">
    <${tag}>${escapeHtml(heading)} (${escapeHtml(String(items.length))})</${tag}>
    <ul>
      ${items.join("\n")}
    </ul>
  </section>`;
}

function renderMetricCellHtml(
  point: TrendPoint,
  index: number,
  key: MetricKey
): string {
  if (point.summary === null) {
    return `<td class="cell-missing">
      <div class="missing-slot">
        <span class="pill pill-missing">MISSING</span>
        <span class="muted">No runs</span>
      </div>
    </td>`;
  }

  const metric = point.summary.metrics[key];
  const ratio = `${metric.numerator}/${metric.denominator}`;
  const rateText = formatRate(metric.rate);
  const delta = getPointDelta(point, key);
  const deltaHtml =
    index === 0
      ? `<span class="delta-muted">initial</span>`
      : delta === null
        ? `<span class="delta-muted">N/A</span>`
        : `<span class="pill pill-neutral">${escapeHtml(formatDeltaPp(delta))}</span>`;

  // Draw standalone horizontal bars only for valid rates in the current round, never interpolating missing points or fabricating bars without a denominator.
  const barHtml =
    metric.rate !== null && Number.isFinite(metric.rate)
      ? `<div class="bar-track" role="img" aria-label="${escapeHtml(`${METRIC_LABELS[key]} ${rateText}`)}"><div class="bar-fill" style="width:${clampRatePercent(metric.rate)}%"></div></div>`
      : `<div class="bar-na muted">No denominator</div>`;

  const unkHtml =
    metric.unknownIds.length > 0
      ? `<div class="cell-unk">${escapeHtml(String(metric.unknownIds.length))} unknown</div>`
      : "";

  const rateHtml =
    metric.rate !== null
      ? `<strong class="rate-val">${escapeHtml(rateText)}</strong>`
      : `<span class="muted rate-val">${escapeHtml(rateText)}</span>`;

  return `<td class="metric-cell">
    <div class="metric-top">
      ${rateHtml}
      <code class="ratio-val">${escapeHtml(ratio)}</code>
      <span class="delta-wrap">${deltaHtml}</span>
    </div>
    ${barHtml}
    ${unkHtml}
  </td>`;
}

function renderSeriesTableHtml(points: readonly TrendPoint[]): string {
  const headerCells = points
    .map((point, index) => {
      const sampleText =
        point.summary !== null
          ? `${point.summary.statuses.valid}/${point.summary.total} valid`
          : "Missing";
      const warnBadge =
        point.warnings.length > 0
          ? `<span class="warn-dot" title="Warnings">${escapeHtml(String(point.warnings.length))} warn</span>`
          : "";
      return `<th scope="col" class="round-col">
        <div class="round-head-id">${escapeHtml(point.campaignId)}</div>
        <div class="round-head-meta">${escapeHtml(sampleText)} ${warnBadge}</div>
        <div class="round-head-pill">${renderPointStatusPillHtml(point, index)}</div>
      </th>`;
    })
    .join("\n");

  const bodyRows = METRIC_ORDER.map((key) => {
    const cells = points
      .map((point, index) => renderMetricCellHtml(point, index, key))
      .join("\n");
    return `<tr>
      <th scope="row" class="metric-name">${escapeHtml(METRIC_LABELS[key])}</th>
      ${cells}
    </tr>`;
  }).join("\n");

  return `<div class="scroll-hint">Swipe horizontally to compare rounds ↔</div>
  <div class="table-wrap" tabindex="0" role="region" aria-label="Trend by round">
    <table class="trend-table">
      <thead>
        <tr>
          <th scope="col" class="metric-col">Metric</th>
          ${headerCells}
        </tr>
      </thead>
      <tbody>
        ${bodyRows}
      </tbody>
    </table>
  </div>`;
}

function renderEvidenceDetailsHtml(
  points: readonly TrendPoint[],
  summaryLabel: string
): string {
  const roundHeaders = points
    .map((point) => `<th scope="col">${escapeHtml(point.campaignId)}</th>`)
    .join("");

  const totalCells = points
    .map((p) =>
      p.summary
        ? `<td>${escapeHtml(String(p.summary.total))}</td>`
        : `<td class="muted">Missing</td>`
    )
    .join("");
  const promptCells = points
    .map((p) =>
      p.summary
        ? `<td>${escapeHtml(String(p.summary.uniquePrompts))}</td>`
        : `<td class="muted">Missing</td>`
    )
    .join("");

  const statusRows = STATUS_ORDER.map((status) => {
    const cells = points
      .map((p) =>
        p.summary
          ? `<td>${escapeHtml(String(p.summary.statuses[status]))}</td>`
          : `<td class="muted">Missing</td>`
      )
      .join("");
    return `<tr><th scope="row">${escapeHtml(STATUS_LABELS[status])}</th>${cells}</tr>`;
  }).join("\n");

  const unverifiableCells = points
    .map((p) =>
      p.summary
        ? `<td>${escapeHtml(String(p.summary.unverifiableClaims))}</td>`
        : `<td class="muted">Missing</td>`
    )
    .join("");

  const excludedCells = points
    .map((p) =>
      p.summary
        ? `<td>${renderIdTagsHtml(p.summary.excludedIds)}</td>`
        : `<td class="muted">Missing</td>`
    )
    .join("");

  const metricIdRows = METRIC_ORDER.map((key) => {
    const cells = points
      .map((point) => {
        if (point.summary === null) {
          return `<td class="muted">Missing</td>`;
        }
        const metric = point.summary.metrics[key];
        return `<td>
          <div class="id-group">
            <div><span class="id-label">Num:</span> ${renderIdTagsHtml(metric.numeratorIds)}</div>
            <div><span class="id-label">Den:</span> ${renderIdTagsHtml(metric.denominatorIds)}</div>
            <div><span class="id-label">Unk:</span> ${renderIdTagsHtml(metric.unknownIds)}</div>
          </div>
        </td>`;
      })
      .join("");
    return `<tr><th scope="row">${escapeHtml(METRIC_LABELS[key])}</th>${cells}</tr>`;
  }).join("\n");

  return `<details class="evidence-details">
    <summary>${escapeHtml(summaryLabel)}</summary>
    <div class="evidence-body">
      <div class="evidence-subtitle">Sample Statuses &amp; Uncertainty</div>
      <div class="table-wrap">
        <table class="evidence-table">
          <thead>
            <tr>
              <th scope="col">Field</th>
              ${roundHeaders}
            </tr>
          </thead>
          <tbody>
            <tr><th scope="row">Total runs</th>${totalCells}</tr>
            <tr><th scope="row">Unique prompts</th>${promptCells}</tr>
            ${statusRows}
            <tr><th scope="row">Unverifiable claims</th>${unverifiableCells}</tr>
            <tr><th scope="row">Excluded IDs</th>${excludedCells}</tr>
          </tbody>
        </table>
      </div>
      <div class="evidence-subtitle">Run-ID Evidence by Metric</div>
      <div class="table-wrap">
        <table class="evidence-table">
          <thead>
            <tr>
              <th scope="col">Metric</th>
              ${roundHeaders}
            </tr>
          </thead>
          <tbody>
            ${metricIdRows}
          </tbody>
        </table>
      </div>
    </div>
  </details>`;
}

function renderOverallStatusBadgeHtml(overall: readonly TrendPoint[]): string {
  const adjacentPoints = overall.slice(1);
  if (adjacentPoints.length === 0) {
    return `<span class="pill pill-info">SINGLE ROUND</span>`;
  }
  const hasNonComparable = adjacentPoints.some((p) => p.comparable === false);
  if (hasNonComparable) {
    return `<span class="pill pill-warn">HAS NON-COMPARABLE STEPS</span>`;
  }
  const allComparable = adjacentPoints.every((p) => p.comparable === true);
  if (allComparable) {
    return `<span class="pill pill-pass">ALL ADJACENT COMPARABLE</span>`;
  }
  return `<span class="pill pill-info">PARTIAL COMPARISON</span>`;
}

function renderModelSectionHtml(
  entry: TrendReport["models"][number]
): string {
  const totalRounds = entry.points.length;
  const presentRounds = entry.points.filter((p) => p.summary !== null).length;
  const missingRounds = totalRounds - presentRounds;
  const warnCount = countPointWarnings(entry.points);

  const presencePill =
    missingRounds > 0
      ? `<span class="pill pill-missing">${escapeHtml(`${presentRounds}/${totalRounds} ROUNDS · ${missingRounds} MISSING`)}</span>`
      : `<span class="pill pill-info">${escapeHtml(`${presentRounds}/${totalRounds} ROUNDS`)}</span>`;

  const warningsHtml = renderWarningsPanelHtml(
    entry.points,
    "Model warnings",
    true
  );

  return `<article class="model-card">
    <div class="model-header">
      <h3><span class="model-platform">${escapeHtml(entry.platform)}</span> <span class="model-sep" aria-hidden="true">/</span> <span class="model-name">${escapeHtml(entry.model)}</span></h3>
      ${presencePill}
      ${warnCount > 0 ? `<span class="pill pill-warn">${escapeHtml(`${warnCount} WARNING${warnCount === 1 ? "" : "S"}`)}</span>` : ""}
    </div>
    ${warningsHtml}
    ${renderSeriesTableHtml(entry.points)}
    ${renderEvidenceDetailsHtml(entry.points, `Uncertainty & run-ID evidence (${totalRounds} rounds)`)}
  </article>`;
}

export function formatTrendHtml(report: TrendReport): string {
  assertValidTrendReport(report);

  const roundLabels = report.overall.map((p) => p.campaignId);
  const overallBadge = renderOverallStatusBadgeHtml(report.overall);
  const overallWarningsHtml = renderWarningsPanelHtml(
    report.overall,
    "Overall Warnings",
    false
  );

  const modelsHtml =
    report.models.length > 0
      ? report.models.map(renderModelSectionHtml).join("\n")
      : `<section class="panel"><p class="muted">No per-model series available.</p></section>`;

  const subtitleText = `Schema ${report.schemaVersion} · ${roundLabels.length} round(s): ${roundLabels.join(" → ")} · ${report.models.length} model series`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>${escapeHtml(TOOL_NAME)} Trend Report</title>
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
    --info-bg: #e0f2fe;
    --info-fg: #075985;
    --neutral-bg: #f1f5f9;
    --neutral-fg: #334155;
    --missing-bg: #f3e8ff;
    --missing-fg: #6b21a8;
    --bar-track: #e2e8f0;
    --bar-fill: #2563eb;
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
  .container { max-width: 1180px; margin: 0 auto; }
  header, .panel, .model-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 18px 22px;
    margin-bottom: 18px;
  }
  .header-row, .model-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-bottom: 8px;
  }
  h1 { margin: 0; font-size: 1.45rem; }
  h2 { margin: 24px 0 12px 0; font-size: 1.15rem; }
  h3 { margin: 0; font-size: 1.05rem; }
  h4 { margin: 0 0 6px 0; font-size: 0.92rem; }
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
    padding: 14px 18px;
    margin-bottom: 18px;
  }
  .warnings-panel h2 { margin: 0 0 8px 0; color: #92400e; font-size: 1.02rem; }
  .warnings-panel ul, .warnings-inline ul { margin: 0; padding-left: 20px; color: #78350f; font-size: 0.88rem; }
  .warnings-panel li, .warnings-inline li { margin-bottom: 4px; }
  .warnings-inline {
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-left: 4px solid #d97706;
    border-radius: 8px;
    padding: 10px 14px;
    margin-bottom: 12px;
  }
  .warnings-inline h4 { color: #92400e; }
  .table-wrap { overflow-x: auto; }
  .scroll-hint { display: none; }
  .table-wrap th:first-child {
    position: sticky;
    left: 0;
    background: var(--surface);
    z-index: 1;
  }
  .round-head-id, .model-header h3, .subtitle, .warnings-panel li, .warnings-inline li { overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  th, td {
    text-align: left;
    padding: 9px 10px;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }
  tr:last-child td, tr:last-child th { border-bottom: none; }
  .trend-table th.metric-col { min-width: 170px; color: var(--muted); font-weight: 600; }
  .trend-table th.round-col { min-width: 165px; }
  .trend-table th.metric-name {
    font-weight: 600;
    color: var(--text);
    white-space: nowrap;
  }
  .round-head-id { font-weight: 700; color: var(--text); font-size: 0.92rem; }
  .round-head-meta { font-size: 0.78rem; color: var(--muted); font-weight: 500; margin: 2px 0 5px 0; }
  .round-head-pill { display: flex; flex-wrap: wrap; gap: 4px; }
  .warn-dot {
    display: inline-block;
    margin-left: 4px;
    padding: 0 5px;
    border-radius: 999px;
    background: var(--warn-bg);
    color: var(--warn-fg);
    font-size: 0.72rem;
    font-weight: 700;
  }
  .metric-cell { min-width: 165px; }
  .metric-top {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 6px;
  }
  .rate-val { font-size: 0.94rem; }
  .ratio-val { font-size: 0.8rem; }
  .delta-wrap { margin-left: auto; }
  .delta-muted { font-size: 0.76rem; color: var(--muted); }
  .bar-track {
    height: 7px;
    background: var(--bar-track);
    border-radius: 999px;
    overflow: hidden;
    margin-top: 6px;
  }
  .bar-fill {
    height: 100%;
    background: var(--bar-fill);
    border-radius: 999px;
  }
  .bar-na { font-size: 0.74rem; margin-top: 5px; }
  .cell-unk { font-size: 0.75rem; color: var(--warn-fg); margin-top: 4px; font-weight: 600; }
  .cell-missing { background: #fafafa; }
  .missing-slot {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border: 1px dashed #cbd5e1;
    border-radius: 6px;
    font-size: 0.8rem;
  }
  .model-card { border-left: 4px solid #475569; }
  .model-sep { color: var(--muted); font-weight: 400; }
  code {
    font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 0.84em;
    background: var(--neutral-bg);
    padding: 1px 5px;
    border-radius: 4px;
    word-break: break-all;
  }
  .pill {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 999px;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.03em;
    white-space: nowrap;
  }
  .pill-pass { background: var(--pass-bg); color: var(--pass-fg); }
  .pill-warn { background: var(--warn-bg); color: var(--warn-fg); }
  .pill-info { background: var(--info-bg); color: var(--info-fg); }
  .pill-neutral { background: var(--neutral-bg); color: var(--neutral-fg); }
  .pill-missing { background: var(--missing-bg); color: var(--missing-fg); }
  .evidence-details { margin-top: 14px; border-top: 1px solid var(--border); padding-top: 10px; }
  .evidence-details summary {
    cursor: pointer;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--muted);
    user-select: none;
  }
  .evidence-body { margin-top: 10px; }
  .evidence-subtitle {
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    margin: 12px 0 6px 0;
  }
  .evidence-table { font-size: 0.82rem; }
  .evidence-table th { color: var(--muted); font-weight: 600; white-space: nowrap; }
  .id-group > div { margin-bottom: 4px; }
  .id-group > div:last-child { margin-bottom: 0; }
  .id-label { font-weight: 600; color: var(--muted); margin-right: 4px; }
  .id-list { display: inline-flex; flex-wrap: wrap; gap: 4px; }
  .muted { color: var(--muted); font-size: 0.85rem; }
  @media (max-width: 720px) {
    body { padding: 12px; }
    header, .panel, .model-card { padding: 14px; }
    .table-wrap th:first-child {
      min-width: 116px;
      max-width: 116px;
      white-space: normal;
      overflow-wrap: anywhere;
      padding: 8px 8px 8px 0;
      font-size: 0.8rem;
      box-shadow: 1px 0 var(--border);
    }
    .scroll-hint { display: block; font-size: 0.8rem; color: var(--muted); margin-bottom: 6px; }
    .table-wrap {
      container-type: inline-size;
      scroll-snap-type: x proximity;
      scroll-padding-left: 116px;
    }
    .trend-table th.round-col, .metric-cell { min-width: calc(100cqw - 116px); }
    .trend-table th.round-col { scroll-snap-align: start; }
    .metric-top { gap: 4px; }
  }
</style>
</head>
<body>
<div class="container">
  <header>
    <div class="header-row">
      <h1>${escapeHtml(TOOL_NAME)} Trend Report</h1>
      ${overallBadge}
    </div>
    <p class="subtitle">${escapeHtml(subtitleText)}</p>
    <p class="scope-note">${escapeHtml(TREND_SCOPE_NOTE)}</p>
  </header>

  ${overallWarningsHtml}

  <h2>Overall Six-Metric History</h2>
  <section class="panel">
    ${renderSeriesTableHtml(report.overall)}
    ${renderEvidenceDetailsHtml(report.overall, `Uncertainty, statuses & run-ID evidence (${report.overall.length} rounds)`)}
  </section>

  <h2>Per-Model Trends (${escapeHtml(String(report.models.length))})</h2>
  <section>
    ${modelsHtml}
  </section>
</div>
</body>
</html>
`;
}

export function formatTrend(report: TrendReport, format: OutputFormat): string {
  assertValidTrendReport(report);

  switch (format) {
    case "json":
      return formatTrendJson(report);
    case "html":
      return formatTrendHtml(report);
    case "text":
      return formatTrendText(report);
    default: {
      const unknownFormat: never = format;
      throw new UsageError(
        `Unsupported trend output format "${String(unknownFormat)}". Expected "text", "json", or "html".`
      );
    }
  }
}
