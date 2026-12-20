# Same Prompts, Multiple Models, Multiple Rounds

[简体中文](zh-CN/trends.md)

Suppose you are reviewing a product's weekly report. For two weeks in a row, three out of six eligible answers correctly recommended the product. Treating that as "no change" hides the fact that two models moved in opposite directions.

## Offline syntax check with synthetic test fixtures

The commands below use **synthetic test fixtures** under `test/fixtures/field-notes/` (test inputs for verifying `matrix --dry-run` and multi-round `trend` calculations, distinct from the real self-test case evidence in [docs/gemini-baseline.md](gemini-baseline.md) and `examples/self-test/`). From the repository root with Node.js 22.14 or later, run `npm ci` and `npm run build`. All commands below run offline.

```sh
node dist/cli.js matrix test/fixtures/field-notes/plan.csv --targets test/fixtures/field-notes/history/targets.json --dry-run
mkdir -p reports
node dist/cli.js trend test/fixtures/field-notes/history/2026-11-01.csv \
  test/fixtures/field-notes/history/2026-11-08.csv \
  test/fixtures/field-notes/history/2026-11-15.csv -f html -o reports/trend.html
```

The dry run should list 2 models with 5 requests each, totaling 10 planned requests. Open `reports/trend.html` and verify the denominators for suitable recommendations and wrong recommendations.

| Round | cedar suitable | birch suitable | Overall suitable | Overall wrong |
|---|---:|---:|---:|---:|
| [Nov 1](../test/fixtures/field-notes/history/2026-11-01.csv) | 1/3 | 2/3 | 3/6 | 0/2 |
| [Nov 8](../test/fixtures/field-notes/history/2026-11-08.csv) | 2/3 | 1/3 | 3/6 | 1/2 |
| [Nov 15](../test/fixtures/field-notes/history/2026-11-15.csv) | 2/3 | 2/3 | 4/6 | 0/2 |

The sample regroups the [ten existing answers](../test/fixtures/field-notes/answers.csv) under two fictional model names. Each row's `answer_evidence_path` points to the original text and answer ID. On Nov 8, `t1-A5` maps to B5, which falsely recommends Pineleaf Notes for Windows despite citing S1. Checking the negative prompts in the table shows that this error disappears in the next round. The sample is for recalculation only and cannot evaluate real services.

## Prepare your own collection

1. Copy the [plan sheet](../test/fixtures/field-notes/plan.csv) and [target list](../test/fixtures/field-notes/history/targets.json) into a private directory and replace the example values. Lock down your prompts, verified product facts, constraints, and grading rules first.
2. Keep the 30-column header. Each row is one planned run of one prompt. Use one `campaign_id`, one `prompt_set_version`, and one placeholder platform and model pair, with `product_surface=api` and `new_session=yes`. Assign a unique `run_id` to every repeat. Change `campaign_id` in the next round, and keep `prompt_set_version` unchanged if the prompt set stays the same.
3. For each target, set the platform, model, and full trusted endpoint URL. One platform can list multiple distinct models. Endpoints follow the [v0.4 request and response format](measurement.md). Search, location, and personalization conditions remain the collector's responsibility to verify.
4. Preview the targets and request count first. Run a live collection only after confirming that the prompts can be sent, every URL in the list is trusted, each key maps to the right destination, and the cost is acceptable.

```json
[
  {
    "platform": "example",
    "model": "replace-with-model-id",
    "endpoint": "https://provider.example/v1/chat/completions",
    "keyEnv": "GEO_EXAMPLE_API_KEY"
  }
]
```

Set `keyEnv` to a local environment variable name formatted as `GEO_<NAME>_API_KEY`, where `<NAME>` uses only uppercase ASCII letters, digits, and underscores. Inject keys through the local environment and never write secrets into the target list or URL. The configured endpoint receives the corresponding Bearer token, so verify the target list source and each destination domain before running. Omit `keyEnv` when no authentication is needed. `matrix` does not inherit `GEO_API_KEY` from single-endpoint `collect`. Dry runs require no keys, make no network requests, and do not verify service availability.

```sh
node dist/cli.js matrix private/plan.csv --targets private/targets.json --dry-run
# Run after checking the total request count and endpoint URLs, using a new directory
node dist/cli.js matrix private/plan.csv --targets private/targets.json -o private/week-1
```

Each target runs every row in the plan once in order, prefixing the original `run_id` with `t1-`, `t2-`, and so on. The tool writes `runs.csv` and `answers/` row by row. When a service fails, it keeps the failed status, continues the remaining rows, exits with code 1, and does not retry automatically. Keep raw answers archived separately. Copy `runs.csv` to `reviewed.csv`, check the actual returned model, citations, and facts on every row, and complete labeling according to the [measurement guide](../skills/geo-evidence/references/measurement.md). Mark any row whose model or conditions diverge from the plan as `incomparable`.

## Read the trend report

```sh
node dist/cli.js trend private/week-1/reviewed.csv private/week-2/reviewed.csv private/week-3/reviewed.csv
```

- Provide at least two reviewed CSV files, one round per file, each with a distinct `campaign_id`, listed from earliest to latest. The tool compares files in argument order. File names do not determine order.
- The report aggregates across all valid answers or facts first, then computes per-platform and per-model breakdowns. Denominators follow the [six metric definitions](measurement.md). The same `run_id` may recur across rounds, so check the round alongside the ID when tracing a row.
- Percentage-point changes are computed only between adjacent rounds. When a model is added, dropped, or missing for a round, the overall sample composition changes, though you can still inspect models that ran in consecutive rounds under matching conditions. When a model skips a middle round, it must appear again in the following round before a comparison resumes.
- Warnings are attached to affected comparisons when prompts, conditions, repeat counts, or expected facts mismatch, when samples are incomplete, or when timestamps move backward. Unknown judgments affect their corresponding metrics. When a denominator is zero or a comparison is invalid, the delta stays blank or shows `N/A` and must not be treated as zero.
- Use `-f json` to export structured output and `-f html -o reports/trend.html` to save an offline report. Your history consists solely of the CSV files you store, with no database or background jobs required. Collectors still need to log release dates, campaigns, and other confounders, and cannot infer causality from before-and-after differences.
