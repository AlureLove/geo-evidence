# GEO Evidence

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**Does AI search recommend your product to the right people?** GEO Evidence is an open-source command-line toolkit and agent skill for generative engine optimization (GEO). Check what a page exposes, collect answers to the same questions before and after a change, and verify each recommendation against product facts.

[Website](https://geo-evidence-y1u.pages.dev/) · [Example report](examples/field-notes/report.md) · [CLI guide](docs/cli.md) · [Agent skill](skills/geo-evidence/SKILL.md)

## Try it offline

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

## Test your own site

| Goal | Commands | Guide |
|---|---|---|
| Inspect initial HTML, robots.txt, sitemap.xml and llms.txt | `audit` | [Page audit](docs/v0.2.md) |
| Compare snapshots, audit a list or compare the document response with the rendered DOM | `diff`, `batch`, `render` | [Retesting](docs/v0.3.md) |
| Collect answers and score human-reviewed records | `collect`, `measure` | [Measurement](docs/v0.4.md) |
| Repeat questions across models and track changes | `matrix`, `trend` | [Multiple models](docs/v0.5.md) |
| Validate config with optional live checks, import manually saved observations and prepare review prompts | `probe`, `import`, `review-plan` | [Search evidence](docs/v0.6.md) |
| Save timestamped crawl snapshots for a URL list and replay technical changes offline | `monitor`, `history` | [Crawl monitoring](docs/v0.8.md) |
| Estimate planned requests and USD costs offline before running a model matrix | `matrix --budget` | [Matrix budget](docs/v0.9.md) |

Keep questions, language, model and search settings fixed between rounds. Verify claims and citations by hand before scoring. A change in answers alone cannot establish what caused it or how sales changed.

Keep keys and raw answers private. Preview request counts with `matrix --dry-run`. Live API calls may incur charges.

[Contributing](CONTRIBUTING.md)

[MIT](LICENSE)
