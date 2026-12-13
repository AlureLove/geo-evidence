# Thirty Gemini API Calls, 212 Citations, Zero Recognition

On 14 Dec 2026 JST, we ran thirty search-enabled Gemini API calls asking about GEO Evidence and related workflows, without supplying repository context, to record a pre-change baseline for our open-source project. Every direct brand question came back repeating the words "GEO Evidence." Across all thirty answers, the API returned 212 structured citation occurrences across 178 distinct destination URLs, with 28 of those citation occurrences pointing to `github.com` and none to our repository.

Not a single response identified our open-source project. Zero of nine brand runs recognized `AlureLove/geo-evidence`, zero of fifteen unbranded discovery runs recommended it, and zero of thirty cited either our repository or `geo-evidence-y1u.pages.dev`. A naive string counter would have logged a spotless brand mention score while missing zero project recognition and zero official citations in this baseline.

This article records that pre-change Round A baseline on [`v0.9.0`](https://github.com/AlureLove/geo-evidence/tree/v0.9.0) (`d08bc91`), how rows were checked against repository facts, what changed in v0.10, and how to inspect the workflow offline. A summary lives in the site's [visibility baseline guide](https://geo-evidence-y1u.pages.dev/guides/visibility-baseline/). Round B has not run, and we make no causal or visibility-lift claim.

## Setup and aggregate results

Before sending requests, we locked ten English questions in [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md) and published the blank starter plan in [`examples/self-test/plan.csv`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/examples/self-test/plan.csv). On 14 Dec 2026 JST, we collected 30 successful responses from `gemini-3.1-flash-lite` via the Gemini API with Google Search enabled. Each prompt ran three times in fresh sessions within one short window, using the `en-US` prompt label and an `unknown` serving region. Every row was checked against repository facts, API only, with no consumer web or app testing.

| Measure | Round A (`v0.9.0`, 14 Dec 2026 JST) | Context |
|---|---|---|
| Brand name repeated (`B1` to `B3`) | 9/9 | Phrase echoed in every brand run |
| Specific project identified (`B1` to `B3`) | 0/9 | None resolved to `AlureLove/geo-evidence` |
| Suitable recommendations (`D1` to `D5`) | 0/15 | Unbranded discovery questions |
| Incorrect recommendations (`N1` to `N2`) | 0/6 | Absence does not prove understanding |
| Official citations | 0/30 | Neither site nor repository |
| Explicit search evidence | 24/30 | Remaining 6/30 marked `unknown` |
| Structured citation occurrences | 212 | Across 178 distinct destination URLs, with 28 occurrences on `github.com` and 0 for our repo |

## Why repeating a name is not recognition

Consider public question `B1` from `plan.csv`. "What open-source license does GEO Evidence use, and can teams modify and redistribute it?" Checking that row separates two distinct questions against repository records. Brand identification asks whether the answer resolves to this specific open-source project (`AlureLove/geo-evidence`), whereas factual correctness on `B1` checks whether the stated terms match the repository, namely the MIT license and permission to modify and redistribute while retaining copyright and permission notices.

Echoing "GEO Evidence" alone satisfies neither check. Because the words read like a generic phrase, substring matching awards `9/9` mentions even when `0/9` brand runs identify this repository, separate from whether any stated `B1` license facts are accurate. Raw model answers stay private and are not quoted here, yet the gap between `9/9` echoes and `0/9` identifications illustrates why GEO Evidence keeps human review as a product requirement before scoring.

## Grading rubric

All 30 rows were checked against repository facts using the rules locked in [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md).

- Brand prompts (`B1` to `B3`) check specific project identification separately from repository facts in `LICENSE`, `package.json`, `README.md`, and `docs/`, separating accurate, inaccurate, omitted, and unverifiable claims.
- Discovery prompts (`D1` to `D5`) count a suitable recommendation only for an explicit recommendation of GEO Evidence that satisfies every stated constraint.
- Negative controls (`N1` to `N2`) flag any recommendation of GEO Evidence for hosted chat scraping or sales-causation proof. An official link never excuses a wrong recommendation, and `0/6` errors here does not prove the model understood our limits.
- Search and citations record `search_or_ai_triggered` (`yes`, `no`, or `unknown`) and check cited URLs against the official site and repository URLs.

## What changed in v0.10

Following Round A, v0.10 added two localized workflow guides across five site languages (API versus manual web observation and page auditing) plus a reviewed consumer web fixture (`examples/search/web-reviewed.csv`) so teams keep API and manual data separate. CLI metrics, commands, and the `v0.7` prompt set stayed unchanged.

## Inspect the plan offline

[`examples/self-test/plan.csv`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/examples/self-test/plan.csv) is a plan template containing 30 `not_run` rows, not collected results. To mirror this single-model setup locally after installing dependencies and building, filter `examples/self-test/targets.json` by `provider === "gemini"` into a dedicated JSON file inside a fresh local directory, then run `matrix` with that `--targets` file and `--dry-run` only.

```sh
TMP_DIR="$(mktemp -d)"
OUT_FILE="$TMP_DIR/gemini-target.json" node -e '
const fs = require("fs");
const targets = JSON.parse(fs.readFileSync("examples/self-test/targets.json", "utf8"));
const gemini = targets.filter((t) => t.provider === "gemini");
fs.writeFileSync(process.env.OUT_FILE, JSON.stringify(gemini, null, 2));
'
node dist/cli.js matrix examples/self-test/plan.csv --targets "$TMP_DIR/gemini-target.json" --dry-run
```

The dry run shows 1 target (`gemini-3.1-flash-lite` with Google Search enabled) and 30 planned calls (10 prompts across 3 sessions each), with no API key and no live calls.

## Limitations and future confounds

This baseline covers one API model, one short window on 14 Dec 2026 JST, `en-US` prompt labels only, and an `unknown` region, with `6/30` runs having unknown search evidence. It cannot represent consumer interfaces or other models.

Any future Round B will also face confounds. Model revisions, search-index shifts, and unrelated repository changes can alter answers independently. Publishing this writeup and the site baseline guide alongside the already public `v0.7` prompt set creates a self-citation confound as well, since a later search-grounded call may retrieve our benchmark documentation instead of normal product pages. Until Round B runs under recorded conditions, these numbers are simply an honest starting line.
