# Site Workflow Guides and Separate Surface Fixtures

[简体中文](zh-CN/surfaces.md)

GEO Evidence v0.10 adds two localized workflow guides across all five languages on the public site and ships a reviewed consumer web fixture at [test/fixtures/search/web-reviewed.csv](../test/fixtures/search/web-reviewed.csv). Existing CLI metrics, commands, and the [v0.7 self-test protocol](site-protocol.md) stay unchanged.

All sample files referenced below (`test/fixtures/search/web-*` and `test/fixtures/field-notes/*`) are **synthetic test fixtures** from the fictional Pineleaf Notes exercise. They serve as technical test inputs to illustrate file structure and review discipline only—distinct from the real Gemini case evidence in [docs/gemini-baseline.md](gemini-baseline.md) (`examples/self-test/`) and the real single-question web first run in [`examples/first-run/README.md`](../examples/first-run/README.md).

## Public workflow guides

Both workflows are published in English, Simplified Chinese, Traditional Chinese, Japanese, and Korean on `https://geo-evidence-y1u.pages.dev` under `/`, `/zh-cn/`, `/zh-tw/`, `/ja/`, and `/ko/`.

- [API vs manual guide](https://geo-evidence-y1u.pages.dev/guides/api-vs-manual/) covers how to keep API collection separate from manually saved web or app observations, review claims and citations by hand, and generate separate reports.
- [Page audit guide](https://geo-evidence-y1u.pages.dev/guides/page-audit/) covers inspecting initial HTML, `robots.txt`, `sitemap.xml`, `llms.txt`, rendered DOM differences, and local snapshot comparisons before and after site edits.

## Offline import and two separate HTML measures

From the repository root with Node.js 22.14+ and npm, install dependencies and build the CLI once. `npm ci` normally contacts the npm registry to fetch packages. After installation completes, `npm run build` and every demonstrated CLI command below run offline with no API key and send no network requests. Choose a fresh output path whenever running `import`.

```sh
npm ci
npm run build
mkdir -p private reports

# Import fictional web observations into a fresh folder with blank review labels
node dist/cli.js import test/fixtures/search/web-plan.csv test/fixtures/search/web-answers.json -o private/demo-web

# Measure the reviewed web fixture into its own HTML report
node dist/cli.js measure test/fixtures/search/web-reviewed.csv -f html -o reports/web-reviewed.html

# Measure the separate API round into a second HTML report
node dist/cli.js measure test/fixtures/field-notes/after.csv -f html -o reports/api-after.html
```

1. `import` pairs [test/fixtures/search/web-plan.csv](../test/fixtures/search/web-plan.csv) with [test/fixtures/search/web-answers.json](../test/fixtures/search/web-answers.json) and writes numbered evidence JSON files (`answers/0001.json` and `answers/0002.json`) under `private/demo-web/answers/`. In `private/demo-web/runs.csv`, it preserves plan fields such as `expected_fact_slots`, populates `run_at`, sets `run_status` to `valid`, records `search_or_ai_triggered` (defaulting to `unknown` when omitted), points `answer_evidence_path` to those JSON files, and copies imported `citation_urls` joined with `|` (`https://pineleaf.example/product` on `A1` and blank on `A2`). It leaves the review columns blank (`brand_mentioned`, `explicitly_recommended`, `constraints_match`, `official_site_cited`, `third_party_cited`, `correct_fact_slots`, `correct_claims`, `incorrect_claims`, `unverifiable_claims`, and `review_notes`). GEO Evidence does not grade answers automatically, so imported records cannot enter `measure` until a human verifies claims and citations against trusted facts such as [test/fixtures/field-notes/brief.md](../test/fixtures/field-notes/brief.md).
2. [test/fixtures/search/web-reviewed.csv](../test/fixtures/search/web-reviewed.csv) is the manually reviewed equivalent of that two-row consumer web import (`product_surface` set to `web`, `search_mode` set to `auto`, `search_or_ai_triggered` set to `yes` on `A1` and `unknown` on `A2`, with `answer_evidence_path` pointing to `web-answers.json#A1` and `web-answers.json#A2`). Open `reports/web-reviewed.html` to inspect `2/2` brand mentions, `1/1` suitable recommendation, `1/2` official-site citation, `2/2` accurate claims, and `1/2` covered fact slots.
3. [test/fixtures/field-notes/after.csv](../test/fixtures/field-notes/after.csv) is a separate five-row API fixture (`product_surface` set to `api`, `search_mode` set to `off`). Open `reports/api-after.html` to inspect `5/5` brand mentions, `2/3` suitable recommendations, `1/1` incorrect recommendation (`B5`), `3/5` official-site citations, `4/5` accurate claims, and `2/2` covered fact slots.

## Keep surfaces separate

Never pool API rounds and manual web or app observations in one CSV, and never pass a consumer web file as `--baseline` for an API file. Differences in interface, model routing, search behavior, and prompt coverage make cross-surface deltas invalid. Compare before and after only within matching conditions, such as comparing [test/fixtures/field-notes/after.csv](../test/fixtures/field-notes/after.csv) against `--baseline test/fixtures/field-notes/before.csv`, and follow [v0.6](collection.md) when preparing private observations or review plans.
