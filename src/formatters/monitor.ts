import type { MonitorPoint, MonitorReport, MonitorRound } from "../monitor.js";
import { UsageError } from "../types.js";
import type { AuditCounts, OutputFormat } from "../types.js";
import { escapeHtml } from "./html.js";

const SCOPE_NOTE =
  "Technical crawl monitoring across recorded runs only. Adjacent runs compare per URL without bridging missing runs, fetch errors, or incomparable snapshots, and no numerical score is assigned.";

type PointStateKind =
  | "missing"
  | "fetch-error"
  | "baseline"
  | "comparable"
  | "incomparable"
  | "no-prior";

type UrlLifecycle = "active" | "new" | "returned" | "removed";

interface UrlSeries {
  url: string;
  index: number;
  slots: Array<MonitorPoint | null>;
  firstSeenIdx: number;
  lastSeenIdx: number;
  lifecycle: UrlLifecycle;
  maxTotal: number;
}

interface MonitorOverview {
  totalRuns: number;
  latestRound: MonitorRound | null;
  trackedUrls: number;
  activeUrls: number;
  newUrls: number;
  removedUrls: number;
  latestFetched: number;
  latestFetchErrors: number;
  latestRegressedChecks: number;
  latestRegressedUrls: number;
  latestImprovedChecks: number;
  latestIncomparable: number;
  latestWarnings: number;
  latestCounts: AuditCounts;
}

const STATE_LABELS: Record<PointStateKind, string> = {
  missing: "Missing gap",
  "fetch-error": "Fetch error",
  baseline: "Baseline",
  comparable: "Comparable",
  incomparable: "Incomparable",
  "no-prior": "No prior",
};

const STATE_TONES: Record<PointStateKind, string> = {
  missing: "missing",
  "fetch-error": "error",
  baseline: "baseline",
  comparable: "pass",
  incomparable: "warn",
  "no-prior": "neutral",
};

const LIFECYCLE_LABELS: Record<UrlLifecycle, string> = {
  active: "Tracked",
  new: "New in latest run",
  returned: "Returned after gap",
  removed: "Removed from latest run",
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function isFiniteCount(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isValidCounts(value: unknown): value is AuditCounts {
  return (
    isPlainObject(value) &&
    isFiniteCount(value["total"]) &&
    isFiniteCount(value["pass"]) &&
    isFiniteCount(value["warn"]) &&
    isFiniteCount(value["fail"]) &&
    isFiniteCount(value["info"])
  );
}

function assertValidPoint(value: unknown, label: string): void {
  if (!isPlainObject(value)) {
    throw new UsageError(`Malformed monitor report. ${label} must be an object.`);
  }
  if (typeof value["url"] !== "string" || value["url"].length === 0) {
    throw new UsageError(`Malformed monitor report. ${label}.url must be a non-empty string.`);
  }
  if (value["finalUrl"] !== null && typeof value["finalUrl"] !== "string") {
    throw new UsageError(`Malformed monitor report. ${label}.finalUrl must be a string or null.`);
  }
  if (value["counts"] !== null && !isValidCounts(value["counts"])) {
    throw new UsageError(`Malformed monitor report. ${label}.counts is invalid.`);
  }
  if (value["error"] !== null && typeof value["error"] !== "string") {
    throw new UsageError(`Malformed monitor report. ${label}.error must be a string or null.`);
  }
  if (value["comparable"] !== null && typeof value["comparable"] !== "boolean") {
    throw new UsageError(`Malformed monitor report. ${label}.comparable must be a boolean or null.`);
  }
  if (!isStringArray(value["warnings"])) {
    throw new UsageError(`Malformed monitor report. ${label}.warnings must be a string array.`);
  }
  if (!isStringArray(value["regressed"])) {
    throw new UsageError(`Malformed monitor report. ${label}.regressed must be a string array.`);
  }
  if (!isStringArray(value["improved"])) {
    throw new UsageError(`Malformed monitor report. ${label}.improved must be a string array.`);
  }
}

function assertValidMonitorReport(report: unknown): asserts report is MonitorReport {
  if (!isPlainObject(report)) {
    throw new UsageError("Malformed monitor report. Expected an object.");
  }
  if (report["schemaVersion"] !== "0.8.0") {
    throw new UsageError(
      `Malformed monitor report. Unsupported schemaVersion "${String(report["schemaVersion"])}". Expected "0.8.0".`
    );
  }
  const rounds = report["rounds"];
  if (!Array.isArray(rounds)) {
    throw new UsageError("Malformed monitor report. rounds must be an array.");
  }
  for (let i = 0; i < rounds.length; i++) {
    const round = rounds[i];
    if (!isPlainObject(round)) {
      throw new UsageError(`Malformed monitor report. rounds[${i}] must be an object.`);
    }
    if (typeof round["id"] !== "string" || typeof round["capturedAt"] !== "string") {
      throw new UsageError(`Malformed monitor report. rounds[${i}] requires string id and capturedAt.`);
    }
    const pages = round["pages"];
    if (!Array.isArray(pages)) {
      throw new UsageError(`Malformed monitor report. rounds[${i}].pages must be an array.`);
    }
    for (let j = 0; j < pages.length; j++) {
      assertValidPoint(pages[j], `rounds[${i}].pages[${j}]`);
    }
  }
}

function isFetchErrorPoint(point: MonitorPoint): boolean {
  return point.error !== null || point.counts === null;
}

function effectiveCountTotal(counts: AuditCounts): number {
  return Math.max(counts.total, counts.pass + counts.warn + counts.fail + counts.info);
}

function buildUrlSeries(rounds: readonly MonitorRound[]): UrlSeries[] {
  const roundCount = rounds.length;
  if (roundCount === 0) {
    return [];
  }

  // Use Map per round so arbitrary URL keys cannot collide with Object.prototype properties.
  const roundMaps = rounds.map((round) => {
    const map = new Map<string, MonitorPoint>();
    for (const page of round.pages) {
      if (!map.has(page.url)) {
        map.set(page.url, page);
      }
    }
    return map;
  });

  const orderedUrls: string[] = [];
  const seen = new Set<string>();
  const latestRound = rounds[roundCount - 1];
  if (latestRound) {
    for (const page of latestRound.pages) {
      if (!seen.has(page.url)) {
        seen.add(page.url);
        orderedUrls.push(page.url);
      }
    }
  }
  for (const round of rounds) {
    for (const page of round.pages) {
      if (!seen.has(page.url)) {
        seen.add(page.url);
        orderedUrls.push(page.url);
      }
    }
  }

  const lastIdx = roundCount - 1;
  return orderedUrls.map((url, index) => {
    const slots: Array<MonitorPoint | null> = [];
    let firstSeenIdx = -1;
    let lastSeenIdx = -1;
    let maxTotal = 0;

    for (let i = 0; i < roundCount; i++) {
      const map = roundMaps[i];
      const point = map ? (map.get(url) ?? null) : null;
      slots.push(point);
      if (point !== null) {
        if (firstSeenIdx === -1) {
          firstSeenIdx = i;
        }
        lastSeenIdx = i;
        if (point.counts !== null) {
          maxTotal = Math.max(maxTotal, effectiveCountTotal(point.counts));
        }
      }
    }

    let lifecycle: UrlLifecycle = "active";
    if (slots[lastIdx] === null) {
      lifecycle = "removed";
    } else if (roundCount > 1 && slots[lastIdx - 1] === null) {
      lifecycle = firstSeenIdx === lastIdx ? "new" : "returned";
    }

    return { url, index, slots, firstSeenIdx, lastSeenIdx, lifecycle, maxTotal };
  });
}

function classifyPoint(series: UrlSeries, roundIdx: number): PointStateKind {
  const point = series.slots[roundIdx] ?? null;
  if (point === null) {
    return "missing";
  }
  if (isFetchErrorPoint(point)) {
    return "fetch-error";
  }
  if (point.comparable === true) {
    return "comparable";
  }
  if (point.comparable === false) {
    return "incomparable";
  }
  return roundIdx === 0 || roundIdx === series.firstSeenIdx ? "baseline" : "no-prior";
}

function summarizeOverview(
  rounds: readonly MonitorRound[],
  seriesList: readonly UrlSeries[]
): MonitorOverview {
  const latestRound = rounds.at(-1) ?? null;
  const latestCounts: AuditCounts = { total: 0, pass: 0, warn: 0, fail: 0, info: 0 };
  let latestFetched = 0;
  let latestFetchErrors = 0;
  let latestRegressedChecks = 0;
  let latestRegressedUrls = 0;
  let latestImprovedChecks = 0;
  let latestIncomparable = 0;
  let latestWarnings = 0;

  if (latestRound) {
    for (const page of latestRound.pages) {
      latestWarnings += page.warnings.length;
      const fetchErrored = isFetchErrorPoint(page);
      if (fetchErrored) {
        latestFetchErrors += 1;
      } else {
        latestFetched += 1;
      }
      if (page.counts !== null) {
        latestCounts.total += page.counts.total;
        latestCounts.pass += page.counts.pass;
        latestCounts.warn += page.counts.warn;
        latestCounts.fail += page.counts.fail;
        latestCounts.info += page.counts.info;
      }
      // Count directional changes only on fetched points whose adjacent comparison is comparable.
      if (!fetchErrored && page.comparable === true) {
        latestRegressedChecks += page.regressed.length;
        latestImprovedChecks += page.improved.length;
        if (page.regressed.length > 0) {
          latestRegressedUrls += 1;
        }
      } else if (!fetchErrored && page.comparable === false) {
        latestIncomparable += 1;
      }
    }
  }

  let newUrls = 0;
  let removedUrls = 0;
  for (const series of seriesList) {
    if (series.lifecycle === "new") {
      newUrls += 1;
    } else if (series.lifecycle === "removed") {
      removedUrls += 1;
    }
  }

  return {
    totalRuns: rounds.length,
    latestRound,
    trackedUrls: seriesList.length,
    activeUrls: latestRound ? latestRound.pages.length : 0,
    newUrls,
    removedUrls,
    latestFetched,
    latestFetchErrors,
    latestRegressedChecks,
    latestRegressedUrls,
    latestImprovedChecks,
    latestIncomparable,
    latestWarnings,
    latestCounts,
  };
}

function pluralize(count: number, singular: string, plural: string): string {
  return count === 1 ? `${count} ${singular}` : `${count} ${plural}`;
}

function formatCountsInline(counts: AuditCounts): string {
  return `${counts.pass} pass, ${counts.warn} warn, ${counts.fail} fail, ${counts.info} info (${counts.total} total)`;
}

function formatMonitorJson(report: MonitorReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}

function formatMonitorText(report: MonitorReport): string {
  const seriesList = buildUrlSeries(report.rounds);
  const overview = summarizeOverview(report.rounds, seriesList);
  const lines: string[] = [
    `GEO Evidence Technical Monitoring (schema ${report.schemaVersion})`,
    `Scope - ${SCOPE_NOTE}`,
  ];

  if (!overview.latestRound) {
    lines.push("Runs - 0 recorded", "No monitoring runs found.");
    return `${lines.join("\n")}\n`;
  }

  lines.push(
    `Current run - ${overview.latestRound.id} captured ${overview.latestRound.capturedAt} (${pluralize(overview.totalRuns, "run", "runs")} total)`,
    `Tracked URLs - ${overview.trackedUrls} total | ${overview.activeUrls} in latest | ${overview.newUrls} new | ${overview.removedUrls} removed`,
    `Latest status - ${overview.latestFetched} fetched | ${pluralize(overview.latestFetchErrors, "page fetch error", "page fetch errors")} | ${pluralize(overview.latestRegressedChecks, "comparable regression", "comparable regressions")} across ${pluralize(overview.latestRegressedUrls, "URL", "URLs")} | ${pluralize(overview.latestImprovedChecks, "improvement", "improvements")} | ${overview.latestIncomparable} incomparable | ${pluralize(overview.latestWarnings, "warning", "warnings")}`,
    `Latest checks - ${formatCountsInline(overview.latestCounts)}`
  );

  if (seriesList.length === 0) {
    lines.push("", "No URLs recorded in any run.");
    return `${lines.join("\n")}\n`;
  }

  const lastIdx = report.rounds.length - 1;
  for (const series of seriesList) {
    const latestPoint = series.slots[lastIdx] ?? null;
    const latestState = classifyPoint(series, lastIdx);
    const headerTags: string[] = [];
    if (series.lifecycle !== "active") {
      headerTags.push(LIFECYCLE_LABELS[series.lifecycle]);
    }
    if (latestPoint !== null) {
      headerTags.push(`latest ${STATE_LABELS[latestState].toLowerCase()}`);
      if (latestState === "comparable" && latestPoint.regressed.length > 0) {
        headerTags.push(pluralize(latestPoint.regressed.length, "regression", "regressions"));
      }
      if (latestState === "comparable" && latestPoint.improved.length > 0) {
        headerTags.push(pluralize(latestPoint.improved.length, "improvement", "improvements"));
      }
    }

    lines.push("", `URL ${series.url} [${headerTags.join(" | ")}]`);

    for (let i = 0; i < report.rounds.length; i++) {
      const round = report.rounds[i];
      if (!round) {
        continue;
      }
      const point = series.slots[i] ?? null;
      const state = classifyPoint(series, i);
      const prefix = `  #${i + 1} ${round.capturedAt} (${round.id}) [${STATE_LABELS[state].toUpperCase()}]`;

      if (point === null) {
        lines.push(`${prefix} Not present in this run`);
        continue;
      }

      const parts: string[] = [];
      if (point.counts !== null) {
        parts.push(formatCountsInline(point.counts));
      }
      if (point.error !== null) {
        parts.push(`error ${point.error}`);
      } else if (point.counts === null) {
        parts.push("page fetch failed without check counts");
      }
      if (point.finalUrl !== null && point.finalUrl !== point.url) {
        parts.push(`final ${point.finalUrl}`);
      }
      if (state === "comparable") {
        if (point.regressed.length > 0) {
          parts.push(`regressed [${point.regressed.join(", ")}]`);
        }
        if (point.improved.length > 0) {
          parts.push(`improved [${point.improved.join(", ")}]`);
        }
        if (point.regressed.length === 0 && point.improved.length === 0) {
          parts.push("no check status changes");
        }
      } else if (state === "incomparable") {
        parts.push("directional diff suppressed");
      }

      lines.push(`${prefix} ${parts.join(" | ")}`);
      for (const warning of point.warnings) {
        lines.push(`      warning - ${warning}`);
      }
    }
  }

  return `${lines.join("\n")}\n`;
}

function safeNonNegInt(value: number): number {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function renderCheckIdListHtml(ids: readonly string[], tone: "regressed" | "improved"): string {
  if (ids.length === 0) {
    return `<span class="muted">None</span>`;
  }
  const items = ids
    .map((id) => `<li><code class="id-chip id-chip-${tone}">${escapeHtml(id)}</code></li>`)
    .join("");
  return `<ul class="id-list" role="list">${items}</ul>`;
}

function renderStatePillHtml(state: PointStateKind): string {
  return `<span class="pill pill-${STATE_TONES[state]}">${escapeHtml(STATE_LABELS[state])}</span>`;
}

function renderCountsPillsHtml(counts: AuditCounts, extraHtml = ""): string {
  return `<div class="count-pills">
    <span class="mini-stat stat-pass">Pass ${escapeHtml(String(counts.pass))}</span>
    <span class="mini-stat stat-warn">Warn ${escapeHtml(String(counts.warn))}</span>
    <span class="mini-stat stat-fail">Fail ${escapeHtml(String(counts.fail))}</span>
    <span class="mini-stat stat-info">Info ${escapeHtml(String(counts.info))}</span>
    <span class="mini-stat stat-total">Total ${escapeHtml(String(counts.total))}</span>${extraHtml}
  </div>`;
}

function renderCountsCellHtml(point: MonitorPoint | null, state: PointStateKind): string {
  if (point === null) {
    return `<span class="muted">Not in run</span>`;
  }
  if (point.counts === null) {
    return `<span class="text-error">Page fetch failed</span>`;
  }
  const extra = state === "fetch-error" ? `<span class="pill pill-error">Fetch error</span>` : "";
  return renderCountsPillsHtml(point.counts, extra);
}

function renderMiniChartHtml(series: UrlSeries, rounds: readonly MonitorRound[]): string {
  const firstRound = rounds[0];
  const lastRound = rounds.at(-1);
  const spanText =
    firstRound && lastRound && rounds.length > 1
      ? `${pluralize(rounds.length, "run", "runs")} from ${firstRound.capturedAt} to ${lastRound.capturedAt}`
      : firstRound
        ? `1 run captured ${firstRound.capturedAt}`
        : "0 runs";

  const columnsHtml = rounds
    .map((round, idx) => {
      const point = series.slots[idx] ?? null;
      const state = classifyPoint(series, idx);
      const runNum = idx + 1;

      if (point === null) {
        const srText = `Run ${runNum} (${round.id}) captured ${round.capturedAt}. Missing gap. URL not present in this run.`;
        return `<li class="mini-col mini-col-missing">
          <span class="col-flag col-flag-muted" aria-hidden="true">GAP</span>
          <div class="col-plot" aria-hidden="true"><div class="col-slot-missing"></div></div>
          <span class="col-meta" aria-hidden="true">#${escapeHtml(String(runNum))}</span>
          <span class="col-sub" aria-hidden="true">gap</span>
          <span class="visually-hidden">${escapeHtml(srText)}</span>
        </li>`;
      }

      if (point.counts === null) {
        const srText = `Run ${runNum} (${round.id}) captured ${round.capturedAt}. Page fetch error. ${point.error ?? "Page fetch failed"}`;
        return `<li class="mini-col mini-col-error">
          <span class="col-flag col-flag-error" aria-hidden="true">ERR</span>
          <div class="col-plot" aria-hidden="true"><div class="col-slot-error"></div></div>
          <span class="col-meta" aria-hidden="true">#${escapeHtml(String(runNum))}</span>
          <span class="col-sub col-sub-error" aria-hidden="true">err</span>
          <span class="visually-hidden">${escapeHtml(srText)}</span>
        </li>`;
      }

      const c = point.counts;
      const pass = safeNonNegInt(c.pass);
      const info = safeNonNegInt(c.info);
      const warn = safeNonNegInt(c.warn);
      const fail = safeNonNegInt(c.fail);
      const sum = pass + info + warn + fail;
      const total = effectiveCountTotal(c);
      const scale =
        series.maxTotal > 0 && total > 0 ? Math.max(0.24, Math.min(1, total / series.maxTotal)) : 0.24;

      let flagLabel = "OK";
      let flagClass = "col-flag-ok";
      if (state === "fetch-error") {
        flagLabel = "ERR";
        flagClass = "col-flag-error";
      } else if (state === "incomparable") {
        flagLabel = "NC";
        flagClass = "col-flag-warn";
      } else if (state === "baseline") {
        flagLabel = "BASE";
        flagClass = "col-flag-accent";
      } else if (state === "comparable" && point.regressed.length > 0) {
        flagLabel = `-${point.regressed.length}`;
        flagClass = "col-flag-error";
      } else if (state === "comparable" && point.improved.length > 0) {
        flagLabel = `+${point.improved.length}`;
        flagClass = "col-flag-accent";
      } else if (state === "no-prior") {
        flagLabel = "NEW";
        flagClass = "col-flag-muted";
      }

      const subLabel =
        fail > 0 ? `F${fail}` : warn > 0 ? `W${warn}` : pass > 0 ? `P${pass}` : `T${total}`;
      const subClass = fail > 0 ? " col-sub-error" : warn > 0 ? " col-sub-warn" : "";
      const segmentsHtml =
        sum > 0
          ? [
              pass > 0 ? `<span class="seg seg-pass" style="--seg:${pass}"></span>` : "",
              info > 0 ? `<span class="seg seg-info" style="--seg:${info}"></span>` : "",
              warn > 0 ? `<span class="seg seg-warn" style="--seg:${warn}"></span>` : "",
              fail > 0 ? `<span class="seg seg-fail" style="--seg:${fail}"></span>` : "",
            ].join("")
          : `<span class="seg seg-empty" style="--seg:1"></span>`;

      const changeSummary =
        state === "comparable"
          ? ` Regressed ${point.regressed.length}. Improved ${point.improved.length}.`
          : state === "incomparable"
            ? " Incomparable snapshot."
            : "";
      const srText = `Run ${runNum} (${round.id}) captured ${round.capturedAt}. ${STATE_LABELS[state]}. ${formatCountsInline(c)}.${changeSummary}`;
      const colTone =
        state === "comparable" && point.regressed.length > 0
          ? " mini-col-regressed"
          : state === "baseline"
            ? " mini-col-baseline"
            : "";

      return `<li class="mini-col${colTone}">
        <span class="col-flag ${flagClass}" aria-hidden="true">${escapeHtml(flagLabel)}</span>
        <div class="col-plot" aria-hidden="true"><div class="col-bar" style="--scale:${scale.toFixed(3)}">${segmentsHtml}</div></div>
        <span class="col-meta" aria-hidden="true">#${escapeHtml(String(runNum))}</span>
        <span class="col-sub${subClass}" aria-hidden="true">${escapeHtml(subLabel)}</span>
        <span class="visually-hidden">${escapeHtml(srText)}</span>
      </li>`;
    })
    .join("\n");

  return `<figure class="history-figure">
    <figcaption class="figure-head">
      <span class="figure-title">Check history across ${escapeHtml(spanText)}</span>
      <ul class="chart-legend" role="list" aria-label="Chart legend">
        <li><span class="swatch swatch-pass" aria-hidden="true"></span>Pass</li>
        <li><span class="swatch swatch-info" aria-hidden="true"></span>Info</li>
        <li><span class="swatch swatch-warn" aria-hidden="true"></span>Warn</li>
        <li><span class="swatch swatch-fail" aria-hidden="true"></span>Fail</li>
        <li><span class="swatch swatch-error" aria-hidden="true"></span>Fetch error</li>
        <li><span class="swatch swatch-missing" aria-hidden="true"></span>Missing gap</li>
      </ul>
    </figcaption>
    <div class="chart-scroll" tabindex="0" role="region" aria-label="${escapeHtml(`Check count history chart for ${series.url}`)}">
      <ol class="mini-chart" role="list">${columnsHtml}</ol>
    </div>
  </figure>`;
}

function renderUrlTableHtml(series: UrlSeries, rounds: readonly MonitorRound[]): string {
  const captionId = `table-cap-${series.index}`;
  const rowsHtml = rounds
    .map((round, idx) => {
      const point = series.slots[idx] ?? null;
      const state = classifyPoint(series, idx);
      const rowClass =
        state === "missing"
          ? "row-missing"
          : state === "fetch-error"
            ? "row-error"
            : state === "comparable" && point !== null && point.regressed.length > 0
              ? "row-regressed"
              : "";

      const redirectHtml =
        point !== null && point.finalUrl !== null && point.finalUrl !== point.url
          ? `<div class="redirect-note">Redirected to <code>${escapeHtml(point.finalUrl)}</code></div>`
          : "";

      let regressedCell: string;
      let improvedCell: string;
      if (point === null || state === "fetch-error") {
        regressedCell = `<span class="muted">Unavailable</span>`;
        improvedCell = `<span class="muted">Unavailable</span>`;
      } else if (state === "incomparable") {
        regressedCell = `<span class="text-warn">Suppressed</span>`;
        improvedCell = `<span class="text-warn">Suppressed</span>`;
      } else if (state === "baseline" || state === "no-prior") {
        regressedCell = `<span class="muted">${escapeHtml(STATE_LABELS[state])}</span>`;
        improvedCell = `<span class="muted">${escapeHtml(STATE_LABELS[state])}</span>`;
      } else {
        regressedCell = renderCheckIdListHtml(point.regressed, "regressed");
        improvedCell = renderCheckIdListHtml(point.improved, "improved");
      }

      const notes: string[] = [];
      if (point !== null && point.error !== null) {
        notes.push(
          `<li class="note-item note-error"><span class="note-tag">Fetch error</span> <span>${escapeHtml(point.error)}</span></li>`
        );
      } else if (point !== null && point.counts === null) {
        notes.push(
          `<li class="note-item note-error"><span class="note-tag">Fetch error</span> <span>Page could not be audited</span></li>`
        );
      }
      if (point !== null) {
        for (const warning of point.warnings) {
          notes.push(
            `<li class="note-item note-warn"><span class="note-tag">Warning</span> <span>${escapeHtml(warning)}</span></li>`
          );
        }
      }
      const notesHtml =
        notes.length > 0
          ? `<ul class="notes-list" role="list">${notes.join("")}</ul>`
          : `<span class="muted">None</span>`;

      return `<tr class="${rowClass}">
        <th scope="row"><span class="run-num">#${escapeHtml(String(idx + 1))}</span><code class="run-id">${escapeHtml(round.id)}</code></th>
        <td class="cell-mono">${escapeHtml(round.capturedAt)}</td>
        <td>${renderStatePillHtml(state)}${redirectHtml}</td>
        <td>${renderCountsCellHtml(point, state)}</td>
        <td>${regressedCell}</td>
        <td>${improvedCell}</td>
        <td>${notesHtml}</td>
      </tr>`;
    })
    .join("\n");

  return `<div tabindex="0" role="region" aria-labelledby="${captionId}" class="table-wrapper">
    <table class="history-table">
      <caption id="${captionId}">Exact round counts and changes for ${escapeHtml(series.url)}</caption>
      <thead>
        <tr>
          <th scope="col">Run</th>
          <th scope="col">Captured</th>
          <th scope="col">Status</th>
          <th scope="col">Check Counts</th>
          <th scope="col">Regressed IDs</th>
          <th scope="col">Improved IDs</th>
          <th scope="col">Errors and Warnings</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  </div>`;
}

function renderLatestCalloutHtml(series: UrlSeries, rounds: readonly MonitorRound[]): string {
  const lastIdx = rounds.length - 1;
  const latestPoint = series.slots[lastIdx] ?? null;
  const latestState = classifyPoint(series, lastIdx);

  if (latestPoint === null) {
    const lastSeenRound = rounds[series.lastSeenIdx];
    const lastSeenText = lastSeenRound
      ? `Last seen in ${lastSeenRound.id} captured ${lastSeenRound.capturedAt}.`
      : "Not present in the latest run.";
    return `<div class="callout callout-missing"><span class="callout-label">Removed URL</span><p>${escapeHtml(lastSeenText)}</p></div>`;
  }

  const blocks: string[] = [];
  if (latestState === "fetch-error") {
    blocks.push(
      `<div class="callout callout-error"><span class="callout-label">Page fetch error</span><p>${escapeHtml(latestPoint.error ?? "Page fetch failed without check counts.")}</p></div>`
    );
  } else if (latestState === "comparable") {
    if (latestPoint.regressed.length > 0 || latestPoint.improved.length > 0) {
      const regPart =
        latestPoint.regressed.length > 0
          ? `<div class="delta-row"><span class="delta-tag delta-tag-reg">Regressed (${escapeHtml(String(latestPoint.regressed.length))})</span>${renderCheckIdListHtml(latestPoint.regressed, "regressed")}</div>`
          : "";
      const impPart =
        latestPoint.improved.length > 0
          ? `<div class="delta-row"><span class="delta-tag delta-tag-imp">Improved (${escapeHtml(String(latestPoint.improved.length))})</span>${renderCheckIdListHtml(latestPoint.improved, "improved")}</div>`
          : "";
      blocks.push(`<div class="callout callout-changes">${regPart}${impPart}</div>`);
    } else {
      blocks.push(
        `<div class="callout callout-neutral"><span class="callout-label">Latest comparison</span><p>No directional check regressions or improvements compared with the previous run.</p></div>`
      );
    }
  } else if (latestState === "incomparable") {
    blocks.push(
      `<div class="callout callout-warn"><span class="callout-label">Comparison suppressed</span><p>Adjacent comparison is not comparable so directional regression and improvement labels are withheld.</p></div>`
    );
  } else if (latestState === "baseline") {
    blocks.push(
      `<div class="callout callout-baseline"><span class="callout-label">Baseline point</span><p>First recorded capture for this URL. Subsequent runs compare against this point.</p></div>`
    );
  } else if (latestState === "no-prior") {
    blocks.push(
      `<div class="callout callout-neutral"><span class="callout-label">No adjacent comparison</span><p>The previous run was missing or had a fetch error so adjacent comparison was not bridged.</p></div>`
    );
  }

  if (latestPoint.warnings.length > 0) {
    const warnItems = latestPoint.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join("");
    blocks.push(
      `<div class="callout callout-warn"><span class="callout-label">Comparison warnings (${escapeHtml(String(latestPoint.warnings.length))})</span><ul class="warn-bullets" role="list">${warnItems}</ul></div>`
    );
  }

  return blocks.join("\n");
}

function renderUrlCardHtml(series: UrlSeries, rounds: readonly MonitorRound[]): string {
  const lastIdx = rounds.length - 1;
  const latestPoint = series.slots[lastIdx] ?? null;
  const latestState = classifyPoint(series, lastIdx);

  const badges: string[] = [];
  if (series.lifecycle === "new") {
    badges.push(`<span class="pill pill-accent">New URL</span>`);
  } else if (series.lifecycle === "returned") {
    badges.push(`<span class="pill pill-neutral">Returned</span>`);
  } else if (series.lifecycle === "removed") {
    badges.push(`<span class="pill pill-missing">Removed</span>`);
  }
  badges.push(renderStatePillHtml(latestState));

  if (latestState === "comparable" && latestPoint !== null && latestPoint.regressed.length > 0) {
    badges.push(
      `<span class="pill pill-error">${escapeHtml(pluralize(latestPoint.regressed.length, "regression", "regressions"))}</span>`
    );
  }
  if (latestState === "comparable" && latestPoint !== null && latestPoint.improved.length > 0) {
    badges.push(
      `<span class="pill pill-accent">${escapeHtml(pluralize(latestPoint.improved.length, "improvement", "improvements"))}</span>`
    );
  }

  const latestRedirect =
    latestPoint !== null && latestPoint.finalUrl !== null && latestPoint.finalUrl !== latestPoint.url
      ? `<p class="url-redirect">Latest final URL <code>${escapeHtml(latestPoint.finalUrl)}</code></p>`
      : "";
  const latestCountsBar =
    latestPoint !== null && latestPoint.counts !== null
      ? renderCountsPillsHtml(latestPoint.counts)
      : "";
  const cardTone =
    latestState === "fetch-error" ||
    (latestState === "comparable" && latestPoint !== null && latestPoint.regressed.length > 0)
      ? " url-card-alert"
      : series.lifecycle === "removed"
        ? " url-card-muted"
        : "";

  return `<article class="url-card${cardTone}" id="url-${series.index}">
    <div class="url-card-head">
      <div class="url-title-wrap">
        <h3 class="url-heading"><code>${escapeHtml(series.url)}</code></h3>
        ${latestRedirect}
      </div>
      <div class="badge-row">${badges.join("")}</div>
    </div>
    ${latestCountsBar}
    ${renderLatestCalloutHtml(series, rounds)}
    ${renderMiniChartHtml(series, rounds)}
    ${renderUrlTableHtml(series, rounds)}
  </article>`;
}

function renderQuickNavHtml(seriesList: readonly UrlSeries[], rounds: readonly MonitorRound[]): string {
  if (seriesList.length === 0) {
    return "";
  }
  const lastIdx = rounds.length - 1;
  const items = seriesList
    .map((series) => {
      const latestPoint = series.slots[lastIdx] ?? null;
      const state = classifyPoint(series, lastIdx);
      let tag = STATE_LABELS[state];
      let tagTone = STATE_TONES[state];
      if (state === "comparable" && latestPoint !== null && latestPoint.regressed.length > 0) {
        tag = `${latestPoint.regressed.length} reg`;
        tagTone = "error";
      } else if (series.lifecycle === "removed") {
        tag = "Removed";
        tagTone = "missing";
      } else if (series.lifecycle === "new" && state !== "fetch-error") {
        tag = "New";
        tagTone = "accent";
      }
      return `<li><a class="jump-link" href="#url-${series.index}"><code class="jump-url">${escapeHtml(series.url)}</code><span class="pill pill-${tagTone}">${escapeHtml(tag)}</span></a></li>`;
    })
    .join("\n");

  return `<nav class="url-nav" aria-label="Tracked URLs">
    <p class="nav-label">Jump to URL (${escapeHtml(String(seriesList.length))})</p>
    <ul class="jump-list" role="list">${items}</ul>
  </nav>`;
}

const DASHBOARD_CSS = `
  :root {
    color-scheme: dark;
    --bg-950: #070b12; --bg-900: #0b111c; --bg-850: #101826; --bg-800: #162133;
    --ink-100: #f1f4f8; --ink-200: #c3cedd; --ink-400: #8a9bb2;
    --lime-400: #c8ff2e; --mint-400: #6ee7b7; --sky-300: #7dd3fc;
    --amber-400: #f5c451; --coral-400: #ff7070; --violet-300: #c4b5fd;
    --surface-ground: var(--bg-950); --surface-elevated: var(--bg-900);
    --surface-panel: var(--bg-850); --surface-hover: var(--bg-800);
    --text-primary: var(--ink-100); --text-body: var(--ink-200); --text-muted: var(--ink-400);
    --accent: var(--lime-400); --accent-ink: var(--bg-950);
    --accent-tint: rgba(200, 255, 46, 0.1); --pass-tint: rgba(110, 231, 183, 0.12);
    --warn-tint: rgba(245, 196, 81, 0.12); --error-tint: rgba(255, 112, 112, 0.14);
    --missing-tint: rgba(196, 181, 253, 0.12);
    --border-subtle: rgba(214, 228, 255, 0.11); --border-strong: rgba(214, 228, 255, 0.24);
    --border-accent: rgba(200, 255, 46, 0.45); --grid-hairline: rgba(214, 228, 255, 0.035);
    --font-sans: "Inter", "SF Pro Display", "Helvetica Neue", "Segoe UI", system-ui, -apple-system, sans-serif;
    --font-mono: "SF Mono", "JetBrains Mono", "Menlo", "Consolas", ui-monospace, monospace;
    --text-h1: clamp(1.5rem, 1.15rem + 1.4vw, 2.35rem);
    --text-h2: clamp(1.15rem, 1.02rem + 0.55vw, 1.45rem);
    --text-stat: clamp(1.35rem, 1.1rem + 0.9vw, 1.95rem);
    --gutter: clamp(0.75rem, 2.8vw, 2rem);
    --radius-sm: 4px; --radius-md: 8px; --radius-lg: 12px;
  }
  *, *::before, *::after { box-sizing: border-box; }
  html {
    background-color: var(--surface-ground); color: var(--text-body);
    font-family: var(--font-sans); line-height: 1.55;
    -webkit-text-size-adjust: 100%; text-size-adjust: 100%; overflow-x: clip;
  }
  body {
    margin: 0; min-block-size: 100dvh; display: flex; flex-direction: column;
    background-color: var(--surface-ground);
    background-image:
      linear-gradient(to right, var(--grid-hairline) 1px, transparent 1px),
      linear-gradient(to bottom, var(--grid-hairline) 1px, transparent 1px);
    background-size: 72px 72px; background-position: top center;
    color: var(--text-body); font-size: 0.9375rem; overflow-x: clip;
  }
  h1, h2, h3, p, figure, ul, ol { margin: 0; }
  ul, ol { padding: 0; list-style: none; }
  code { font-family: var(--font-mono); }
  :where(a:any-link, [tabindex="0"], [tabindex="-1"]):focus-visible {
    outline: 2px solid var(--accent); outline-offset: 3px;
  }
  .visually-hidden:where(:not(:focus-within, :active)) {
    position: absolute !important; clip-path: inset(50%) !important; overflow: hidden !important;
    width: 1px !important; height: 1px !important; margin: -1px !important;
    padding: 0 !important; border: 0 !important; white-space: nowrap !important;
  }
  .skip-link {
    position: fixed; inset-block-start: 0.75rem; inset-inline-start: 0.75rem; z-index: 200;
    padding: 0.6rem 0.95rem; background-color: var(--accent); color: var(--accent-ink);
    font-family: var(--font-mono); font-size: 0.75rem; font-weight: 700;
    letter-spacing: 0.08em; text-transform: uppercase; text-decoration: none; border-radius: var(--radius-sm);
  }
  .container { inline-size: 100%; max-inline-size: 78rem; margin-inline: auto; padding-inline: var(--gutter); }
  .site-header {
    border-block-end: 1px solid var(--border-subtle);
    background: linear-gradient(180deg, rgba(16, 24, 38, 0.92), rgba(7, 11, 18, 0.94));
    padding-block: clamp(1.25rem, 3dvh, 2rem);
  }
  .brand-row {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: 0.65rem 1rem; margin-block-end: 0.85rem;
  }
  .brand-lockup { display: inline-flex; align-items: center; gap: 0.65rem; }
  .brand-mark {
    position: relative; inline-size: 1.75rem; block-size: 1.75rem; border-radius: 6px;
    background-color: var(--surface-panel); border: 1px solid var(--border-strong); flex-shrink: 0; overflow: hidden;
  }
  .brand-mark::before {
    content: ""; position: absolute; inset-block-start: 0.28rem; inset-inline-start: 0.68rem;
    inline-size: 0.24rem; block-size: 1.2rem; background-color: var(--accent);
    transform: rotate(32deg); border-radius: 1px;
  }
  .brand-mark::after {
    content: ""; position: absolute; inset-block-end: 0.28rem; inset-inline-end: 0.34rem;
    inline-size: 0.34rem; block-size: 0.34rem; background-color: var(--ink-100); border-radius: 999px;
  }
  .brand-name { font-weight: 700; font-size: 0.95rem; letter-spacing: -0.02em; color: var(--text-primary); }
  .kicker {
    display: inline-flex; align-items: center; gap: 0.5rem; font-family: var(--font-mono);
    font-size: 0.72rem; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-muted);
  }
  .kicker-dot {
    inline-size: 0.45rem; block-size: 0.45rem; border-radius: 999px;
    background-color: var(--accent); box-shadow: 0 0 10px rgba(200, 255, 46, 0.5);
  }
  .hero-title {
    color: var(--text-primary); font-size: var(--text-h1); font-weight: 700;
    line-height: 1.08; letter-spacing: -0.03em; margin-block-end: 0.55rem;
  }
  .scope-note { max-inline-size: 56rem; font-size: 0.875rem; color: var(--text-muted); margin-block-end: 1.25rem; }
  .kpi-region { container-type: inline-size; }
  .kpi-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; }
  @container (width >= 520px) { .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
  @container (width >= 900px) { .kpi-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); } }
  .kpi-card {
    display: grid; align-content: start; gap: 0.3rem; padding: 0.9rem 1rem;
    background-color: var(--surface-elevated); border: 1px solid var(--border-subtle);
    border-radius: var(--radius-md); min-inline-size: 0;
  }
  .kpi-accent { border-color: var(--border-accent); background-color: rgba(200, 255, 46, 0.04); }
  .kpi-alert { border-color: rgba(255, 112, 112, 0.45); background-color: rgba(255, 112, 112, 0.06); }
  .kpi-label {
    font-family: var(--font-mono); font-size: 0.7rem; letter-spacing: 0.1em;
    text-transform: uppercase; color: var(--text-muted);
  }
  .kpi-value {
    font-family: var(--font-mono); font-size: var(--text-stat); font-weight: 700;
    line-height: 1.1; font-variant-numeric: tabular-nums; color: var(--text-primary); overflow-wrap: anywhere;
  }
  .kpi-value-id { font-size: clamp(0.95rem, 0.85rem + 0.35vw, 1.12rem); line-height: 1.3; }
  .kpi-accent .kpi-value { color: var(--accent); }
  .kpi-alert .kpi-value { color: var(--coral-400); }
  .kpi-sub { font-family: var(--font-mono); font-size: 0.74rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .main-content { flex: 1 0 auto; padding-block: clamp(1.25rem, 3dvh, 2.25rem) clamp(2rem, 5dvh, 3.25rem); }
  .url-nav {
    margin-block-end: 1.5rem; padding: 0.9rem 1rem; background-color: var(--surface-elevated);
    border: 1px solid var(--border-subtle); border-radius: var(--radius-md);
  }
  .nav-label {
    font-family: var(--font-mono); font-size: 0.72rem; letter-spacing: 0.1em;
    text-transform: uppercase; color: var(--text-muted); margin-block-end: 0.65rem;
  }
  .jump-list { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .jump-link {
    display: inline-flex; align-items: center; gap: 0.5rem; min-block-size: 2rem; max-inline-size: 100%;
    padding: 0.3rem 0.6rem; background-color: var(--surface-panel); border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm); color: var(--text-primary); text-decoration: none; font-size: 0.8rem;
  }
  .jump-link:hover { border-color: var(--border-accent); background-color: var(--surface-hover); }
  .jump-url { font-size: 0.76rem; overflow-wrap: anywhere; }
  .section-heading {
    color: var(--text-primary); font-size: var(--text-h2); font-weight: 650;
    letter-spacing: -0.025em; margin-block-end: 1rem;
  }
  .url-stack { display: grid; gap: 1.25rem; }
  .url-card {
    display: grid; gap: 0.9rem; padding: clamp(0.9rem, 2.2vw, 1.35rem);
    background-color: var(--surface-elevated); border: 1px solid var(--border-subtle);
    border-inline-start: 3px solid var(--border-strong); border-radius: var(--radius-lg);
    min-inline-size: 0; scroll-margin-block-start: 1rem; container-type: inline-size;
  }
  .url-card-alert { border-inline-start-color: var(--coral-400); }
  .url-card-muted { border-inline-start-color: var(--violet-300); }
  .url-card-head {
    display: flex; flex-wrap: wrap; align-items: flex-start; justify-content: space-between; gap: 0.6rem 1rem;
  }
  .url-title-wrap { min-inline-size: 0; flex: 1 1 15rem; }
  .url-heading {
    font-size: clamp(0.95rem, 0.88rem + 0.3vw, 1.12rem); font-weight: 650;
    color: var(--text-primary); line-height: 1.35; overflow-wrap: anywhere;
  }
  .url-redirect { margin-block-start: 0.3rem; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .url-redirect code { color: var(--amber-400); }
  .badge-row { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
  .pill {
    display: inline-flex; align-items: center; padding: 0.16rem 0.52rem; border-radius: 999px;
    border: 1px solid transparent; font-family: var(--font-mono); font-size: 0.7rem;
    font-weight: 650; letter-spacing: 0.05em; text-transform: uppercase; white-space: nowrap;
  }
  .pill-accent, .pill-baseline { background: var(--accent-tint); color: var(--accent); border-color: var(--border-accent); }
  .pill-pass { background: var(--pass-tint); color: var(--mint-400); border-color: rgba(110, 231, 183, 0.34); }
  .pill-warn { background: var(--warn-tint); color: var(--amber-400); border-color: rgba(245, 196, 81, 0.34); }
  .pill-error { background: var(--error-tint); color: var(--coral-400); border-color: rgba(255, 112, 112, 0.42); }
  .pill-missing { background: var(--missing-tint); color: var(--violet-300); border-color: rgba(196, 181, 253, 0.36); }
  .pill-neutral { background: rgba(214, 228, 255, 0.08); color: var(--ink-200); border-color: var(--border-subtle); }
  .count-pills { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
  .mini-stat {
    display: inline-block; padding: 0.14rem 0.45rem; border-radius: var(--radius-sm);
    font-family: var(--font-mono); font-size: 0.73rem; font-variant-numeric: tabular-nums;
    border: 1px solid var(--border-subtle); background-color: var(--surface-panel);
  }
  .stat-pass { color: var(--mint-400); border-color: rgba(110, 231, 183, 0.28); }
  .stat-warn { color: var(--amber-400); border-color: rgba(245, 196, 81, 0.28); }
  .stat-fail { color: var(--coral-400); border-color: rgba(255, 112, 112, 0.34); }
  .stat-info { color: var(--sky-300); border-color: rgba(125, 211, 252, 0.28); }
  .stat-total { color: var(--text-muted); }
  .callout {
    display: grid; gap: 0.35rem; padding: 0.7rem 0.85rem; border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle); background-color: var(--surface-panel);
    font-size: 0.85rem; overflow-wrap: anywhere;
  }
  .callout-error { border-color: rgba(255, 112, 112, 0.42); background-color: var(--error-tint); }
  .callout-warn { border-color: rgba(245, 196, 81, 0.38); background-color: var(--warn-tint); }
  .callout-baseline { border-color: var(--border-accent); background-color: rgba(200, 255, 46, 0.05); }
  .callout-missing { border-color: rgba(196, 181, 253, 0.35); background-color: var(--missing-tint); }
  .callout-changes { border-color: var(--border-strong); }
  .callout-label {
    font-family: var(--font-mono); font-size: 0.7rem; font-weight: 700;
    letter-spacing: 0.09em; text-transform: uppercase; color: var(--text-primary);
  }
  .callout-error .callout-label { color: var(--coral-400); }
  .callout-warn .callout-label { color: var(--amber-400); }
  .callout-baseline .callout-label { color: var(--accent); }
  .callout-missing .callout-label { color: var(--violet-300); }
  .delta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem; }
  .delta-tag { font-family: var(--font-mono); font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; }
  .delta-tag-reg { color: var(--coral-400); }
  .delta-tag-imp { color: var(--accent); }
  .id-list { display: inline-flex; flex-wrap: wrap; gap: 0.3rem; }
  .id-chip { display: inline-block; padding: 0.1rem 0.42rem; border-radius: var(--radius-sm); font-size: 0.75rem; overflow-wrap: anywhere; }
  .id-chip-regressed { background-color: var(--error-tint); color: var(--coral-400); border: 1px solid rgba(255, 112, 112, 0.38); }
  .id-chip-improved { background-color: var(--accent-tint); color: var(--accent); border: 1px solid var(--border-accent); }
  .warn-bullets { display: grid; gap: 0.25rem; padding-inline-start: 1rem; list-style: disc; color: var(--text-primary); }
  .history-figure {
    display: grid; gap: 0.55rem; padding: 0.85rem; background-color: var(--surface-ground);
    border: 1px solid var(--border-subtle); border-radius: var(--radius-md); min-inline-size: 0;
  }
  .figure-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.5rem 1rem; }
  .figure-title { font-family: var(--font-mono); font-size: 0.73rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted); }
  .chart-legend { display: flex; flex-wrap: wrap; gap: 0.4rem 0.75rem; font-family: var(--font-mono); font-size: 0.7rem; color: var(--text-muted); }
  .chart-legend li { display: inline-flex; align-items: center; gap: 0.35rem; }
  .swatch { inline-size: 0.65rem; block-size: 0.65rem; border-radius: 2px; flex-shrink: 0; }
  .swatch-pass { background-color: var(--mint-400); }
  .swatch-info { background-color: var(--sky-300); }
  .swatch-warn { background-color: var(--amber-400); }
  .swatch-fail { background-color: var(--coral-400); }
  .swatch-error {
    background: repeating-linear-gradient(-45deg, rgba(255, 112, 112, 0.85) 0 3px, rgba(255, 112, 112, 0.18) 3px 6px);
    border: 1px solid var(--coral-400);
  }
  .swatch-missing { background: transparent; border: 1px dashed var(--violet-300); }
  .chart-scroll { overflow-x: auto; max-inline-size: 100%; padding-block: 0.35rem 0.25rem; }
  .mini-chart { display: flex; align-items: flex-end; gap: 0.45rem; min-inline-size: max-content; }
  .mini-col {
    flex: 0 0 2.35rem; display: flex; flex-direction: column; align-items: center; gap: 0.24rem;
    padding: 0.3rem 0.2rem; border-radius: var(--radius-sm);
    background-color: rgba(16, 24, 38, 0.6); border: 1px solid transparent;
  }
  .mini-col-baseline { border-color: rgba(200, 255, 46, 0.32); }
  .mini-col-regressed { border-color: rgba(255, 112, 112, 0.48); background-color: rgba(255, 112, 112, 0.07); }
  .mini-col-error { border-color: rgba(255, 112, 112, 0.35); }
  .mini-col-missing { background-color: transparent; border-color: rgba(196, 181, 253, 0.22); }
  .col-flag { font-family: var(--font-mono); font-size: 0.62rem; font-weight: 700; line-height: 1; letter-spacing: 0.04em; white-space: nowrap; }
  .col-flag-accent { color: var(--accent); }
  .col-flag-ok { color: var(--mint-400); }
  .col-flag-warn { color: var(--amber-400); }
  .col-flag-error { color: var(--coral-400); }
  .col-flag-muted { color: var(--text-muted); }
  .col-plot {
    inline-size: 1.35rem; block-size: 3.75rem; display: flex;
    align-items: flex-end; justify-content: center; border-block-end: 1px solid var(--border-subtle);
  }
  .col-bar {
    inline-size: 100%; block-size: calc(var(--scale, 1) * 3.5rem);
    display: flex; flex-direction: column-reverse; border-radius: 3px 3px 0 0;
    overflow: hidden; background-color: var(--surface-panel);
  }
  .seg { flex: var(--seg, 0) 0 0; min-block-size: 2px; }
  .seg-pass { background-color: var(--mint-400); }
  .seg-info { background-color: var(--sky-300); }
  .seg-warn { background-color: var(--amber-400); }
  .seg-fail { background-color: var(--coral-400); }
  .seg-empty { background-color: var(--border-strong); }
  .col-slot-error {
    inline-size: 100%; block-size: 2.9rem; border-radius: 3px 3px 0 0; border: 1px solid var(--coral-400);
    background: repeating-linear-gradient(-45deg, rgba(255, 112, 112, 0.55) 0 4px, rgba(255, 112, 112, 0.12) 4px 8px);
  }
  .col-slot-missing {
    inline-size: 100%; block-size: 2.1rem; border-radius: 3px 3px 0 0;
    border: 1px dashed rgba(196, 181, 253, 0.55); background-color: rgba(196, 181, 253, 0.05);
  }
  .col-meta, .col-sub { font-family: var(--font-mono); font-variant-numeric: tabular-nums; line-height: 1; }
  .col-meta { font-size: 0.65rem; color: var(--text-muted); }
  .col-sub { font-size: 0.64rem; color: var(--ink-200); }
  .col-sub-error { color: var(--coral-400); }
  .col-sub-warn { color: var(--amber-400); }
  .table-wrapper {
    overflow: auto; max-inline-size: 100%; max-block-size: min(460px, 72dvh);
    border: 1px solid var(--border-subtle); border-radius: var(--radius-md);
    background-color: var(--surface-ground); container-type: inline-size;
  }
  .history-table {
    inline-size: 100%; border-collapse: separate; border-spacing: 0; font-size: 0.83rem; text-align: start;
    --col-2: "Captured"; --col-3: "Status"; --col-4: "Check Counts";
    --col-5: "Regressed IDs"; --col-6: "Improved IDs"; --col-7: "Errors and Warnings";
  }
  .history-table caption {
    padding: 0.65rem 0.85rem; text-align: start; font-family: var(--font-mono); font-size: 0.72rem;
    letter-spacing: 0.06em; text-transform: uppercase; color: var(--text-muted);
    background-color: var(--surface-panel); border-block-end: 1px solid var(--border-subtle); overflow-wrap: anywhere;
  }
  .history-table thead { position: sticky; inset-block-start: 0; z-index: 2; background-color: var(--surface-panel); }
  .history-table th, .history-table td {
    padding: 0.6rem 0.75rem; border-block-end: 1px solid var(--border-subtle);
    vertical-align: top; overflow-wrap: anywhere;
  }
  .history-table thead th {
    font-family: var(--font-mono); font-size: 0.7rem; font-weight: 650; letter-spacing: 0.08em;
    text-transform: uppercase; color: var(--text-muted); white-space: nowrap; background-color: var(--surface-panel);
  }
  .history-table thead th:first-child { position: sticky; inset-inline-start: 0; z-index: 3; }
  .history-table tbody th {
    position: sticky; inset-inline-start: 0; z-index: 1; background-color: var(--surface-elevated);
    color: var(--text-primary); font-weight: 600; white-space: nowrap;
  }
  .history-table tbody tr:last-child th, .history-table tbody tr:last-child td { border-block-end: 0; }
  .row-error td { background-color: rgba(255, 112, 112, 0.05); }
  .row-regressed td { background-color: rgba(255, 112, 112, 0.04); }
  .row-missing td { background-color: rgba(196, 181, 253, 0.03); }
  .run-num { display: inline-block; margin-inline-end: 0.35rem; font-family: var(--font-mono); font-size: 0.72rem; color: var(--accent); }
  .run-id { font-size: 0.76rem; color: var(--text-primary); }
  .cell-mono { font-family: var(--font-mono); font-size: 0.76rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .redirect-note { margin-block-start: 0.3rem; font-size: 0.75rem; color: var(--amber-400); }
  .notes-list { display: grid; gap: 0.3rem; }
  .note-item { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: baseline; font-size: 0.78rem; }
  .note-tag {
    font-family: var(--font-mono); font-size: 0.66rem; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.05em; padding: 0.08rem 0.36rem; border-radius: 3px;
  }
  .note-error .note-tag { background: var(--error-tint); color: var(--coral-400); }
  .note-warn .note-tag { background: var(--warn-tint); color: var(--amber-400); }
  .muted { color: var(--text-muted); }
  .text-error { color: var(--coral-400); font-weight: 600; }
  .text-warn { color: var(--amber-400); font-weight: 600; }
  @container (width < 600px) {
    .history-table, .history-table thead, .history-table tbody, .history-table tr, .history-table th, .history-table td { display: block; }
    .history-table thead { display: none; }
    .history-table tbody { display: grid; gap: 0.75rem; padding: 0.65rem; }
    .history-table tbody tr {
      border: 1px solid var(--border-subtle); border-radius: var(--radius-md); background-color: var(--surface-elevated);
    }
    .history-table tbody th {
      position: sticky; inset-block-start: 0; z-index: 2; white-space: normal;
      background-color: var(--surface-panel); border-block-end: 1px solid var(--border-subtle);
      border-radius: var(--radius-md) var(--radius-md) 0 0;
    }
    .history-table td { display: grid; gap: 0.25rem; padding: 0.5rem 0.75rem; }
    .history-table td::before {
      font-family: var(--font-mono); font-size: 0.68rem; font-weight: 650;
      letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted);
    }
    .history-table td:nth-child(2)::before { content: var(--col-2); }
    .history-table td:nth-child(3)::before { content: var(--col-3); }
    .history-table td:nth-child(4)::before { content: var(--col-4); }
    .history-table td:nth-child(5)::before { content: var(--col-5); }
    .history-table td:nth-child(6)::before { content: var(--col-6); }
    .history-table td:nth-child(7)::before { content: var(--col-7); }
    .cell-mono { white-space: normal; }
  }
  .empty-panel {
    padding: 1.5rem; background-color: var(--surface-elevated);
    border: 1px solid var(--border-subtle); border-radius: var(--radius-md); color: var(--text-muted);
  }
  .site-footer {
    border-block-start: 1px solid var(--border-subtle); background-color: var(--surface-elevated);
    padding-block: 1.1rem; font-family: var(--font-mono); font-size: 0.74rem; color: var(--text-muted);
  }
  .footer-inner { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.5rem 1.25rem; }
  @media (pointer: coarse) { .jump-link { min-block-size: 2.75rem; } }
  @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
  @media (forced-colors: active) {
    .kpi-card, .url-card, .url-nav, .history-figure, .table-wrapper, .callout, .pill, .mini-stat,
    .col-bar, .col-slot-error, .col-slot-missing { border: 1px solid CanvasText; }
    :where(a:any-link, [tabindex="0"], [tabindex="-1"]):focus-visible { outline: 3px solid Highlight; outline-offset: 2px; }
  }
  @media print {
    :root {
      color-scheme: light;
      --surface-ground: #ffffff; --surface-elevated: #ffffff; --surface-panel: #f8fafc;
      --text-primary: #0f172a; --text-body: #1e293b; --text-muted: #475569;
      --accent: #365314; --accent-tint: #ecfccb; --mint-400: #15803d; --pass-tint: #dcfce7;
      --sky-300: #0369a1; --amber-400: #a16207; --warn-tint: #fef9c3;
      --coral-400: #b91c1c; --error-tint: #fee2e2; --violet-300: #6d28d9; --missing-tint: #f3e8ff;
      --border-subtle: #cbd5e1; --border-strong: #94a3b8; --border-accent: #65a30d;
    }
    * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    body { background: #ffffff; background-image: none; color: #0f172a; font-size: 11px; }
    .skip-link, .url-nav { display: none; }
    .site-header { background: #ffffff; padding-block: 0.75rem; }
    .kpi-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    .kpi-card, .history-figure, .callout, .history-table tbody tr { break-inside: avoid; }
    h1, h2, h3, .url-card-head { break-after: avoid; }
    .table-wrapper, .chart-scroll { overflow: visible; max-block-size: none; }
    .mini-chart { flex-wrap: wrap; min-inline-size: 0; }
    .history-table thead, .history-table thead th:first-child, .history-table tbody th { position: static; }
  }
`;

function formatMonitorHtml(report: MonitorReport): string {
  const seriesList = buildUrlSeries(report.rounds);
  const overview = summarizeOverview(report.rounds, seriesList);
  const latestRunText = overview.latestRound ? overview.latestRound.id : "None";
  const latestCapturedText = overview.latestRound ? overview.latestRound.capturedAt : "No recorded capture";
  const regCardTone = overview.latestRegressedChecks > 0 ? " kpi-alert" : " kpi-accent";
  const errCardTone = overview.latestFetchErrors > 0 ? " kpi-alert" : "";

  const urlSectionBody =
    seriesList.length > 0
      ? seriesList.map((series) => renderUrlCardHtml(series, report.rounds)).join("\n")
      : `<div class="empty-panel"><p>No monitoring runs or URLs recorded in this report.</p></div>`;

  const lifecycleParts: string[] = [`${overview.activeUrls} active`];
  if (overview.newUrls > 0) {
    lifecycleParts.push(`${overview.newUrls} new`);
  }
  if (overview.removedUrls > 0) {
    lifecycleParts.push(`${overview.removedUrls} removed`);
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>Technical Crawl Monitoring | GEO Evidence</title>
<style>${DASHBOARD_CSS}</style>
</head>
<body>
  <a class="skip-link visually-hidden" href="#content">Skip to main content</a>
  <header class="site-header">
    <div class="container">
      <div class="brand-row">
        <div class="brand-lockup">
          <span class="brand-mark" aria-hidden="true"></span>
          <span class="brand-name">GEO Evidence</span>
        </div>
        <p class="kicker">
          <span class="kicker-dot" aria-hidden="true"></span>
          <span>Technical Monitoring &middot; Schema ${escapeHtml(report.schemaVersion)}</span>
        </p>
      </div>
      <h1 id="content" class="hero-title" tabindex="-1">Technical Crawl Monitoring</h1>
      <p class="scope-note">${escapeHtml(SCOPE_NOTE)}</p>
      <div class="kpi-region">
        <div class="kpi-grid">
          <div class="kpi-card">
            <span class="kpi-label">Current Run</span>
            <span class="kpi-value kpi-value-id">${escapeHtml(latestRunText)}</span>
            <span class="kpi-sub">${escapeHtml(latestCapturedText)} &middot; ${escapeHtml(pluralize(overview.totalRuns, "run", "runs"))}</span>
          </div>
          <div class="kpi-card${regCardTone}">
            <span class="kpi-label">Latest Regressions</span>
            <span class="kpi-value">${escapeHtml(String(overview.latestRegressedChecks))}</span>
            <span class="kpi-sub">${escapeHtml(pluralize(overview.latestRegressedUrls, "URL", "URLs"))} regressed &middot; ${escapeHtml(pluralize(overview.latestImprovedChecks, "improvement", "improvements"))}</span>
          </div>
          <div class="kpi-card${errCardTone}">
            <span class="kpi-label">Page Fetch Errors</span>
            <span class="kpi-value">${escapeHtml(String(overview.latestFetchErrors))}</span>
            <span class="kpi-sub">${escapeHtml(String(overview.latestFetched))} fetched &middot; ${escapeHtml(String(overview.latestIncomparable))} incomparable &middot; ${escapeHtml(String(overview.latestWarnings))} warn</span>
          </div>
          <div class="kpi-card">
            <span class="kpi-label">Latest Check Counts</span>
            ${renderCountsPillsHtml(overview.latestCounts)}
            <span class="kpi-sub">${escapeHtml(lifecycleParts.join(" / "))}</span>
          </div>
        </div>
      </div>
    </div>
  </header>

  <main class="main-content">
    <div class="container">
      ${renderQuickNavHtml(seriesList, report.rounds)}
      <h2 class="section-heading">URL Monitoring History (${escapeHtml(String(seriesList.length))})</h2>
      <div class="url-stack">
        ${urlSectionBody}
      </div>
    </div>
  </main>

  <footer class="site-footer">
    <div class="container footer-inner">
      <span>GEO Evidence offline technical monitoring report</span>
      <span>Schema ${escapeHtml(report.schemaVersion)} &middot; ${escapeHtml(pluralize(overview.totalRuns, "recorded run", "recorded runs"))}</span>
    </div>
  </footer>
</body>
</html>
`;
}

export function formatMonitor(report: MonitorReport, format: OutputFormat): string {
  assertValidMonitorReport(report);

  switch (format) {
    case "json":
      return formatMonitorJson(report);
    case "html":
      return formatMonitorHtml(report);
    case "text":
      return formatMonitorText(report);
    default: {
      const unknownFormat: never = format;
      throw new UsageError(
        `Unsupported monitor output format "${String(unknownFormat)}". Expected "text", "json", or "html".`
      );
    }
  }
}
