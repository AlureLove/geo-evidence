# From Raw Answers to Auditable Metrics

[简体中文](zh-CN/measurement.md)

A notes app's mention rate climbs from 40% to 100%. Does that justify further investment? Separate suitable recommendations, constraint-violating recommendations, and individual factual claims first, then verify whether observation conditions matched across both rounds.

## Run the Offline Example First

After running `npm ci` and `npm run build` from the repository root, run the commands below. The sample uses [fictional product facts](../examples/field-notes/brief.md) for Pineleaf Notes and [ten sample answers](../examples/field-notes/answers.csv), and needs no API key.

```sh
mkdir -p reports
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv -f html -o reports/answers.html
```

| Metric | Round A | Round B | Denominator |
|---|---|---|---|
| Brand mention rate | 2/5 | 5/5 | All valid answers |
| Suitable recommendation rate | 1/3 | 2/3 | Valid answers to eligible non-brand `discovery` prompts |
| Wrong recommendation rate | 0/1 | 1/1 | Valid answers to clearly ineligible `negative` prompts |
| Official-site citation rate | 1/5 | 3/5 | All valid answers |
| Fact accuracy rate | 2/2 | 4/5 | Total verifiable claims marked correct or incorrect |
| Fact coverage rate | 1/2 | 2/2 | Total predefined, applicable expected facts |

Suitable recommendation rate rises by about 33.3 percentage points, driven by B3 alone. B4 only mentions the brand. B5 cites S1 (the official product page) yet falsely recommends Pineleaf Notes for Windows, so it counts toward official-site citations, wrong recommendations, and incorrect claims. A single answer can contain multiple claims, and fact accuracy aggregates by claim count. The sample is tiny and cannot prove that site changes drove sales growth.

## Build Your Own Prompt Set

Copy the [blank template](../skills/geo-evidence/assets/prompt-runs.csv) or the [collection sample](../examples/field-notes/plan.csv), keep all 30 column headers, and save as UTF-8 CSV. Each row corresponds to one planned run, using a distinct `run_id` for repeated prompts. Write down business facts, hard requirements, and expected facts per prompt before collecting answers so you do not cherry-pick favorable samples after seeing the output.

| Fields | How to fill |
|---|---|
| `campaign_id`, `prompt_set_version`, `run_id` | Use one campaign ID per round and keep the prompt set version consistent across rounds. Keep `run_id` unique within the file. |
| `prompt_id`, `prompt_text`, `prompt_type` | Keep the prompt ID and exact text. Use `brand` for brand prompts, `discovery` for eligible non-brand prompts, `negative` for clearly ineligible prompts, and `exploratory` when eligibility is uncertain. |
| `locale`, `location_setting`, `platform`, `model` | Record language, region, platform, and model. Keep prompts from different markets separate. |
| `product_surface`, `search_mode`, `personalization_condition`, `new_session` | Specify consumer UI or API, along with web search and personalization conditions. Automated collection sends independent messages, so set `new_session` to `yes`. |
| `run_at`, `run_status`, `search_or_ai_triggered` | Record a timezone-aware timestamp, run status, and actual trigger status. Use `not_run` when skipped, `error` on collection failure, and `incomparable` when conditions cannot be compared. |
| `answer_evidence_path`, `citation_urls`, `review_notes` | Keep the evidence path, raw citation URLs, and review rationale. Manual records can reference a private archive. |

## Choose a Collection Method

**Manual recording** fits search interfaces and multi-platform observation. Save every answer and citation using the same sheet. Keep refusals or "I don't know" answers as `valid` when they are genuine, reviewable responses returned by the platform. Record timeouts or service outages as `error`.

**API collection** works with services supporting the request and response structure below. Replace the sample prompts, platform, and model, and set `CHAT_ENDPOINT` to the full trusted URL. The output directory must be a new path. When authentication is required, inject `GEO_API_KEY` from a secure local configuration so it is sent as a Bearer token to the chosen endpoint. Never put keys in URLs or CSV sheets.

```sh
mkdir -p private
cp examples/field-notes/plan.csv private/plan.csv
# Replace sample prompts and model with your own, then run after checking request cost and data permissions
node dist/cli.js collect private/plan.csv --endpoint "$CHAT_ENDPOINT" -o private/round-a
```

Each row sends one independent POST request containing only `model` and `messages`, with a single `role=user` message holding the raw prompt. The endpoint must return non-empty text at `choices[0].message.content`. Use HTTPS, or HTTP for local loopback addresses only. Automatic retries are disabled to avoid duplicate billing. The surface, search, location, and personalization columns record conditions and do not configure the provider for you. Label API-collected results clearly by source.

The collection directory contains `runs.csv` and `answers/`. Do not treat raw collected output as reviewed data. Verify the returned model and settings, keep the original files untouched, and label a copy of the CSV. If any rows fail, retain the original records and build a separate follow-up plan later. Output contains raw answers and URLs, so check privacy before sharing. When opening external CSV files, import fields as plain text.

## Manual Review and Comparison

- Label valid rows for `brand_mentioned`, `explicitly_recommended`, and `official_site_cited` using `yes`, `no`, or `unknown`. Distinguish same-name entities, plain lists, explicit recommendations, and advice against the product. Record third-party citations separately in `third_party_cited`.
- After an explicit recommendation, evaluate all hard requirements to fill `constraints_match`, or enter `N/A` when not applicable. An eligible prompt counts as a suitable recommendation only when it has both an explicit recommendation and matching constraints. A negative prompt counts as a wrong recommendation only when it has both an explicit recommendation and a constraint mismatch.
- Fill `expected_fact_slots` and `correct_fact_slots` as a pair. Count `correct_claims`, `incorrect_claims`, and `unverifiable_claims` item by item, keeping unverifiable claims in their own column. Leave unevaluated counts blank, and never record missing values as correct.
- Only `valid` rows enter the corresponding denominators, while `unknown` judgments remain in the denominator and are listed separately. Zero denominators display as `N/A`. Totals are weighted by valid runs or claims, so inspect breakdowns by platform, locale, and prompt type to check sample composition.

```sh
node dist/cli.js measure private/round-a/reviewed.csv -f json -o reports/baseline.json
node dist/cli.js measure private/round-b/reviewed.csv --baseline private/round-a/reviewed.csv -f html -o reports/comparison.html
```

`measure` parses local CSV files only. When conditions, prompts, or repeat counts differ between rounds, when collection gaps exist, or when timestamps are reversed, inspect the warnings and withhold directional judgments. Check denominators and run IDs before reading percentage-point changes. See the [measurement guide](../skills/geo-evidence/references/measurement.md) for details.

## Development Acceptance

1. Recompute the table above from the fixed two-round answers, trace B4 and B5, and verify missing denominators and condition changes.
2. Use a local mock endpoint to verify per-row requests, raw text preservation, error isolation, key handling, and output directory protection. Unlabeled valid answers must not produce formal metrics.
3. Verify JSON, terminal, and offline HTML output, confirm input cannot execute scripts, and ensure reports do not overwrite source data. Preserve all four v0.3 commands and compatibility with older reports.
