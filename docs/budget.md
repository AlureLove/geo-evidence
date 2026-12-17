# Matrix Budget Guardrails and Self-Test Pilot

[简体中文](zh-CN/budget.md)

Multi-model collection can scale quickly once you multiply prompts, repeats, models, and live web search fees. The optional `--budget` flag on `matrix` estimates planned requests and USD costs completely offline from your local plan CSV, target list, and budget assumptions before reading API keys, creating output folders, or sending any network request. Leaving `--budget` out preserves existing `matrix` behavior unchanged.

This guide defines the workflow, schema, and arithmetic examples only. It does not report live run outcomes or measurement results, and GEO Evidence never starts paid API calls automatically.

## Offline dry run with the public self-test starter files

From the repository root with Node.js 22.14 or later and npm, build the CLI first. The public starter files pair the unchanged 30-row full self-test plan [examples/self-test/plan.csv](../examples/self-test/plan.csv) and the 3-row pilot template [examples/self-test/pilot.csv](../examples/self-test/pilot.csv) (`B1-r1`, `D1-r1`, and `N1-r1` under `campaign_id` `geo-evidence-site-pilot`) with two explicit provider targets in [examples/self-test/targets.json](../examples/self-test/targets.json), pilot budget limits in [examples/self-test/budget-pilot.json](../examples/self-test/budget-pilot.json) (`maxRequests: 6`, `maxEstimatedUsd: 0.2`), and full-round budget assumptions in [examples/self-test/budget.json](../examples/self-test/budget.json).

```sh
npm ci
npm run build

# Offline pilot estimate (6 planned requests across 2 targets, no keys or network)
node dist/cli.js matrix examples/self-test/pilot.csv --targets examples/self-test/targets.json --budget examples/self-test/budget-pilot.json --dry-run

# Offline full-round estimate (60 planned requests across 2 targets, no keys or network)
node dist/cli.js matrix examples/self-test/plan.csv --targets examples/self-test/targets.json --budget examples/self-test/budget.json --dry-run
```

During `--dry-run`, adding `--budget` prints the normal matrix request preview together with a per-target USD breakdown (input, output, search, and target total), the overall estimate, the configured limits, and the within-budget decision. No API keys, endpoints, or prompt texts are printed, and no output folder is created. When `--budget` is passed to a live `matrix` run, the same estimate is printed before any call is made.

## Standard USD examples as of 2026-12-14

The public self-test target file configures two explicit providers with `search` set to `true`, using `GEO_OPENAI_API_KEY` and `GEO_GEMINI_API_KEY` from the local environment.

- OpenAI Responses `gpt-5.4-mini` at `$0.75` per million input tokens, `$4.50` per million output tokens, and `$10` per 1,000 `web_search` invocations ([OpenAI API pricing](https://developers.openai.com/api/docs/pricing), [gpt-5.4-mini model docs](https://developers.openai.com/api/docs/models/gpt-5.4-mini)). OpenAI bills `web_search` tool invocations plus retrieved search content tokens as input tokens.
- Gemini `generateContent` `gemini-3.1-flash-lite` at `$0.25` per million input tokens, `$1.50` per million output tokens, and `$14` per 1,000 Google Search grounding queries ([Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing), [Google Search grounding docs](https://ai.google.dev/gemini-api/docs/google-search)). Gemini counts actual search queries executed, and paid-tier accounts share a monthly allowance of 5,000 free search queries before per-query billing applies.

Assuming `8000` input tokens, `1000` output tokens, and `1` search unit per request under these standard rates as of 2026-12-14, the planned estimates are shown below.

| Scenario | Requests | OpenAI estimate | Gemini estimate | Total estimate |
|---|---:|---:|---:|---:|
| Pilot (`pilot.csv`, before allowances) | 6 | $0.0615 | $0.0525 | $0.114 |
| Full round (`plan.csv`, before allowances) | 60 | $0.6150 | $0.5250 | $1.14 |
| Full round with Gemini paid-tier 5,000 monthly free queries remaining (`searchUsdPerThousand` set to `0` for Gemini) | 60 | $0.6150 | $0.1050 | $0.72 |

Verify current provider pricing and account allowances before running live calls because rates and free tiers can change after 2026-12-14.

## Budget JSON contract and cost formula

A budget file is a strict local JSON object with exact top-level keys `maxRequests`, `maxEstimatedUsd`, and `targets`. Any unknown field at the top level or inside a target row is rejected.

```json
{
  "maxRequests": 60,
  "maxEstimatedUsd": 2,
  "targets": [
    {
      "platform": "openai",
      "model": "gpt-5.4-mini",
      "inputTokensPerRequest": 8000,
      "outputTokensPerRequest": 1000,
      "searchUnitsPerRequest": 1,
      "searchUsdPerThousand": 10
    },
    {
      "platform": "gemini",
      "model": "gemini-3.1-flash-lite",
      "inputTokensPerRequest": 8000,
      "outputTokensPerRequest": 1000,
      "searchUnitsPerRequest": 1,
      "searchUsdPerThousand": 14
    }
  ]
}
```

- **Limits.** `maxRequests` must be a positive safe integer, and `maxEstimatedUsd` must be a finite positive number. Exact equality passes without rounding down before comparison, so `maxEstimatedUsd` set to `1.14` accepts a `$1.14` estimate.
- **Exact target matching.** Every target in `targets.json` must have exactly one matching row in `budget.json` identified by `platform` and `model` in any order, with no extra rows and no omissions.
- **Explicit token pricing.** `inputUsdPerMillion` and `outputUsdPerMillion` must be present on every explicit provider target in `targets.json` when budgeting. GEO Evidence never hardcodes model prices and never silently treats missing token rates as zero.
- **Token and search rates.** `inputTokensPerRequest` and `outputTokensPerRequest` must be positive integers. `searchUnitsPerRequest` must be a non-negative integer, and `searchUsdPerThousand` must be a finite non-negative number. When `search` is `false` on a target, both search fields must be `0`. When `search` is `true`, `searchUnitsPerRequest` must be at least `1`, while `searchUsdPerThousand` may be `0` to model a remaining free search allowance.
- **Formula.** Each target estimate in USD equals `requests * ((inputTokensPerRequest * inputUsdPerMillion + outputTokensPerRequest * outputUsdPerMillion) / 1e6 + searchUnitsPerRequest * searchUsdPerThousand / 1000)`.
- **Programmatic API.** `estimateMatrixBudget(csv, targetsJson, budgetJson)` in `src/budget.ts` runs the same pure offline validation and math through `previewMatrix`, with no file I/O, environment access, or network calls.

## Operator opt-in, pilot discipline, and cost reconciliation

Live paid collection is strictly opt-in. Never run live calls until an operator has reviewed the prompt plan, target endpoints, account permissions, and dry-run budget estimate.

1. Copy the starter files ([examples/self-test/pilot.csv](../examples/self-test/pilot.csv), [examples/self-test/targets.json](../examples/self-test/targets.json), and [examples/self-test/budget-pilot.json](../examples/self-test/budget-pilot.json)) into a local ignored `private/` directory as `private/pilot.csv`, `private/targets.json`, and `private/budget-pilot.json`. `examples/self-test/budget-pilot.json` already sets `maxRequests` to `6` and `maxEstimatedUsd` to `0.2`, so no manual limit edits are needed and an accidental plan mismatch fails closed before any call leaves your machine. Keep `examples/self-test/plan.csv` unchanged, export `GEO_OPENAI_API_KEY` and `GEO_GEMINI_API_KEY` only in your local shell session, and never commit secrets, raw answers, or `private/` files.
2. Run the offline dry run against your local copies first. Only after explicit operator approval, uncomment and execute the live pilot command into a fresh output directory.

```sh
# Step 1 Offline dry run against local copies (safe, zero network calls)
node dist/cli.js matrix private/pilot.csv --targets private/targets.json --budget private/budget-pilot.json --dry-run

# Step 2 APPROVAL GATE Uncomment only after explicit operator approval of targets, keys, and budget
# node dist/cli.js matrix private/pilot.csv --targets private/targets.json --budget private/budget-pilot.json -o private/self-test-pilot
```

3. Keep the pilot strictly separate from the main round (`pilot only, not pooled` with `geo-evidence-site-A`). Inspect the raw answers, `search_or_ai_triggered` status, `source_urls`, `citation_urls`, and actual provider billing dashboards before scaling to the 60-request round.
4. Reconcile actuals against your assumptions before approving the full round. Real bills can exceed pre-flight estimates because a single prompt may trigger multiple search queries or tool calls, models can consume hidden thinking or reasoning tokens, answers may run longer than assumed, and latency, retries, or extra provider fees can add cost.
5. Remember that `--budget` is a pre-flight planning estimate rather than a hard billing cap. Existing post-run usage summaries in `matrix` remain separate, only price reported token counts, and may omit search or tool fees. Provider billing controls also vary: a provider budget alert can notify without preventing charges, so check what actual spending controls each provider enforces before scaling.

## Alignment with the v0.7 self-test protocol

Follow the full measurement protocol in [v0.7](site-protocol.md) whenever you run a locked self-test round.

- Use the fixed 10 English questions repeated 3 times per model (`30` runs per model and `60` total across two models) in a fresh session (`new_session` set to `yes`), keeping `campaign_id` distinct per round and never pooling pilot runs into a main round.
- Record `search_mode`, actual `search_or_ai_triggered`, retrieved `source_urls`, and inline `citation_urls` separately rather than assuming search ran or that every retrieved page was cited.
- Retain `error`, `not_run`, and `incomparable` rows instead of dropping failed runs from the sheet.
- Verify every answer, claim, and citation by hand against repository facts before running `measure` or `trend`, and make no claims about live outcomes until verified records exist.

## CLI syntax and exit codes

```sh
geo-evidence matrix <plan.csv> --targets <targets.json> [--budget <budget.json>] (--dry-run | -o <new-dir>)
```

| Exit code | Meaning |
|---|---|
| `0` | Dry run succeeded within budget (or without `--budget`), or live `matrix` finished with zero failed runs after passing budget checks. |
| `1` | Fail-closed exit when estimated requests or USD exceed `maxRequests` or `maxEstimatedUsd` (including during `--dry-run`), or when the budget JSON, targets JSON, or plan CSV is invalid. All budget and input failures stop before checking API keys, creating output folders, or sending network requests. Also returned if a live run fails to collect one or more rows. |
| `2` | CLI usage error such as missing required flags, missing `--budget` path, or passing both `--dry-run` and `-o`. |
