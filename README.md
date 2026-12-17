# GEO Evidence

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**Does AI search recommend your product to the right people?** GEO Evidence ([AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)) is an open-source Node.js CLI and Agent Skill for generative engine optimization (GEO). It compares page snapshots and manually reviewed model answers against verified product facts without automatic grading. Human review of claims and citations is required before computing metrics. Released under the [MIT](LICENSE) license, it permits modification and redistribution while retaining copyright and permission notices. It requires Node.js 22.14+ and runs its offline demo locally after setup with no API key.

[Website](https://geo-evidence-y1u.pages.dev/) · [API vs manual guide](https://geo-evidence-y1u.pages.dev/guides/api-vs-manual/) · [Page audit guide](https://geo-evidence-y1u.pages.dev/guides/page-audit/) · [Visibility baseline guide](https://geo-evidence-y1u.pages.dev/guides/visibility-baseline/) · [Local dashboard](docs/dashboard.md) · [Gemini baseline article](docs/gemini-baseline.md) · [Example report](examples/field-notes/report.md) · [CLI guide](docs/cli.md) · [Agent skill](skills/geo-evidence/SKILL.md)

[Task guides](docs/tasks.md) · [Changelog](CHANGELOG.md)

## Try it offline

After building, run `node dist/cli.js demo` for an offline comparison using fictional data. If you installed the package, use `geo-evidence demo`.

Use Node.js 22.14+ and npm. After setup, the fictional example runs locally without an API key.

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
mkdir -p reports
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o reports/comparison.html
```

Open `reports/comparison.html`. The five questions include one brand question, three situations where the app fits and one where it doesn't.

| Metric | Before | After |
|---|---:|---:|
| Product mentioned | 2/5 | 5/5 |
| Suitable recommendation | 1/3 | 2/3 |
| Incorrect recommendation | 0/1 | 1/1 |

**Look at B5.** The answer recommends a Mac-only app to a Windows user and cites the official page that lists the restriction. It counts as both an official citation and an incorrect recommendation.

To preview the offline single-file local dashboard with the same fictional Pineleaf Notes rounds plus sample analytics, pseudonymized activity, and events (no network required after setup):

```sh
mkdir -p reports
node dashboard/cli.mjs build --config examples/dashboard/project.json --out reports/dashboard.html --as-of 2026-11-14
```

Open `reports/dashboard.html` locally; do not publish generated dashboards. See the [local dashboard guide](docs/dashboard.md).

## Test your own site

| Goal | Commands | Guide |
|---|---|---|
| Record web or app answers offline, resume from a backup, and import unfinished rounds with `--partial`. | `record`, `import` | [Manual recording](docs/manual-recording.md) |
| [Check a sitemap and its child files within a download limit](docs/sitemaps.md) | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| Inspect initial HTML, robots.txt, sitemap.xml and llms.txt | `audit` | [Page audit](docs/audit.md) |
| Compare snapshots, audit a list or compare the document response with the rendered DOM | `diff`, `batch`, `render` | [Retesting](docs/retesting.md) |
| Collect answers and score human-reviewed records | `collect`, `measure` | [Measurement](docs/measurement.md) |
| Repeat questions across models and track changes | `matrix`, `trend` | [Multiple models](docs/trends.md) |
| Validate config with optional live checks, import manually saved observations and prepare review prompts | `probe`, `import`, `review-plan` | [Search evidence](docs/collection.md) |
| Save timestamped crawl snapshots for a URL list and replay technical changes offline | `monitor`, `history` | [Crawl monitoring](docs/monitoring.md) |
| Estimate planned requests and USD costs offline before running a model matrix | `matrix --budget` | [Matrix budget](docs/budget.md) |
| Measure manually imported web observations separately from API rounds and review both site workflows | `import`, `measure` | [API vs manual](docs/surfaces.md) |
| Build a private offline multi-project dashboard from reviewed rounds, audits, optional CSVs and opt-in GitHub snapshots | `geo-dashboard sync`, `geo-dashboard build` | [Local dashboard](docs/dashboard.md) |

Keep questions, language, model and search settings fixed between rounds. Verify claims and citations by hand before scoring. A change in answers alone cannot establish what caused it or how sales changed.

Keep keys and raw answers private. Preview request counts with `matrix --dry-run`. Live API calls may incur charges.

[Contributing](CONTRIBUTING.md)

[MIT](LICENSE)
