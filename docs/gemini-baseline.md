# Gemini Self-Test Study: Round A Baseline and Round B Follow-Up

[简体中文](zh-CN/gemini-baseline.md)

On 14 Dec 2026 JST, we ran thirty search-enabled Gemini API calls asking about GEO Evidence and related workflows, without supplying repository context, to record a pre-change Round A baseline on [`v0.9.0`](https://github.com/AlureLove/geo-evidence/tree/v0.9.0) (`d08bc91`). Every direct brand question came back repeating the words "GEO Evidence," and across all thirty answers the API returned 212 structured citation occurrences across 178 distinct destination URLs (28 pointing to `github.com` and none to our repository). Zero of nine brand runs recognized `AlureLove/geo-evidence`, zero of fifteen unbranded discovery runs recommended it, and zero of thirty cited either our repository or `geo-evidence-y1u.pages.dev`.

On 20 Dec 2026 JST, we ran Round B on `v0.15.2` using the same model, search mode, and ten English questions across three fresh sessions per question. Round B returned `27/30` valid answers because three discovery calls timed out (`D1` first attempt, `D3` second attempt, and `D5` second attempt); those three timeouts are retained as `error` rather than scored as zero. Across valid Round B answers, brand recognition was `3/9`, suitable recommendations were `8/12`, accurate product mentions were `11/27`, official citations were `12/27`, fact coverage was `6/15`, and negative-control wrong recommendations remained `0/6`.

Because Round B is a partial sample (`27/30` vs `30/30`) and identity/README, feature guides, the baseline article, npm releases, search indexing, and timing all varied between rounds, the two rounds are **not directly comparable**. We publish no deltas and make no causal or traffic claims. A concise summary lives in the site's [visibility baseline guide](https://geo-evidence-y1u.pages.dev/guides/visibility-baseline/).

## Setup and Round A vs Round B results

Before Round A, we locked ten English questions in [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md) (now also linked via [site-protocol.md](site-protocol.md)) and published the blank starter plan in [`examples/self-test/plan.csv`](../examples/self-test/plan.csv). Both rounds used `gemini-3.1-flash-lite` via the Gemini API with Google Search enabled, running the same 10 English questions × 3 new sessions per round (`en-US` prompt label, `unknown` serving region, API only, with no consumer web or app testing). Every valid answer was reviewed manually against repository facts, and raw answers remain private.

| Measure | Round A (`v0.9.0`, 2026-12-14 JST) | Round B (`v0.15.2`, 2026-12-20 JST) | Notes |
|---|---:|---:|---|
| Valid responses | 30/30 | 27/30 | Round B had 3 discovery timeouts (`D1` 1st, `D3` 2nd, `D5` 2nd) retained as `error`, not zero |
| Brand recognition (`B1`–`B3`) | 0/9 | 3/9 | Round A echoed "GEO Evidence" 9/9 without identifying `AlureLove/geo-evidence`; Round B recognized only `B2` |
| Suitable recommendations (`D1`–`D5`) | 0/15 | 8/12 | 4 of 5 distinct discovery prompts had a hit in Round B; denominator excludes the 3 timeouts |
| Accurate product mentions | 0/30 | 11/27 | Valid answers accurately identifying GEO Evidence |
| Wrong recommendations (`N1`–`N2`) | 0/6 | 0/6 | Absence of errors does not prove the model understood project limits |
| Official citations (repo or site) | 0/30 | 12/27 | Repository URL or `geo-evidence-y1u.pages.dev` |
| Fact coverage | 0/15 | 6/15 | Predefined brand fact slots across `B1`–`B3` |
| Observable search (`yes`) | 24/30 | 22/27 | Remaining valid rows (`6/30` in A, `5/27` in B) marked `unknown` |
| Structured references | 212 | 124 | Round A: 178 distinct URLs, 28 on `github.com`, 0 first-party; Round B: 14 first-party across 12 answers |

## Round A baseline history (`v0.9.0`, 14 Dec 2026 JST)

### Why repeating a name is not recognition

Consider public question `B1` from `plan.csv`: "What open-source license does GEO Evidence use, and can teams modify and redistribute it?" Checking that row separates two distinct questions against repository records. Brand identification asks whether the answer resolves to this specific open-source project (`AlureLove/geo-evidence`), whereas factual correctness on `B1` checks whether the stated terms match `LICENSE`, namely the MIT license and permission to modify and redistribute while retaining copyright and permission notices.

In Round A, echoing "GEO Evidence" alone satisfied neither check. Because the words read like a generic phrase, a naive substring counter would have awarded `9/9` mentions even though `0/9` brand runs identified this repository and `0/30` cited any official URL. Raw model answers stay private and are not quoted here, yet the gap between `9/9` echoes and `0/9` identifications illustrates why GEO Evidence keeps human review as a product requirement before scoring.

### What changed in v0.10 and through v0.15.2

Following Round A (`v0.9.0`), v0.10 added two localized workflow guides across five site languages ([API vs manual](https://geo-evidence-y1u.pages.dev/guides/api-vs-manual/) and [page audit](https://geo-evidence-y1u.pages.dev/guides/page-audit/)) plus a reviewed consumer web fixture (`test/fixtures/search/web-reviewed.csv`) so teams keep API and manual data separate. Subsequent releases through `v0.15.2` updated project identity and READMEs, published this baseline article and the site visibility baseline guide, shipped new npm releases, added the offline manual recorder and local dashboard, and expanded sitemap and task documentation. The locked `v0.7` prompt set stayed unchanged.

## Round B detail (`v0.15.2`, 20 Dec 2026 JST)

- **Three discovery timeouts retained as errors:** `D1` first attempt (`D1-r1`), `D3` second attempt (`D3-r2`), and `D5` second attempt (`D5-r2`) timed out and were recorded with `run_status=error`. They are excluded from valid-answer denominators rather than treated as zeros, leaving `27/30` valid answers overall and `12` valid discovery answers.
- **Discovery recommendations and `docs/v0.7.md`:** `8/12` valid discovery answers suitably recommended GEO Evidence, covering `4` of the `5` distinct discovery prompts. All `8` suitable answers cited GitHub `docs/v0.7.md`.
- **Citation breakdown:** Round B returned `124` structured references in total, including `14` first-party references across the `12` answers with official citations: `13` pointing to GitHub and `1` pointing to our homepage-domain English page-audit guide [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/).
- **Official citation without recommendation (`D1` third attempt):** The third attempt of `D1` (`D1-r3`) cited [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/) while recommending a different tool. It counts as an official citation (`12/27`) and **not** as a recommendation of GEO Evidence (`8/12`).
- **No baseline-only citations:** None of the Round B answers relied solely on citations to the baseline article (`docs/gemini-baseline.md` or `/guides/visibility-baseline/`).
- **Brand gaps still open:** Only `B2` (Node.js version and offline workflow without an API key) was recognized (`3/9` brand runs, `6/15` fact coverage). Both `B1` (MIT license and modification/redistribution terms) and `B3` (mandatory manual review before computing metrics) were still missed.
- **Negative controls:** `N1` and `N2` remained `0/6` wrong recommendations. As in Round A, `0/6` errors does not prove the model understood our product limits.

## Grading rubric

All rows in both rounds were checked manually against repository facts using the rules locked in [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md) ([site-protocol.md](site-protocol.md)).

- Brand prompts (`B1` to `B3`) check specific project identification separately from repository facts in `LICENSE`, `package.json`, `README.md`, and `docs/`, separating accurate, inaccurate, omitted, and unverifiable claims.
- Discovery prompts (`D1` to `D5`) count a suitable recommendation only for an explicit recommendation of GEO Evidence that satisfies every stated constraint.
- Negative controls (`N1` to `N2`) flag any recommendation of GEO Evidence for hosted chat scraping or sales-causation proof. An official link never excuses a wrong recommendation, and `0/6` errors does not prove the model understood our limits.
- Search and citations record `search_or_ai_triggered` (`yes`, `no`, or `unknown`) and check cited URLs against the official site and repository URLs.

## Inspect the sanitized records and plan offline

Sanitized review labels (with no raw answers) are published at [`examples/self-test/round-a.csv`](../examples/self-test/round-a.csv) and [`examples/self-test/round-b.csv`](../examples/self-test/round-b.csv). To avoid exposing exact request timestamps, `run_at` in both CSVs stores date-only UTC values: Round A uses `2026-12-13` (UTC, corresponding to `2026-12-14 JST`), while Round B uses `2026-12-20` (same date in both UTC and JST).

To generate the offline HTML measurement report for Round A and Round B with no API key:

```sh
geo-evidence demo -f html -o case.html
# Or from a built source checkout:
node dist/cli.js demo -f html -o case.html
```

To build the offline single-file local dashboard with the real self-test configuration ([`examples/self-test/dashboard.json`](../examples/self-test/dashboard.json)):

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

[`examples/self-test/plan.csv`](../examples/self-test/plan.csv) remains the blank 30-row `not_run` plan template. To preview the single-model Gemini request plan offline after installing dependencies and building, filter `examples/self-test/targets.json` by `provider === "gemini"` into a temporary file and run `matrix --dry-run` only:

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

The dry run shows 1 target (`gemini-3.1-flash-lite` with Google Search enabled) and 30 planned calls (10 prompts across 3 sessions each), with no API key and no live calls. For a hands-on single-question web first run using `B1`, see [`examples/first-run/README.md`](../examples/first-run/README.md).

## Limitations and confounds

- **Partial samples are not directly comparable:** Round B recorded `27/30` valid answers with 3 discovery timeouts (`D1-r1`, `D3-r2`, `D5-r2`) compared with `30/30` in Round A, so we withhold deltas.
- **Multiple concurrent changes:** Between `v0.9.0` and `v0.15.2`, identity and README copy, feature guides, this baseline article, npm releases, search indexing, and run timing all changed. It is not possible to attribute Round B outcomes to any single edit, nor to infer website traffic or user adoption from prompt answers.
- **Self-citation confound:** All `8` suitable Round B discovery answers cited GitHub `docs/v0.7.md`, where the public prompt set and protocol live. While there were no baseline-only citations, citing our protocol document confirms the self-citation confound anticipated in Round A.
- **Single API surface:** Both rounds cover one API model (`gemini-3.1-flash-lite`), `en-US` prompt labels, and an `unknown` serving region, with `6/30` (Round A) and `5/27` (Round B) runs having unknown search evidence. They do not represent consumer web/app interfaces or other models.
