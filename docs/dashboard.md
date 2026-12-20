# Local Dashboard (`geo-dashboard`)

[Home](../README.md) · [简体中文](zh-CN/dashboard.md)

GEO Evidence v0.12.0 adds a local, single-file offline dashboard shipped as a separate package executable (`geo-dashboard`). It combines manually reviewed GEO rounds, batch page audits, editorial events, optional local analytics/activity/competitor CSVs, and opt-in GitHub repository snapshots into a self-contained HTML file (plus an optional structured JSON export).

For real case evidence, start with [`examples/self-test/dashboard.json`](../examples/self-test/dashboard.json), which pairs our sanitized Gemini Round A ([`examples/self-test/round-a.csv`](../examples/self-test/round-a.csv)) and Round B ([`examples/self-test/round-b.csv`](../examples/self-test/round-b.csv)) self-test records with no raw answers. Separate **synthetic test fixtures** under `test/fixtures/dashboard/` (fictional **Pineleaf Notes**) remain available as technical test inputs to demonstrate optional analytics, activity, competitor, and retention schemas only; they are not real case evidence.

## Privacy and safety

- **Do not publish the generated HTML or JSON.** The offline HTML embeds prompt text, editorial event titles/details, audit findings, and aggregate metrics for **every project** configured in your JSON file. Keep generated dashboards and source data in private local folders (such as `reports/` or `private/`).
- **No telemetry and no default tracking.** The dashboard runs completely offline with inline CSS and JavaScript, zero external font/script requests, and no default analytics or tracking code.
- **Strict whitelist output.** Raw round CSV rows, `answer_evidence_path` file paths, raw citation URLs and query strings, and `activeId` pseudonyms from `activity.csv` are never embedded in the HTML or `--json` output.

## Package, runtime, and build requirements

- **Runtime:** Node.js `22.14+` using native ESM `.mjs` modules under `dashboard/`.
- **Executable:** Shipped as a separate package bin `"geo-dashboard": "dashboard/cli.mjs"`. The existing `geo-evidence` CLI (`dist/cli.js`) is unchanged.
- **Dependencies:** Zero new dependencies and no frontend framework.
- **Build first:** Run `npm run build` before running `node dashboard/cli.mjs` from a source checkout so `src/` is compiled to `dist/` (`dashboard/evidence.mjs` imports `measureRuns` from `dist/measure.js`).

## Quick start (offline)

From the repository root with Node.js 22.14+ and npm, install dependencies and build `dist/` once (`npm ci` normally fetches packages from the npm registry; everything after `npm ci` runs offline with no API key or network access):

```sh
npm ci
npm run build
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

Open `dashboard.html` in a local browser. The real self-test configuration ([`examples/self-test/dashboard.json`](../examples/self-test/dashboard.json)) bundles our sanitized Round A (`2026-12-14`, [`examples/self-test/round-a.csv`](../examples/self-test/round-a.csv)) and Round B (`2026-12-20`, [`examples/self-test/round-b.csv`](../examples/self-test/round-b.csv)) review labels with no raw answers.

To localize the generated HTML, preselect a default period window, or also write the structured whitelist JSON:

```sh
mkdir -p reports
node dashboard/cli.mjs build \
  --config examples/self-test/dashboard.json \
  --out reports/dashboard.html \
  --lang en \
  --as-of 2026-12-20 \
  --period 7 \
  --json reports/dashboard.json
```

Supported `--lang` values: `en` (default), `zh-CN`, `zh-TW`, `ja`, `ko`. Supported `--period` values: `7` (default), `28`, `30`.

### Synthetic test fixture for optional CSVs (`test/fixtures/dashboard/project.json`)

To exercise optional analytics, pseudonymized activity, retention, and competitor CSVs offline using a **synthetic test fixture** (fictional Pineleaf Notes — test input only, not real case evidence):

```sh
mkdir -p reports
node dashboard/cli.mjs build --config test/fixtures/dashboard/project.json --out reports/fixture-dashboard.html --as-of 2026-11-14
```

This synthetic fixture ([`test/fixtures/dashboard/project.json`](../test/fixtures/dashboard/project.json)) bundles:

- Two synthetic reviewed fixtures: [test/fixtures/field-notes/before.csv](../test/fixtures/field-notes/before.csv) (`2026-11-01`, `Round A`) and [test/fixtures/field-notes/after.csv](../test/fixtures/field-notes/after.csv) (`2026-11-08`, `Round B`).
- 14 days (`2026-11-01` through `2026-11-14`) of fictional daily [analytics.csv](../test/fixtures/dashboard/analytics.csv) and pseudonymized [activity.csv](../test/fixtures/dashboard/activity.csv) demonstrating complete 7-day vs prior 7-day comparisons, repeat visits (where WAU is lower than the sum of daily active counts), and one observed zero day (`2026-11-03`).
- Two fictional editorial events and illustrative competitor labels in [competitors.csv](../test/fixtures/dashboard/competitors.csv).

## Sync, build, and print

### 1. Optional GitHub sync (`sync`)

`geo-dashboard sync` is the **only** network operation in `geo-dashboard`. It is explicitly opt-in and never runs during `build`.

```sh
geo-dashboard sync --repo owner/repo --dir private/github/my-project
# Or from a source checkout:
node dashboard/cli.mjs sync --repo owner/repo --dir private/github/my-project
```

- Uses your locally installed and authenticated GitHub CLI (`gh`) account.
- Reading GitHub Traffic endpoints (views, clones, referrers, and popular paths) requires **push access** to `owner/repo` on the logged-in `gh` account.
- Saves dated local JSON snapshots inside `--dir`. Running `sync` again on the same UTC date replaces that day's snapshot cleanly.
- Because GitHub retains Traffic API data for only 14 days, periodic local snapshots preserve longer daily history and enable net snapshot-boundary deltas for stars, forks, and release downloads.

### 2. Offline dashboard build (`build`)

```sh
geo-dashboard build --config FILE --out FILE.html [--lang en|zh-CN|zh-TW|ja|ko] [--as-of YYYY-MM-DD] [--period 7|28|30] [--json FILE.json]
```

- Runs completely offline.
- `--as-of YYYY-MM-DD` sets the inclusive UTC end date for rolling traffic, analytics, activity, and snapshot-delta period windows (`7`, `28`, `30`). When omitted, it defaults to **yesterday (UTC)** so the latest day is a completed UTC day. `--as-of` does **not** truncate `rounds`, `audits`, `events` (timeline), or latest GitHub snapshot totals (`stars`, `forks`, `issues`, `downloads`, `referrers`, `paths`).
- `--period 7|28|30` preselects the initial rolling period window when opening the HTML (default `7`), which is useful for weekly (`--period 7`) or monthly (`--period 28` / `--period 30`) scheduled local copies. All three periods (`7`, `28`, `30`) remain computed and available to switch between in the dashboard.
- Invalid or unknown flags, malformed dates, unsupported languages, and invalid `--period` values are rejected with a non-zero exit code.

### 3. Print or save as PDF

Open the generated single-file `.html` directly in your browser (local `file://` URL), switch to the desired project and period window, and use the browser's Print dialog (`Cmd+P` on macOS, `Ctrl+P` on Windows/Linux) to print or save a local PDF copy. Keep exported PDFs private alongside the HTML report.

## Config JSON and path rules

```json
{
  "title": "My Private GEO Dashboard",
  "projects": [
    {
      "id": "pineleaf-notes",
      "name": "Pineleaf Notes (Fictional)",
      "repo": "owner/repo",
      "site": "https://pineleaf.example",
      "githubDir": "github/pineleaf-notes",
      "rounds": [
        {
          "csv": "../field-notes/before.csv",
          "sources": "sources/round-a-sources.csv",
          "label": "Round A",
          "date": "2026-11-01"
        },
        {
          "csv": "../field-notes/after.csv",
          "label": "Round B",
          "date": "2026-11-08"
        }
      ],
      "audits": [
        {
          "file": "audits/2026-11-01-batch.json",
          "label": "Before edit",
          "date": "2026-11-01"
        }
      ],
      "events": [
        {
          "date": "2026-11-04",
          "title": "Published product facts as visible HTML text",
          "detail": "Optional context describing what changed."
        }
      ],
      "analytics": "analytics.csv",
      "activity": "activity.csv",
      "competitors": "competitors.csv"
    }
  ]
}
```

### Path and structure rules

- **Relative paths:** Every file and directory path (`githubDir`, `rounds[].csv`, `rounds[].sources`, `audits[].file`, `analytics`, `activity`, `competitors`) is resolved **relative to the config file's directory**, not the current working directory.
- **Omit optional fields:** Leave unused optional fields out of the JSON object instead of setting them to `null`.
- **Project isolation:** Each entry in `projects` is loaded and computed independently. Rounds, audits, analytics, activity, competitors, and GitHub snapshots are never pooled across projects.
- **Editorial dates vs rolling windows:** Dates on `rounds`, `audits`, and `events` are editorial `YYYY-MM-DD` strings and are kept separate from the UTC rolling windows (`7`, `28`, `30`) and GitHub snapshot window.

## Input files and optional CSV headers

| Config field | Typical filename | Format / required headers | Notes |
|---|---|---|---|
| `rounds[].csv` | `before.csv`, `after.csv`, `runs.csv` | Existing reviewed CSV accepted by `dist/measure.js` (`measureRuns`) | Ordered oldest first in output. Raw CSV rows and `answer_evidence_path` are never embedded. |
| `rounds[].sources` | `sources.csv` | UTF-8 CSV: `run_id,prompt_id,destination,domain,cited` | Optional. `cited` uses `True`/`False` (only `True` rows are counted). Replaces raw `citation_urls` for resolved URLs; raw URLs and query strings are not embedded. |
| `audits[].file` | `batch.json` | Existing `geo-evidence batch ... -f json` output | Optional. Ordered oldest first in output. Top-level `warn` and `fail` are check counts. |
| `analytics` | `analytics.csv` | UTF-8 CSV: `date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid` | Optional daily aggregates. Values must be nonnegative integers; leave cells blank for unknown (`null`). |
| `activity` | `activity.csv` | UTF-8 CSV: `date,activeId` | Optional daily activity. One eligible successful core usage per pseudonym per UTC day. An empty `activeId` (`YYYY-MM-DD,`) marks an observed zero day. Identifiers are never emitted in output. |
| `competitors` | `competitors.csv` | UTF-8 CSV: `round,promptId,competitor,recommended` | Optional competitor recommendations. `recommended` is `yes` or `no` (one row per assessed answer/name); `round` must match `rounds[].label`. |
| `githubDir` | `github/<project>/` | Directory of daily JSON snapshots from `geo-dashboard sync` | Optional. Omitting `repo`/`githubDir` sets `github: null` in output. |

### Minimal CSV examples

`analytics.csv`:
```csv
date,pageviews,sessions,aiReferrals,impressions,clicks,signups,paid
2026-11-01,118,84,3,410,22,4,0
2026-11-02,124,89,4,435,24,5,
```
(Notice `paid` is left blank on `2026-11-02`, marking it unknown rather than zero.)

`activity.csv`:
```csv
date,activeId
2026-11-01,demo-u01
2026-11-01,demo-u02
2026-11-03,
```
(The row `2026-11-03,` records an observed zero-activity day rather than missing data.)

`competitors.csv`:
```csv
round,promptId,competitor,recommended
Round A,Q2,CedarPad (Illustrative),yes
Round A,Q2,BirchNote (Illustrative),no
```

`sources.csv` (optional per round):
```csv
run_id,prompt_id,destination,domain,cited
B1,Q1,https://pineleaf.example/product,pineleaf.example,True
B1,Q1,https://pineleaf.example/help/export,pineleaf.example,True
B2,Q2,https://pineleaf.example/product,pineleaf.example,False
```

## Period math and data availability

Every project computes three rolling UTC periods keyed `"7"`, `"28"`, and `"30"`, ending on `--as-of` (UTC, inclusive; default yesterday UTC):

- **Rolling 7 days (`"7"`):** Current window is the 7 completed UTC days `[asOf - 6, asOf]`; previous window is the prior 7 completed UTC days `[asOf - 13, asOf - 7]`. For `--as-of 2026-11-14`, current is `2026-11-08`..`2026-11-14` and previous is `2026-11-01`..`2026-11-07`.
- **Rolling 28 days (`"28"`):** `[asOf - 27, asOf]` vs `[asOf - 55, asOf - 28]`.
- **Rolling 30 days (`"30"`):** `[asOf - 29, asOf]` vs `[asOf - 59, asOf - 30]`.

### Completeness and `null` rules

- **`null` means unknown; never zero-fill missing days.** Missing dates in CSVs or GitHub snapshots remain `null`.
- **Complete coverage required for period totals:** For each metric in `periods[N].metrics`, `value` is populated only when all `N` days in the current window are observed; otherwise `value` is `null`. The same rule applies to `previous` across all `N` days of the previous window.
- **Observed day counts and partial series:** `days` and `previousDays` always report how many days were observed in each window, and partial observations still appear in the chronological daily `series`. In the 14-day Pineleaf Notes sample (`--as-of 2026-11-14`), `"7"` has complete 7/7 vs 7/7 coverage, while `"28"` and `"30"` report `days: 14`, `value: null`, `previous: null`, and plot the 14 available daily points.
- **Distinct active users (`active`):** Daily `series[].active` counts distinct pseudonyms for that UTC day. Period `metrics.active.value` / `previous` counts distinct pseudonyms across the entire period (e.g., WAU for 7 days). Daily active counts are **never** summed to calculate WAU, 28-day active, or 30-day active.
- **Activity retention (adjacent complete windows):**
  - Defined as the **intersection of two complete adjacent windows divided by the previous window's distinct active persons**: `|current ∩ previous| / |previous|`, computed from deduplicated `activeId` pseudonyms at build time without emitting identifiers.
  - **Completeness and zero-denominator rules:** Both the current and previous adjacent windows must have complete daily coverage (`N/N` observed UTC days, marking observed zero days with `YYYY-MM-DD,`). If either window has missing days, `period.retention` is `null` (not an object). If both windows are complete and the previous window has `0` distinct active persons (`previousActive: 0`), `period.retention` is still returned as an object (`{ retained: 0, previousActive: 0, currentActive, rate: null }`) with `rate: null`.
  - **Current-only persons are not new customers:** Persons active in the current window but not in the immediately preceding window (`current` minus retained) may include returning or reactivated users who were inactive during the prior window, so do not equate current-only counts with new customer acquisition.
- **GitHub traffic and snapshots:**
  - `github.days` excludes dates before `createdAt`, omits unknown days, and replaces existing figures on same-date refreshes. Missing GitHub daily rows (such as days omitted by GitHub's Traffic API or outside local snapshot history) remain **unknown (`null`)** and are never zero-filled, so unobserved days stay `null` in `series` and keep the corresponding period `views`/`clones` total `null`.
  - Period metrics `stars`, `forks`, and `downloads` measure **net changes across snapshot boundaries** (requiring boundary snapshots on `start - 1` and `end`, else `null`). Because each daily snapshot records repository totals at the time `geo-dashboard sync` ran (`capturedAt`), these net changes reflect capture time rather than necessarily UTC end of day.
  - Top-level `github.stars`, `github.forks`, `github.issues`, and `github.downloads` are cumulative **lifetime totals**, not weekly figures.
  - `github.referrers` and `github.paths` reflect the latest GitHub 14-day traffic totals.

## Embedded and `--json` output schema

The standalone HTML embeds the same multi-project safe whitelist payload written by `--json` (including top-level `initialPeriod`, which defaults to `7` unless `--period` is specified):

```json
{
  "schemaVersion": "0.12.0",
  "title": "GEO Evidence Sample Dashboard (Fictional)",
  "generatedAt": "2026-11-15T00:00:00.000Z",
  "asOf": "2026-11-14",
  "lang": "en",
  "initialPeriod": 7,
  "projects": [
    {
      "id": "pineleaf-notes",
      "name": "Pineleaf Notes (Fictional)",
      "site": "https://pineleaf.example",
      "github": null,
      "periods": {
        "7": {
          "start": "2026-11-08",
          "end": "2026-11-14",
          "previousStart": "2026-11-01",
          "previousEnd": "2026-11-07",
          "series": [
            {
              "date": "2026-11-08",
              "views": null,
              "clones": null,
              "pageviews": 148,
              "sessions": 106,
              "aiReferrals": 8,
              "impressions": 530,
              "clicks": 34,
              "signups": 7,
              "paid": 1,
              "active": 3
            }
          ],
          "metrics": {
            "views": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "clones": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "pageviews": { "value": 1132, "previous": 867, "days": 7, "previousDays": 7 },
            "sessions": { "value": 813, "previous": 621, "days": 7, "previousDays": 7 },
            "aiReferrals": { "value": 71, "previous": 29, "days": 7, "previousDays": 7 },
            "impressions": { "value": 4065, "previous": 3060, "days": 7, "previousDays": 7 },
            "clicks": { "value": 275, "previous": 172, "days": 7, "previousDays": 7 },
            "signups": { "value": 52, "previous": 31, "days": 7, "previousDays": 7 },
            "paid": { "value": 6, "previous": 3, "days": 7, "previousDays": 7 },
            "active": { "value": 11, "previous": 6, "days": 7, "previousDays": 7 },
            "stars": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "forks": { "value": null, "previous": null, "days": 0, "previousDays": 0 },
            "downloads": { "value": null, "previous": null, "days": 0, "previousDays": 0 }
          },
          "retention": {
            "retained": 5,
            "previousActive": 6,
            "currentActive": 11,
            "rate": 0.8333333333333334
          }
        },
        "28": { "...": "same Period shape" },
        "30": { "...": "same Period shape" }
      },
      "rounds": ["..."],
      "audits": ["..."],
      "events": [
        { "date": "2026-11-04", "title": "...", "detail": "..." }
      ],
      "competitors": [
        { "round": "Round A", "promptId": "Q2", "competitor": "CedarPad (Illustrative)", "recommended": true }
      ]
    }
  ]
}
```

### CLI `--json` vs in-browser Export JSON

- **CLI `--json` / embedded HTML payload (multi-project):** `{ schemaVersion, title, generatedAt, asOf, lang, initialPeriod, projects: [...] }` — includes every configured project in `projects[]` and the initial period window (`initialPeriod`).
- **In-browser "Export JSON" button (selected project only):** `{ schemaVersion, title, generatedAt, asOf, lang, selection: { windowDays, roundIndex }, project: { ... } }` — exports only the currently selected project under `project` (not `projects[]`), along with the active UI `lang` and `selection` (`windowDays` and `roundIndex`).

### Nested object shapes

- **`Github` (or `null`):**
  - `{ repo, capturedAt, createdAt, stars, forks, issues, downloads, releases: [{ tag, downloads }], referrers: [{ name, count, uniques }], paths: [{ name, count, uniques }], days: [{ date, views, viewUniques, clones, cloneUniques }], snapshots: [{ date, stars, forks, downloads }] }`
  - In `days[]`, `views`, `viewUniques`, `clones`, and `cloneUniques` are `number | null`.
- **`Period` (keyed `"7"`, `"28"`, `"30"`):**
  - `{ start, end, previousStart, previousEnd, series: [{ date, views, clones, pageviews, sessions, aiReferrals, impressions, clicks, signups, paid, active }], metrics: { [key]: { value, previous, days, previousDays } }, retention }`
  - `retention` is `{ retained, previousActive, currentActive, rate }` or `null`: incomplete daily coverage in either the current or previous window produces `null` (null object); complete coverage in both windows with `previousActive: 0` produces `{ retained: 0, previousActive: 0, currentActive, rate: null }`; complete coverage with `previousActive > 0` sets `rate` to `retained / previousActive` (`0..1`).
- **`Round` (ordered oldest first):**
  - `{ date, label, campaign, version, models, surface, total, valid, comparable, deltaPp, warnings, metrics, prompts, domains, citations, distinctUrls, breakdown }`
  - `models[]` and `breakdown[].model` use `platform/model` naming (combining the CSV `platform` and `model` columns).
  - `comparable` is `boolean | null`; `deltaPp` is `object | null` (compared against the previous round when available).
  - `metrics[key]` is `{ numerator, denominator, rate }` where `rate` is a fraction in `0..1` (or `null`). Includes existing `measure` metrics (`mention`, `recommendation`, `wrongRecommendation`, `officialCitation`, `accuracy`, `coverage`) plus `recognition` (brand-only correct project mention) and `search` (valid answers with search/AI explicitly triggered divided by valid answers).
  - `prompts[]`: `{ id, text, type, valid, mentioned, recommended, cited }` (`cited` counts answers with an official citation).
  - `domains[]`: `{ domain, count }` (aggregated domains only; full URLs and query strings are never embedded).
  - `breakdown[]`: `{ model, valid, metrics }`.
- **`Audit` (ordered oldest first):**
  - `{ date, label, total, succeeded, failed, warn, fail, pages: [{ url, status, pass, warn, fail, info, findings: [{ id, status, title, suggestion }] }] }`
  - `pages[].status` is `"ok"` or `"error"`. Top-level `warn` and `fail` are check counts summed across pages.
