import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loadMetrics } from "../dashboard/metrics.mjs";

const AS_OF = "2026-11-14";
const MS_PER_DAY = 86_400_000;

function enumerateDates(startIso, count) {
  const [year, month, day] = startIso.split("-").map(Number);
  const startMs = Date.UTC(year, month - 1, day);
  const dates = [];
  for (let i = 0; i < count; i += 1) {
    const dt = new Date(startMs + i * MS_PER_DAY);
    const y = String(dt.getUTCFullYear()).padStart(4, "0");
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
  }
  return dates;
}

function buildActivityCsv(dates, idsByDate = {}) {
  const lines = ["date,activeId"];
  for (const date of dates) {
    const ids = idsByDate[date];
    if (!ids || ids.length === 0) {
      lines.push(`${date},`);
    } else {
      for (const id of ids) {
        lines.push(`${date},${id}`);
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

async function withOfflineActivityFile(csvContent, fn) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = () => {
    throw new Error("Network access is forbidden during offline retention tests");
  };
  let dir = null;
  try {
    dir = await mkdtemp(join(tmpdir(), "geo-dashboard-retention-"));
    const filePath = join(dir, "activity.csv");
    await writeFile(filePath, csvContent, "utf8");
    return await fn(filePath);
  } finally {
    globalThis.fetch = originalFetch;
    if (dir !== null) {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

function assertNoIdentifiersInOutput(result, ids) {
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes("activeId"), false);
  for (const id of ids) {
    assert.equal(
      serialized.includes(id),
      false,
      `Expected output not to contain pseudonym "${id}"`
    );
  }
}

describe("dashboard retention metrics", () => {
  it("computes 7-day retention from 14 complete days with blank days and duplicate IDs, leaving incomplete periods null", async () => {
    const dates = enumerateDates("2026-11-01", 14);
    const allIds = [
      "anon-alpha-01",
      "anon-beta-02",
      "anon-gamma-03",
      "anon-delta-04",
      "anon-epsilon-05",
    ];
    const csv = buildActivityCsv(dates, {
      "2026-11-01": ["anon-alpha-01", "anon-alpha-01", "anon-beta-02"],
      "2026-11-03": ["anon-beta-02", "anon-gamma-03"],
      "2026-11-05": ["anon-delta-04"],
      "2026-11-06": ["anon-alpha-01"],
      "2026-11-08": ["anon-alpha-01", "anon-alpha-01"],
      "2026-11-10": ["anon-epsilon-05", "anon-alpha-01"],
      "2026-11-12": ["anon-gamma-03", "anon-epsilon-05"],
      "2026-11-13": ["anon-gamma-03"],
    });

    await withOfflineActivityFile(csv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);

      assert.deepEqual(result.competitors, []);
      assert.deepEqual(Object.keys(result.periods).sort(), ["28", "30", "7"]);

      const p7 = result.periods["7"];
      assert.equal(p7.start, "2026-11-08");
      assert.equal(p7.end, "2026-11-14");
      assert.equal(p7.previousStart, "2026-11-01");
      assert.equal(p7.previousEnd, "2026-11-07");
      assert.deepEqual(
        p7.series.map((entry) => [entry.date, entry.active]),
        [
          ["2026-11-08", 1],
          ["2026-11-09", 0],
          ["2026-11-10", 2],
          ["2026-11-11", 0],
          ["2026-11-12", 2],
          ["2026-11-13", 1],
          ["2026-11-14", 0],
        ]
      );
      assert.deepEqual(p7.metrics.active, {
        value: 3,
        previous: 4,
        days: 7,
        previousDays: 7,
      });
      assert.deepEqual(p7.retention, {
        retained: 2,
        previousActive: 4,
        currentActive: 3,
        rate: 0.5,
      });

      const p28 = result.periods["28"];
      assert.equal(p28.start, "2026-10-18");
      assert.equal(p28.end, "2026-11-14");
      assert.equal(p28.previousStart, "2026-09-20");
      assert.equal(p28.previousEnd, "2026-10-17");
      assert.equal(p28.series.length, 28);
      assert.deepEqual(p28.metrics.active, {
        value: null,
        previous: null,
        days: 14,
        previousDays: 0,
      });
      assert.equal(p28.retention, null);

      const p30 = result.periods["30"];
      assert.equal(p30.start, "2026-10-16");
      assert.equal(p30.end, "2026-11-14");
      assert.equal(p30.previousStart, "2026-09-16");
      assert.equal(p30.previousEnd, "2026-10-15");
      assert.equal(p30.series.length, 30);
      assert.deepEqual(p30.metrics.active, {
        value: null,
        previous: null,
        days: 14,
        previousDays: 0,
      });
      assert.equal(p30.retention, null);

      assertNoIdentifiersInOutput(result, allIds);
    });
  });

  it("returns null retention when a day is missing from either the current or previous window", async () => {
    const ids = ["user-one", "user-two"];

    const missingCurrentCsv = buildActivityCsv(
      enumerateDates("2026-11-01", 14).filter((date) => date !== "2026-11-11"),
      {
        "2026-11-01": ["user-one", "user-two"],
        "2026-11-08": ["user-one"],
        "2026-11-10": ["user-two"],
      }
    );

    await withOfflineActivityFile(missingCurrentCsv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);
      const p7 = result.periods["7"];

      assert.deepEqual(p7.metrics.active, {
        value: null,
        previous: 2,
        days: 6,
        previousDays: 7,
      });
      assert.equal(p7.retention, null);
      assert.equal(p7.series.find((entry) => entry.date === "2026-11-11")?.active, null);
      assert.equal(p7.series.find((entry) => entry.date === "2026-11-08")?.active, 1);
      assert.equal(p7.series.find((entry) => entry.date === "2026-11-09")?.active, 0);
      assert.equal(result.periods["28"].retention, null);
      assert.equal(result.periods["30"].retention, null);
      assertNoIdentifiersInOutput(result, ids);
    });

    const missingPreviousCsv = buildActivityCsv(
      enumerateDates("2026-11-01", 14).filter((date) => date !== "2026-11-04"),
      {
        "2026-11-01": ["user-one", "user-two"],
        "2026-11-08": ["user-one"],
        "2026-11-12": ["user-two"],
      }
    );

    await withOfflineActivityFile(missingPreviousCsv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);
      const p7 = result.periods["7"];

      assert.deepEqual(p7.metrics.active, {
        value: 2,
        previous: null,
        days: 7,
        previousDays: 6,
      });
      assert.equal(p7.retention, null);
      assert.equal(result.periods["28"].retention, null);
      assert.equal(result.periods["30"].retention, null);
      assertNoIdentifiersInOutput(result, ids);
    });
  });

  it("returns rate null when previousActive is zero across completely observed windows", async () => {
    const dates = enumerateDates("2026-11-01", 14);
    const ids = ["new-user-1", "new-user-2"];

    const zeroPrevCsv = buildActivityCsv(dates, {
      "2026-11-09": ["new-user-1", "new-user-1"],
      "2026-11-13": ["new-user-2"],
    });

    await withOfflineActivityFile(zeroPrevCsv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);
      const p7 = result.periods["7"];

      assert.deepEqual(p7.metrics.active, {
        value: 2,
        previous: 0,
        days: 7,
        previousDays: 7,
      });
      assert.deepEqual(p7.retention, {
        retained: 0,
        previousActive: 0,
        currentActive: 2,
        rate: null,
      });
      assert.equal(result.periods["28"].retention, null);
      assert.equal(result.periods["30"].retention, null);
      assertNoIdentifiersInOutput(result, ids);
    });

    const allZeroCsv = buildActivityCsv(dates);

    await withOfflineActivityFile(allZeroCsv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);
      const p7 = result.periods["7"];

      assert.deepEqual(p7.metrics.active, {
        value: 0,
        previous: 0,
        days: 7,
        previousDays: 7,
      });
      assert.deepEqual(p7.retention, {
        retained: 0,
        previousActive: 0,
        currentActive: 0,
        rate: null,
      });
    });
  });

  it("returns rate 0 when previousActive is positive and no users return", async () => {
    const dates = enumerateDates("2026-11-01", 14);
    const ids = ["prev-only-1", "prev-only-2", "curr-only-1"];
    const csv = buildActivityCsv(dates, {
      "2026-11-02": ["prev-only-1"],
      "2026-11-06": ["prev-only-2"],
      "2026-11-10": ["curr-only-1", "curr-only-1"],
    });

    await withOfflineActivityFile(csv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);

      assert.deepEqual(result.periods["7"].metrics.active, {
        value: 1,
        previous: 2,
        days: 7,
        previousDays: 7,
      });
      assert.deepEqual(result.periods["7"].retention, {
        retained: 0,
        previousActive: 2,
        currentActive: 1,
        rate: 0,
      });
      assertNoIdentifiersInOutput(result, ids);
    });
  });

  it("computes 28-day retention when 56 days are observed and returns null retention without activity", async () => {
    const dates = enumerateDates("2026-09-20", 56);
    const ids = ["cohort-a", "cohort-b", "cohort-c", "cohort-d", "cohort-e", "cohort-f"];
    const csv = buildActivityCsv(dates, {
      "2026-09-20": ["cohort-a", "cohort-b"],
      "2026-10-05": ["cohort-b", "cohort-c", "cohort-d"],
      "2026-10-20": ["cohort-a"],
      "2026-11-02": ["cohort-b", "cohort-e"],
      "2026-11-10": ["cohort-b", "cohort-c", "cohort-f"],
    });

    await withOfflineActivityFile(csv, async (activityPath) => {
      const result = await loadMetrics({ activity: activityPath }, null, AS_OF);

      assert.deepEqual(result.periods["7"].retention, {
        retained: 1,
        previousActive: 2,
        currentActive: 3,
        rate: 0.5,
      });
      assert.deepEqual(result.periods["28"].retention, {
        retained: 3,
        previousActive: 4,
        currentActive: 5,
        rate: 0.75,
      });
      assert.deepEqual(result.periods["30"].metrics.active, {
        value: 5,
        previous: null,
        days: 30,
        previousDays: 26,
      });
      assert.equal(result.periods["30"].retention, null);
      assertNoIdentifiersInOutput(result, ids);
    });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("Network access is forbidden during offline retention tests");
    };
    try {
      const emptyResult = await loadMetrics({}, null, AS_OF);
      assert.equal(emptyResult.periods["7"].retention, null);
      assert.equal(emptyResult.periods["28"].retention, null);
      assert.equal(emptyResult.periods["30"].retention, null);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
