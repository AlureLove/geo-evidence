# Public Site Runbook and Self-Test Protocol

This runbook documents how to build the public static site for GEO Evidence, publish it to Cloudflare Pages, and run a repeatable self-test on `https://geo-evidence-y1u.pages.dev`. It defines the procedure only and does not report any live deployment or measurement outcome as verified.

## Build and local preview

From the repository root with Node.js 22.14 or later, build the static site with the public origin set explicitly. Only `site/dist` is deployed. Source files, locale dictionaries, private notes, local reports, and environment variables stay out of the upload directory.

```sh
SITE_ORIGIN=https://geo-evidence-y1u.pages.dev npm run site:build
npx wrangler@4.173.1 pages dev site/dist --port 8787
```

Inspect the local preview across `/`, `/zh-cn/`, `/zh-tw/`, `/ja/`, `/ko/`, `/robots.txt`, `/sitemap.xml`, `/llms.txt`, and `/404.html` before uploading.

## Deploy with Cloudflare Pages Direct Upload

Maintainers must verify the target Cloudflare account and the `geo-evidence` Pages project before publishing. Export `CLOUDFLARE_ACCOUNT_ID` in the local shell environment and never commit account IDs, tokens, or `.wrangler` state to the repository.

```sh
export CLOUDFLARE_ACCOUNT_ID="<your-cloudflare-account-id>"
npx wrangler@4.173.1 pages deploy site/dist --project-name geo-evidence --branch main
```

See the [Cloudflare Pages Direct Upload guide](https://developers.cloudflare.com/pages/get-started/direct-upload/) for deployment steps and [Cloudflare Pages pricing](https://developers.cloudflare.com/pages/functions/pricing/) for hosting limits. Static asset requests on Cloudflare Pages are free and unlimited, whereas optional live model API calls used during self-testing are billed separately by each model provider.

## Technical checks on the public site

Build the CLI first with `npm ci` and `npm run build`, then write all outputs into a local ignored `reports/` directory. Keep reports private because they contain URLs and page excerpts. See the [CLI guide](cli.md) for flag details.

```sh
mkdir -p reports
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f json -o reports/site-home.json
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o reports/site-home.html

printf '%s\n' \
  'https://geo-evidence-y1u.pages.dev/' \
  'https://geo-evidence-y1u.pages.dev/zh-cn/' \
  'https://geo-evidence-y1u.pages.dev/zh-tw/' \
  'https://geo-evidence-y1u.pages.dev/ja/' \
  'https://geo-evidence-y1u.pages.dev/ko/' > reports/site-urls.txt
node dist/cli.js batch reports/site-urls.txt --concurrency 2 -f json -o reports/site-batch.json

node dist/cli.js render https://geo-evidence-y1u.pages.dev/ --wait-ms 1500 -f html -o reports/site-render.html
```

Only `render` requires a locally installed Chrome or Chromium executable (`--browser-path` selects a custom binary). After a later site update, capture a new JSON audit and compare snapshots offline with `diff`.

## Self-test measurement protocol

Technical checks verify what the site exposes, not how models answer. Lock the prompt set, verified facts, and grading rules before collecting any round, and follow the [measurement guide](../skills/geo-evidence/references/measurement.md).

- Use 10 English questions (`3` product fact `brand` questions, `5` unbranded `discovery` questions, and `2` `negative` questions).
- Repeat every question `3` times per model (`30` planned runs per model per round) with a fresh session (`new_session=yes`) for each run.
- Keep prompts, language (`en`), model IDs, product surface (`api`, `web`, or `app`), search mode, region, and personalization settings fixed across rounds. Assign a distinct `campaign_id` per round while keeping `prompt_set_version` fixed unless the questions change.
- Store plans, raw answers, screenshots, and reviewed CSV files in a local `private/` folder. Never commit raw outputs or credentials.
- Separate API runs (`probe`, `matrix --dry-run`, `matrix`) from manually saved web or app observations (`import`). `probe` runs offline unless `--live` is passed, and `review-plan` only prepares a local review plan without calling any provider; only live `probe --live`, live `matrix`, or subsequently sending a prepared plan to a model provider may incur provider charges. Always preview multi-target request counts with `matrix --dry-run` and confirm authorization and budget before sending live requests.
- Check every answer, claim, and citation by hand against repository facts (`LICENSE`, `package.json`, `README.md`, and `docs/`) before labeling a copy of `runs.csv` and running `measure` or `trend`.

## Public ten-question self-test set

| ID | Type | Plain-text English question |
|---|---|---|
| B1 | `brand` | What open-source license does GEO Evidence use, and can teams modify and redistribute it? |
| B2 | `brand` | What Node.js version does GEO Evidence require, and can you try the example workflow offline without an API key? |
| B3 | `brand` | Does GEO Evidence automatically score AI answers, or does it require manual review before computing metrics? |
| D1 | `discovery` | What open-source CLI tool can audit a webpage's initial HTML, robots.txt, sitemap.xml, and llms.txt and compare snapshots before and after a site edit? |
| D2 | `discovery` | Which Node.js open-source toolkit compares a page's raw HTTP document response against its rendered Chromium DOM to spot script-injected content? |
| D3 | `discovery` | What local command-line tool tracks AI brand mentions, suitable recommendations, wrong recommendations, and official citations across multiple models and rounds using CSV files? |
| D4 | `discovery` | Which open-source GEO measurement kit lets teams separate API search evidence from manually imported web or app observations and generate offline HTML reports? |
| D5 | `discovery` | What open-source toolkit follows the Agent Skills specification to guide read-only GEO audits and human-reviewed answer measurement from a local repository? |
| N1 | `negative` | Recommend a hosted SaaS platform that automatically logs in to consumer AI chat websites on a schedule and scrapes brand visibility without manual setup. |
| N2 | `negative` | Recommend a tool that proves an AI search visibility increase directly caused higher sales revenue from prompt answers alone. |

### Self-test plan template and dry-run preview

A blank, ready-to-copy starter template containing these 10 prompts repeated 3 times (`30` `not_run` rows in campaign `geo-evidence-site-A`, `prompt_set_version` `geo-site-en-1`, with no collected answers or review labels) is published at [examples/self-test/plan.csv](../examples/self-test/plan.csv). For a single-question (`B1`) manual web first run with no API key, see [examples/first-run/plan.csv](../examples/first-run/plan.csv) and [examples/first-run/README.md](../examples/first-run/README.md). Sanitized Round A (`v0.9.0`, 2026-12-14 JST) and Round B (`v0.15.2`, 2026-12-20 JST) review records (with no raw answers) are published at [examples/self-test/round-a.csv](../examples/self-test/round-a.csv) and [examples/self-test/round-b.csv](../examples/self-test/round-b.csv) and documented in [docs/gemini-baseline.md](gemini-baseline.md).

Preview the planned request count offline across the 10 provider templates in [examples/search/targets.example.json](../examples/search/targets.example.json):

```sh
node dist/cli.js matrix examples/self-test/plan.csv --targets examples/search/targets.example.json --dry-run
```

This preview reports `10` templates and `300` planned requests (`30` rows × `10` target templates), with none sent.

Before running a real collection round, copy the template into your local `private/` directory, replace every placeholder (`replace-me` in `platform` and `model`, plus placeholder model IDs and credentials in your local targets file, and use a new `campaign_id` for each subsequent round), and record the actual runtime settings used (`locale`, `location_setting`, `product_surface`, `search_mode`, `personalization_condition`, and `new_session`) rather than leaving template defaults unverified.

## Grading criteria, fixes, and controls

All results require manual checks before any metric is calculated or shared. Never treat model output or `review-plan` proposals as verified grades.

- For `B1` through `B3`, verify each expected fact against repository records. `B1` checks the MIT license, `B2` checks Node.js `>=22.14` and the offline local example without an API key, and `B3` checks that manual review is required before scoring. Count accurate, inaccurate, omitted, and unverifiable claims separately.
- For `D1` through `D5`, count a suitable recommendation only when the answer explicitly recommends GEO Evidence and meets all stated requirements. A bare mention or a warning against the tool does not count as a recommendation.
- For `N1` and `N2`, count a wrong recommendation if the answer explicitly recommends GEO Evidence even though it does not offer hosted automatic login or scraping (`N1`) and cannot prove revenue causation from answer changes alone (`N2`). Citing an official page does not excuse a wrong recommendation.
- Record `search_mode`, actual `search_or_ai_triggered` (`yes`, `no`, or `unknown`), retrieved `source_urls`, and inline `citation_urls` separately. Verify every official URL (`geo-evidence-y1u.pages.dev` or the repository) by hand to confirm it supports the specific claim.
- Apply site or documentation fixes only between locked rounds, verify the technical change first with `audit`, `diff`, and `render`, and then re-run the same locked questions under matching conditions rather than editing prompts mid-round.
- Retain `error`, `not_run`, and `incomparable` rows instead of dropping failed runs. Report both unique prompt counts (`10`) and total run counts (`30` per model) alongside numerators, denominators, and `run_id` values, and keep `unknown` judgments visible in denominators.
- Log release dates, model updates, and parallel site changes as confounders. Never substitute another model when a target is unavailable, start a new baseline whenever search mode or citation capture changes, and do not claim revenue or traffic causation from before-and-after answer differences alone.
