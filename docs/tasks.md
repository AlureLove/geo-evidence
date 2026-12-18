# Task guides

## Run a first comparison

Use Node.js 22.14 or later. From a source checkout, run `npm ci` and `npm run build`, then `node dist/cli.js demo`. With the CLI installed, the equivalent command works from any directory.

```sh
geo-evidence demo
geo-evidence demo -f html -o comparison.html
```

The fictional example shows more recommendations for suitable users (1/3 to 2/3) and a new error (0/1 to 1/1). Look up B5 in the [review notes](../examples/field-notes/report.md). A citation of the official site accompanied an incorrect recommendation.

## Choose your next task

| I want to… | Start here | What I get |
|---|---|---|
| Save answers from the web or an app | [Record a round](manual-recording.md) | An offline recorder, backup and importable observations |
| Keep consumer and API results separate | [Compare surfaces](surfaces.md) | Two independent reports |
| Verify claims and calculate rates | [Review answers](measurement.md) | Numerators, denominators, excluded IDs and evidence |
| Collect with an API | [Collect evidence](collection.md) and [estimate costs](budget.md) | A checked target list and a request estimate |
| Repeat a fixed set of questions | [Compare model rounds](trends.md) | Comparable changes and warnings |
| Check a public page | [Audit the initial HTML](audit.md) and [inspect sitemaps](sitemaps.md) | Technical findings for one URL |
| Check a redesign | [Retest pages](retesting.md) and [monitor changes](monitoring.md) | Before and after evidence and local history |
| Present a project | [Build a dashboard](dashboard.md) | A private HTML report from reviewed data |
| Reproduce the project study | [Self-test protocol](site-protocol.md) and [baseline](gemini-baseline.md) | Questions, conditions and limits |

[Command reference](cli.md) · [简体中文](zh-CN/tasks.md) · [Changelog](../CHANGELOG.md)
