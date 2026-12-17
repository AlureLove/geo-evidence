# Technical Crawl Monitoring and Offline History

[简体中文](zh-CN/monitoring.md)

Site deploys, template updates, and CDN rules can silently block crawlers, drop canonical tags, remove structured data, or break `robots.txt`, `sitemap.xml`, and `llms.txt`. A single `batch` run captures one point in time, while `monitor` and `history` keep an append-only local timeline of raw crawl snapshots so you can catch technical regressions between consecutive checks without calling any AI model.

## Build, capture, and replay

From the repository root with Node.js 22.14 or later and npm, build the TypeScript ESM CLI first. No extra packages are required. The public example list [examples/monitor/urls.txt](../examples/monitor/urls.txt) holds the five public GEO Evidence pages (`/`, `/zh-cn/`, `/zh-tw/`, `/ja/`, and `/ko/`). Copy it into a private directory and replace the URLs with pages you are authorized to inspect before monitoring your own site.

```sh
npm ci
npm run build
mkdir -p reports private/monitor-history

# Capture a first baseline snapshot
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2

# Capture a second snapshot later or after a site update
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2 --fail-on-regression

# Replay saved snapshots completely offline with no writes
node dist/cli.js history private/monitor-history
```

Each `monitor` invocation runs once through `auditBatch`, makes zero model calls, and writes one new timestamped, exclusive JSON snapshot into `<dir>/runs/`. Every snapshot stores the raw `BatchReport`, including failed fetches, and prior runs are always preserved. `history` reads `<dir>/runs/` offline without making network requests or writing files by default. When the package is installed globally, invoke `geo-evidence` in place of `node dist/cli.js`.

## Export JSON and HTML reports

Both commands print plain text to stdout by default. Neither command writes an HTML file automatically unless you pass `-f html` and `-o <path>` explicitly.

```sh
node dist/cli.js history private/monitor-history -f json -o reports/monitor-latest.json
node dist/cli.js history private/monitor-history -f html -o reports/monitor-latest.html
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2 -f html -o reports/monitor-latest.html
```

Reusing an explicit `-o` path to refresh the latest report is allowed. The CLI never overwrites the input URL list or any saved snapshot inside `<dir>/runs/`. JSON output uses `schemaVersion` `"0.8.0"` and lists `rounds` sorted by `capturedAt`. Each page entry records `url`, `finalUrl`, `counts`, `error`, `comparable`, `warnings`, `regressed`, and `improved`, where the last two arrays list exact check IDs.

## Optional local cron schedule

Scheduled runs are strictly opt-in. Installing or running GEO Evidence never installs a cron entry, background daemon, or system scheduler automatically. To schedule checks yourself, run `monitor` once per cron invocation using an absolute `node` binary path, an absolute working directory, and explicit local file paths. Replace every placeholder path below before enabling it.

```cron
# Example daily run at 0900 local time with explicit placeholder paths
0 9 * * * cd /absolute/path/to/geo-evidence && /absolute/path/to/node /absolute/path/to/geo-evidence/dist/cli.js monitor /absolute/path/to/private/urls.txt --history /absolute/path/to/private/monitor-history --concurrency 2 --fail-on-regression -f html -o /absolute/path/to/private/monitor-latest.html
```

Keep `--concurrency` within `1` to `8` (default `3`), and monitor only sites you own or have permission to check.

## Comparison rules and conditions

- **Adjacent runs only.** Pages are matched across consecutive rounds by normalized input URL and compared strictly through `diffReports`. The first captured point for a URL establishes the baseline (`comparable` is `null`).
- **No bridging across gaps.** No direction is inferred across gaps or fetch errors, and the CLI never skips over a missing round, fetch error, or incomparable run to bridge back to an older snapshot. When both adjacent runs succeed, `diffReports` compares across different timestamps normally and suppresses direction with `warnings` if the normalized `finalUrl` changes, tool or schema versions differ, or `before.auditedAt` is later than `after.auditedAt`.
- **Fetch errors versus failed technical checks.** A page fetch error (timeout, network error, or invalid URL) sets `error` and leaves `counts` as `null`. A page that loaded cleanly with broken technical checks has `error` as `null` and a positive `counts.fail`. Keep these two states separate when investigating alerts.
- **Chronological order and no numerical GEO score.** History rounds are always sorted by capture time. Reports show pass, warn, fail, and info counts alongside exact check IDs rather than combining signals into a numerical GEO score.

## CLI syntax and exit codes

```sh
geo-evidence monitor <urls.txt> --history <dir> [--concurrency 1-8] [--fail-on-regression] [-f text|json|html] [-o path]
geo-evidence history <dir> [-f text|json|html] [-o path]
```

| Exit code | Meaning |
|---|---|
| `0` | `monitor` finished with no batch fetch failures, and either `--fail-on-regression` was omitted or the latest round had `0` comparable regressions. `history` exits `0` for any valid history directory, even when some recorded fetches failed or had failed technical checks. |
| `1` | `monitor` exits `1` after writing its report if any page in the batch failed to fetch, or if `--fail-on-regression` was set and the latest round had one or more comparable regressions. Also returned on history read, snapshot write, or output write failures. |
| `2` | Invalid usage, missing required arguments or `--history`, out-of-range `--concurrency` (`1` to `8`), or an unsupported `--format`. |

## Privacy and scope boundaries

Snapshots under `<dir>/runs/` contain raw `BatchReport` JSON, including audited URLs, redirect targets, crawl findings, and page excerpts. Keep private URL lists, history folders, and generated reports in local ignored paths such as `private/` or `reports/`, and review files before sharing them. By default, `monitor` requests only the listed URLs and each origin's `/robots.txt`, `/sitemap.xml`, and `/llms.txt` (HTTP redirects may also be followed), using no API keys and no model endpoints. To inspect child sitemaps on the same origin, use [`--sitemap-children`](sitemaps.md) (0 to 10, default 0). `history` makes no network requests and writes nothing unless `-o` is specified.

Technical crawl monitoring verifies what your pages expose to fetchers, matching the single-page and batch checks in [v0.3](retesting.md). It does not run browser scripts, query AI models, or show how AI assistants mention or cite your site. Keep crawl health separate from real answer evaluation. To track AI mentions, suitable recommendations, wrong recommendations, and official citations across rounds, collect and manually review answers and run `trend` as documented in [v0.5](trends.md) and [v0.6](collection.md).
