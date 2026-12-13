import { measureRuns } from "./measure.js";
import type { MetricKey, Summary } from "./measure.js";
import { parseRuns, serializeRuns } from "./runs.js";
import type { RunRow } from "./runs.js";
import { UsageError } from "./types.js";

export const TREND_SCHEMA_VERSION = "0.5.0" as const;

export type TrendPoint = {
  campaignId: string;
  summary: Summary | null;
  comparable: boolean | null;
  deltaPp: Record<MetricKey, number | null> | null;
  warnings: string[];
};

export type TrendReport = {
  schemaVersion: "0.5.0";
  overall: TrendPoint[];
  models: {
    platform: string;
    model: string;
    points: TrendPoint[];
  }[];
};

interface ModelIdentity {
  platform: string;
  model: string;
}

interface ParsedRound {
  csv: string;
  campaignId: string;
  rowsByModel: Map<string, RunRow[]>;
}

function cell(row: RunRow, key: string): string {
  return Object.prototype.hasOwnProperty.call(row, key)
    ? (row[key] ?? "").trim()
    : "";
}

function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareModelIdentity(a: ModelIdentity, b: ModelIdentity): number {
  const platformCmp = compareStrings(a.platform, b.platform);
  if (platformCmp !== 0) {
    return platformCmp;
  }
  return compareStrings(a.model, b.model);
}

function extractSingleCampaignId(rows: RunRow[], inputIndex: number): string {
  const campaigns = new Set<string>();
  for (const row of rows) {
    campaigns.add(cell(row, "campaign_id"));
  }

  if (campaigns.size !== 1) {
    const list = Array.from(campaigns).sort(compareStrings);
    throw new UsageError(
      `Trend input #${inputIndex + 1} must contain exactly one campaign_id, found ${campaigns.size} (${list.join(", ")}).`
    );
  }

  const [campaignId] = campaigns;
  if (campaignId === undefined || campaignId.length === 0) {
    throw new UsageError(
      `Trend input #${inputIndex + 1} is missing a valid campaign_id.`
    );
  }

  return campaignId;
}

export function trendRuns(csvs: string[]): TrendReport {
  if (!Array.isArray(csvs)) {
    throw new UsageError("trendRuns expects an array of reviewed CSV strings.");
  }
  if (csvs.length < 2) {
    throw new UsageError(
      `trendRuns requires at least 2 reviewed CSV inputs, received ${csvs.length}.`
    );
  }

  const rounds: ParsedRound[] = [];
  const seenCampaignIds = new Set<string>();
  // Use a JSON-serialized tuple as the key to avoid collisions from concatenated platform/model display names.
  const allModels = new Map<string, ModelIdentity>();

  for (let i = 0; i < csvs.length; i++) {
    const csv = csvs[i];
    if (typeof csv !== "string") {
      throw new UsageError(`Trend input #${i + 1} must be a CSV string.`);
    }

    const rows = parseRuns(csv, "reviewed");
    const campaignId = extractSingleCampaignId(rows, i);

    if (seenCampaignIds.has(campaignId)) {
      throw new UsageError(
        `Duplicate campaign_id "${campaignId}" across trend inputs; each round must have a unique campaign_id.`
      );
    }
    seenCampaignIds.add(campaignId);

    const rowsByModel = new Map<string, RunRow[]>();
    for (const row of rows) {
      const platform = cell(row, "platform");
      const model = cell(row, "model");
      const modelKey = JSON.stringify([platform, model]);

      if (!allModels.has(modelKey)) {
        allModels.set(modelKey, { platform, model });
      }

      const bucket = rowsByModel.get(modelKey);
      if (bucket) {
        bucket.push(row);
      } else {
        rowsByModel.set(modelKey, [row]);
      }
    }

    rounds.push({ csv, campaignId, rowsByModel });
  }

  const overall: TrendPoint[] = [];
  for (let i = 0; i < rounds.length; i++) {
    const round = rounds[i];
    if (!round) {
      continue;
    }

    if (i === 0) {
      const report = measureRuns(round.csv);
      overall.push({
        campaignId: round.campaignId,
        summary: report.current,
        comparable: null,
        deltaPp: null,
        warnings: [...report.warnings],
      });
      continue;
    }

    const prevRound = rounds[i - 1];
    if (!prevRound) {
      continue;
    }

    const report = measureRuns(round.csv, prevRound.csv);
    overall.push({
      campaignId: round.campaignId,
      summary: report.current,
      comparable: report.comparable,
      deltaPp: report.deltaPp,
      warnings: [...report.warnings],
    });
  }

  const orderedModels = Array.from(allModels.entries()).sort((a, b) =>
    compareModelIdentity(a[1], b[1])
  );

  const models: TrendReport["models"] = [];
  for (const [modelKey, identity] of orderedModels) {
    const points: TrendPoint[] = [];
    let prevModelCsv: string | null = null;

    for (let i = 0; i < rounds.length; i++) {
      const round = rounds[i];
      if (!round) {
        continue;
      }

      const currRows = round.rowsByModel.get(modelKey);
      if (!currRows || currRows.length === 0) {
        // Do not bridge comparisons across missing rounds, resetting the previous round snapshot and logging a warning instead.
        prevModelCsv = null;
        points.push({
          campaignId: round.campaignId,
          summary: null,
          comparable: null,
          deltaPp: null,
          warnings: [
            `No runs for platform "${identity.platform}", model "${identity.model}" in round "${round.campaignId}"; summary and delta are omitted.`,
          ],
        });
        continue;
      }

      const currModelCsv = serializeRuns(currRows);

      if (i === 0) {
        const report = measureRuns(currModelCsv);
        points.push({
          campaignId: round.campaignId,
          summary: report.current,
          comparable: null,
          deltaPp: null,
          warnings: [...report.warnings],
        });
        prevModelCsv = currModelCsv;
        continue;
      }

      if (prevModelCsv === null) {
        const prevRound = rounds[i - 1];
        const prevCampaign = prevRound ? prevRound.campaignId : "previous";
        const report = measureRuns(currModelCsv);
        points.push({
          campaignId: round.campaignId,
          summary: report.current,
          comparable: null,
          deltaPp: null,
          warnings: [
            ...report.warnings,
            `No runs for platform "${identity.platform}", model "${identity.model}" in previous adjacent round "${prevCampaign}"; adjacent comparison and delta are omitted.`,
          ],
        });
        prevModelCsv = currModelCsv;
        continue;
      }

      const report = measureRuns(currModelCsv, prevModelCsv);
      points.push({
        campaignId: round.campaignId,
        summary: report.current,
        comparable: report.comparable,
        deltaPp: report.deltaPp,
        warnings: [...report.warnings],
      });
      prevModelCsv = currModelCsv;
    }

    models.push({
      platform: identity.platform,
      model: identity.model,
      points,
    });
  }

  return {
    schemaVersion: TREND_SCHEMA_VERSION,
    overall,
    models,
  };
}
