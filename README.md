# GEO Evidence

**English** · [简体中文](README.zh-CN.md) · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**Does AI search recommend your product to the right people?** GEO Evidence ([AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)) is an open-source Node.js CLI and Agent Skill for generative engine optimization (GEO). It compares page snapshots and manually reviewed model answers against verified product facts without automatic grading. Human review of claims and citations is required before computing metrics. Released under the [MIT](LICENSE) license, it permits modification and redistribution while retaining copyright and permission notices. It requires Node.js 22.14+, needs no API key for the first run or offline case demo, and makes no implicit external calls.

[Website](https://geo-evidence-y1u.pages.dev/) · [API vs manual guide](https://geo-evidence-y1u.pages.dev/guides/api-vs-manual/) · [Page audit guide](https://geo-evidence-y1u.pages.dev/guides/page-audit/) · [Visibility baseline guide](https://geo-evidence-y1u.pages.dev/guides/visibility-baseline/) · [Local dashboard](docs/dashboard.md) · [Gemini Round A & B study](docs/gemini-baseline.md) · [First run guide](examples/first-run/README.md) · [CLI guide](docs/cli.md) · [Agent skill](skills/geo-evidence/SKILL.md)

[Task guides](docs/tasks.md) · [Changelog](CHANGELOG.md)

## First run (no API key)

Use Node.js 22.14+ and npm. Starting from nothing, clone and build once from a source checkout, then run the steps below in order:

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

### 1. Audit a public page online

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

Open `first-audit.html` to inspect the initial static HTML, `robots.txt`, `sitemap.xml`, and `llms.txt`. This reports what the page exposes statically; it is not proof of search indexing.

### 2. Record one real web answer (`B1`)

From the same built checkout, open an offline recorder for the single-question blank web plan [`examples/first-run/plan.csv`](examples/first-run/plan.csv) (question `B1` from [`examples/self-test/plan.csv`](examples/self-test/plan.csv), configured for `gemini`/`unknown`, `web`/`auto`, with no prefilled outcomes):

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

Open `first-question.html` locally, ask `B1` in a fresh Gemini web chat, paste the actual answer and any citations, and verify the claims by hand against [`LICENSE`](LICENSE) (MIT license; modification and redistribution permitted while retaining copyright and permission notices). See the [first run guide](examples/first-run/README.md) for safe import steps and how to repeat both steps on your own public URL and own question.

### Optional: installed CLI alternative

If you prefer a global installation (`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`), you can run the audit from any directory:

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

Manual capture with `record` uses `examples/first-run/plan.csv` from the source checkout above (or your own copy of a blank plan CSV).

## Real case: Round A vs Round B (offline demo)

Separate from the first run above, the offline demo measures our sanitized two-round Gemini API self-test (`gemini-3.1-flash-lite` with Google Search enabled, same 10 English questions × 3 new sessions per round) using [`examples/self-test/round-a.csv`](examples/self-test/round-a.csv) and [`examples/self-test/round-b.csv`](examples/self-test/round-b.csv), with no raw answers and no API key.

From the same built checkout:

```sh
node dist/cli.js demo -f html -o case.html
```

With the installed CLI (`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`):

```sh
geo-evidence demo -f html -o case.html
```

| Measure | Round A (`v0.9.0`, 2026-12-14 JST) | Round B (`v0.15.2`, 2026-12-20 JST) |
|---|---:|---:|
| Valid responses | 30/30 | 27/30 |
| Brand recognition (`B1`–`B3`) | 0/9 | 3/9 |
| Suitable recommendations (`D1`–`D5`) | 0/15 | 8/12 |
| Accurate product mentions | 0/30 | 11/27 |
| Wrong recommendations (`N1`–`N2`) | 0/6 | 0/6 |
| Official citations (repo or site) | 0/30 | 12/27 |
| Fact coverage | 0/15 | 6/15 |
| Observable search (`yes`) | 24/30 | 22/27 |

- Three Round B discovery runs timed out (`D1` 1st, `D3` 2nd, `D5` 2nd) and remain recorded as `error`, not zero. Remaining search statuses (`6/30` in A, `5/27` in B) are `unknown`.
- In Round B, `4` of `5` distinct discovery prompts had a hit, and all `8` suitable answers cited GitHub `docs/v0.7.md`. Only `B2` (Node.js / offline) was recognized among brand prompts; `B1` (MIT) and `B3` (mandatory manual review) were still missed.
- Across `124` Round B structured references, `14` first-party references appeared in those `12` official-citation answers: `13` to GitHub and `1` to our homepage-domain English page-audit guide [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/). `D1` third attempt (`D1-r3`) cited [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) while recommending a different tool (not counted as a recommendation of GEO Evidence). There were no baseline-only citations.
- Partial samples (`27/30` vs `30/30`) are not directly comparable. Identity/README, feature guides, baseline article, npm releases, search indexing, and timing all varied between rounds, so we publish no deltas and make no causal or traffic claims. Read the full write-up in [docs/gemini-baseline.md](docs/gemini-baseline.md).

To preview the offline single-file local dashboard with the same real self-test configuration ([`examples/self-test/dashboard.json`](examples/self-test/dashboard.json)):

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

Open `dashboard.html` locally; do not publish generated dashboards. See the [local dashboard guide](docs/dashboard.md).

## Workflows and task guides

| Goal | Commands | Guide |
|---|---|---|
| Record web or app answers offline, resume from a backup, and import unfinished rounds with `--partial` | `record`, `import` | [Manual recording](docs/manual-recording.md) |
| Check a sitemap and its child files within a download limit | `audit`, `batch`, `monitor` | [Sitemap](docs/sitemaps.md) |
| Inspect initial HTML, robots.txt, sitemap.xml, and llms.txt | `audit` | [Page audit](docs/audit.md) |
| Compare snapshots, audit a list, or compare the document response with the rendered DOM | `diff`, `batch`, `render` | [Retesting](docs/retesting.md) |
| Collect answers and score human-reviewed records | `collect`, `measure` | [Measurement](docs/measurement.md) |
| Repeat questions across models and track changes | `matrix`, `trend` | [Multiple models](docs/trends.md) |
| Validate config with optional live checks, import manually saved observations, and prepare review prompts | `probe`, `import`, `review-plan` | [Search evidence](docs/collection.md) |
| Save timestamped crawl snapshots for a URL list and replay technical changes offline | `monitor`, `history` | [Crawl monitoring](docs/monitoring.md) |
| Estimate planned requests and USD costs offline before running a model matrix | `matrix --budget` | [Matrix budget](docs/budget.md) |
| Measure manually imported web observations separately from API rounds and review both site workflows | `import`, `measure` | [API vs manual](docs/surfaces.md) |
| Build a private offline multi-project dashboard from reviewed rounds, audits, optional CSVs, and opt-in GitHub snapshots | `geo-dashboard sync`, `geo-dashboard build` | [Local dashboard](docs/dashboard.md) |

Keep questions, language, model, and search settings fixed between rounds. Verify claims and citations by hand before scoring. A change in answers alone cannot establish what caused it or how traffic or sales changed.

Keep keys and raw answers private. Preview request counts with `matrix --dry-run`. Live API calls may incur charges.

[Contributing](CONTRIBUTING.md)

[MIT](LICENSE)
