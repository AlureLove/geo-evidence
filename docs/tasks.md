# Task guides

## First run (no API key)

Use Node.js 22.14 or later. Run the installed `geo-evidence` CLI, or build from a source checkout (`npm ci` and `npm run build`, then `node dist/cli.js`).

1. Audit the public site online and inspect its static HTML, `robots.txt`, `sitemap.xml`, and `llms.txt` (static exposure is not proof of search indexing):

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

2. From a built source checkout, open an offline recorder for the single-question blank web plan [`examples/first-run/plan.csv`](../examples/first-run/plan.csv) (`B1` from [`examples/self-test/plan.csv`](../examples/self-test/plan.csv), `gemini`/`unknown`, `web`/`auto`, no prefilled outcomes):

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

Ask `B1` in a fresh Gemini web chat, paste the actual answer and citations into `first-question.html`, and verify the claims by hand against [`LICENSE`](../LICENSE) (MIT license; modification and redistribution permitted while retaining copyright and permission notices). Then repeat both steps on your own public URL and own question. See the [first run guide](../examples/first-run/README.md).

## Inspect the real case offline

Separate from the first run above, `demo` measures our sanitized Gemini API Round A (`v0.9.0`, 2026-12-14 JST, `30/30` valid) and Round B (`v0.15.2`, 2026-12-20 JST, `27/30` valid with 3 discovery timeouts retained as `error`) review labels from [`examples/self-test/round-a.csv`](../examples/self-test/round-a.csv) and [`examples/self-test/round-b.csv`](../examples/self-test/round-b.csv), with no raw answers and no API key:

```sh
geo-evidence demo
geo-evidence demo -f html -o case.html
```

From a built checkout, run `node dist/cli.js demo -f html -o case.html`. Partial samples are not directly comparable and carry no deltas or causal claims. Read the full context in the [Gemini Round A & B study](gemini-baseline.md), or build the matching offline local dashboard with `node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20`.

## Choose your next task

| I want to… | Start here | What I get |
|---|---|---|
| Complete a guided first audit and one-question capture | [First run guide](../examples/first-run/README.md) | `first-audit.html`, `first-question.html`, and manual verification steps |
| Save answers from the web or an app | [Record a round](manual-recording.md) | An offline recorder, backup, and importable observations |
| Keep consumer and API results separate | [Compare surfaces](surfaces.md) | Two independent reports |
| Verify claims and calculate rates | [Review answers](measurement.md) | Numerators, denominators, excluded IDs, and evidence |
| Collect with an API | [Collect evidence](collection.md) and [estimate costs](budget.md) | A checked target list and a request estimate |
| Repeat a fixed set of questions | [Compare model rounds](trends.md) | Comparable changes and warnings |
| Check a public page | [Audit the initial HTML](audit.md) and [inspect sitemaps](sitemaps.md) | Technical findings for one URL |
| Check a redesign | [Retest pages](retesting.md) and [monitor changes](monitoring.md) | Before and after evidence and local history |
| Present a project | [Build a dashboard](dashboard.md) | A private HTML report from reviewed data |
| Inspect or reproduce the project study | [Self-test protocol](site-protocol.md) and [Round A & B study](gemini-baseline.md) | Questions, conditions, actual records, and limits |

[Command reference](cli.md) · [简体中文](zh-CN/tasks.md) · [Changelog](../CHANGELOG.md)
