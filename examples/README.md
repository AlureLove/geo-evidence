# Examples

GEO Evidence `0.16.1` requires Node.js `22.14+`, needs no API key for the first run or offline case demo, and makes no implicit external calls. Use the installed `geo-evidence` CLI, or build from a source checkout (`npm ci` and `npm run build`, then `node dist/cli.js`).

The guided **first run** and the **real self-test case** below are distinct workflows.

## 1. First run (no API key)

See [`first-run/README.md`](first-run/README.md) for full instructions.

1. Audit the public GEO Evidence site online to inspect its initial static HTML, `robots.txt`, `sitemap.xml`, and `llms.txt` (static exposure is not proof of search indexing):

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

2. From a built source checkout, open an offline recorder for the blank single-question web plan [`first-run/plan.csv`](first-run/plan.csv) (question `B1` from [`self-test/plan.csv`](self-test/plan.csv), no prefilled outcomes):

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

Ask `B1` in a fresh Gemini web chat, paste the actual answer and citations into `first-question.html`, and verify the claims manually against [`LICENSE`](../LICENSE) (MIT license; modification and redistribution permitted while retaining copyright and permission notices). Then repeat both steps on your own public URL and own question.

## 2. Real self-test case (Round A & Round B)

Separate from the first run above, [`self-test/round-a.csv`](self-test/round-a.csv) and [`self-test/round-b.csv`](self-test/round-b.csv) contain the sanitized, manually reviewed labels from our two-round Gemini API self-test (`gemini-3.1-flash-lite` with Google Search enabled, same 10 English questions × 3 new sessions per round).

- **Sanitization & timestamps:** CSV `run_at` values are date-only UTC: Round A `2026-12-13` UTC (`2026-12-14` JST) and Round B `2026-12-20` (both UTC and JST). Raw answers, evidence file paths, review notes, and cited URL details are omitted; every row was reviewed manually.
- **Offline CLI demo (no API key):**

```sh
geo-evidence demo -f html -o case.html
# Or from a built source checkout:
node dist/cli.js demo -f html -o case.html
```

- **Offline local dashboard:**

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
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

- **Timeouts & search status:** Three Round B discovery calls timed out (`D1` 1st, `D3` 2nd, `D5` 2nd) and are retained as `error`, not zero. Remaining valid search statuses (`6/30` in A, `5/27` in B) are `unknown`.
- **Hits & citations:** In Round B, `4` of `5` distinct discovery prompts had a hit, and all `8` suitable answers cited GitHub `docs/v0.7.md`. Across `124` Round B structured references, `14` first-party references appeared in those `12` official-citation answers (`13` GitHub, `1` homepage-domain [page-audit guide](https://geo-evidence-y1u.pages.dev/guides/page-audit/)). `D1` third attempt cited the page-audit guide while recommending a different tool (not counted as a recommendation of GEO Evidence). No answers had baseline-only citations.
- **Open gaps:** Brand recognition succeeded only on `B2` (Node.js / offline); `B1` (MIT license) and `B3` (mandatory manual review) were still missed.
- **Comparability & limits:** Identity/README, feature guides, the baseline article, npm releases, search indexing, and timing all varied between rounds, and partial samples (`27/30` vs `30/30`) are not directly comparable. We publish no deltas, no causal or traffic claims, and no fake answers.

Full write-up: [`docs/gemini-baseline.md`](../docs/gemini-baseline.md) · [`self-test/dashboard.json`](self-test/dashboard.json) · [Visibility baseline guide](https://geo-evidence-y1u.pages.dev/guides/visibility-baseline/) · [Page audit guide](https://geo-evidence-y1u.pages.dev/guides/page-audit/) · [API vs manual guide](https://geo-evidence-y1u.pages.dev/guides/api-vs-manual/)

## Directory contents

| Path | Purpose |
|---|---|
| [`first-run/README.md`](first-run/README.md), [`first-run/plan.csv`](first-run/plan.csv) | Guided no-API-key first run and single-question blank web plan (`B1`) |
| [`self-test/round-a.csv`](self-test/round-a.csv), [`self-test/round-b.csv`](self-test/round-b.csv), [`self-test/dashboard.json`](self-test/dashboard.json) | Sanitized Round A / Round B review labels and local dashboard config |
| [`self-test/plan.csv`](self-test/plan.csv), [`self-test/pilot.csv`](self-test/pilot.csv), [`self-test/targets.json`](self-test/targets.json), [`self-test/budget.json`](self-test/budget.json), [`self-test/budget-pilot.json`](self-test/budget-pilot.json) | Blank self-test templates and offline `matrix --budget --dry-run` inputs |
| [`search/targets.example.json`](search/targets.example.json) | Provider target configuration templates |
| [`monitor/urls.txt`](monitor/urls.txt) | Public five-locale URL list for `monitor` |
