# CLI and agent guide

[Home](../README.md) · [简体中文](zh-CN/cli.md)

[Task guides](tasks.md) · [Manual recording](manual-recording.md) · [Sitemap checks](sitemaps.md)

## Measure actual answers

Start with the [sample answers](../examples/field-notes/answers.csv) from a fictional notes app. From the repository root with Node.js 22.14+ and npm, run the offline example.

```sh
npm ci
npm run build
node dist/cli.js measure examples/field-notes/after.csv --baseline examples/field-notes/before.csv
```

The app went from 2/5 mentions to 5/5. Suitable recommendations rose from 1/3 to 2/3, but B5 recommended the app for an unsupported operating system. Add `-f html -o results.html` for a local report or `-f json` for structured results. Each rate includes the underlying counts and run IDs.

For your own assessment, copy the [run sheet](../skills/geo-evidence/assets/prompt-runs.csv) into a private directory. Record answers manually or collect them from a trusted endpoint that accepts a model and a single chat message. Replace the sample prompts and model first. Each row sends a request and may incur a charge. Supply a bearer token via `GEO_API_KEY` only if that endpoint requires one.

```sh
# Use a new output directory and set CHAT_ENDPOINT to the full endpoint URL.
node dist/cli.js collect private/plan.csv --endpoint "$CHAT_ENDPOINT" -o private/round-b
# Review the saved answers, then fill in the labels in runs.csv.
node dist/cli.js measure private/round-b/runs.csv --baseline private/round-a/runs.csv
```

The original `collect` command sends the model name and prompt text. Local labels record the test conditions and do not configure search or location. Keep records of API calls separate from consumer product observations. See the [answer measurement workflow](measurement.md) for the CSV fields, interpretation and limits.

## Track several models over time

Preview five prompts across two targets, then open a report from three fictional rounds. Both commands below run offline after the build.

```sh
node dist/cli.js matrix examples/field-notes/plan.csv --targets examples/field-notes/history/targets.json --dry-run
mkdir -p reports
node dist/cli.js trend examples/field-notes/history/2026-11-01.csv examples/field-notes/history/2026-11-08.csv examples/field-notes/history/2026-11-15.csv -f html -o reports/trend.html
```

The first two rounds both have 3 suitable recommendations in 6 eligible answers. Cedar improves from 1/3 to 2/3 while Birch falls from 2/3 to 1/3. Open `reports/trend.html` to inspect each model. A missing round breaks the comparison for that model.

To collect live answers, use your own trusted [target list](../examples/field-notes/history/targets.json). Set each target’s `keyEnv` to a dedicated environment variable name such as `GEO_CEDAR_API_KEY` or omit it for an unauthenticated endpoint. Replace `--dry-run` with `-o private/round-a` only after checking destinations and cost. Review each round before passing its CSV to `trend` in chronological order. Use a distinct `campaign_id` per round. [Detailed workflow](trends.md).

## Check search evidence and review consumer answers

[Provider templates](../examples/search/targets.example.json) cover OpenAI, Gemini, Anthropic, Perplexity, xAI, DeepSeek, Doubao, Kimi, Qwen and Tencent Hunyuan. Select only trusted endpoints, replace placeholder model IDs and set the named environment variables for your account. The implementation is tested with local HTTP fixtures. Availability depends on the endpoint, model and account.

```sh
node dist/cli.js matrix examples/field-notes/plan.csv --targets examples/search/targets.example.json --dry-run
node dist/cli.js probe --targets private/targets.json
```

The preview counts requests. The offline probe validates target settings and key availability. Add `--live` only to send a fixed, potentially billable test prompt to each ready target. For collection, use `matrix` with your private plan and target list. Explicit providers record requested search mode, observed search evidence, retrieved sources, inline citations and available token counts separately. Optional `inputUsdPerMillion` and `outputUsdPerMillion` give a partial estimate excluding tools.

```sh
mkdir -p private
node dist/cli.js import examples/search/web-plan.csv examples/search/web-answers.json -o private/demo-web
node dist/cli.js review-plan private/demo-web examples/field-notes/brief.md -o private/suggestions.csv
```

Both steps run offline. Import manually saved web or app observations separately from API calls. A review plan includes the original answers and your verified facts. Only run it through a trusted model after checking data sharing and fees. Verify suggestions before labeling a copy of the original run sheet. [Full workflow and protocol references](collection.md).

## Audit a page from source

With Node.js 22.14+ and npm, run these commands from the repository root. Replace the example URL with a public page you can audit.

```sh
npm ci
npm run build
node dist/cli.js audit https://example.com/
mkdir -p reports
node dist/cli.js audit https://example.com/ --format json --output reports/before.json
node dist/cli.js audit https://example.com/ --format html --output reports/review.html
```

Each run requests the page, follows redirects and checks `/robots.txt`, `/sitemap.xml` and `/llms.txt` on the final origin. It reads the initial HTML without running page scripts or following content links. A sitemap can live elsewhere. By default `--sitemap-children 0` makes no extra requests. Setting it from 1 to 10 inspects same-origin child files from a `/sitemap.xml` index first, then other same-origin sitemaps declared in `robots.txt`, even when `/sitemap.xml` does not exist. Extra sitemaps share deduplication, count limits, and a combined byte budget without following redirects or nested indexes, and standalone gzip sitemaps (including `.xml.gz`) are supported with size limits on both the file and decompressed content, where exceeding a limit does not indicate server failure. See [Sitemap checks](sitemaps.md). The optional `llms.txt` check cannot establish that a service uses it.

Omit `--output` to pipe the report to another tool. Exit code `0` means the scan completed, even with findings. Code `1` indicates a page or output failure and `2` indicates invalid arguments. Keep reports private because they can contain URLs and page excerpts.

## Check a change or review multiple pages

```sh
# Revisit the same URL after a change
node dist/cli.js audit https://example.com/ -f json -o reports/after.json
node dist/cli.js diff reports/before.json reports/after.json -f html -o reports/change.html

# Supply one URL per line
printf '%s\n' 'https://example.com/' 'https://example.org/' > reports/urls.txt
node dist/cli.js batch reports/urls.txt --concurrency 2 -f json -o reports/batch.json

# Inspect a trusted page with a local Chrome installation
node dist/cli.js render https://example.com/ --wait-ms 1500 -f html -o reports/render.html
```

| Command | How to interpret the result |
|---|---|
| `diff` | Reads two single-page audit files offline. Check warnings first. A different final URL, tool version, schema version or reversed chronology suppresses directional claims. |
| `batch` | Keeps the first occurrence of each URL, ignoring fragments, blank lines and comment lines starting with `#`. Runs 3 page audits at a time by default (1–8). A failed row sets exit code 1 after the report is written. |
| `render` | Compares the document response and DOM during the same navigation. Executes scripts and loads subresources. Waits 1000 ms after DOMContentLoaded by default (0–10000). Use `--browser-path` for a compatible Chromium executable. |

Only `render` needs a browser. The package does not download one. Run `npm test` for fixture tests and set `GEO_TEST_BROWSER_PATH` to a local Chrome executable to include the browser test. See the [retesting guide](retesting.md). To assess actual recommendations, use the [measurement guide](../skills/geo-evidence/references/measurement.md).

## Try the example without a live search

A fictional notes app appeared in **2 of 5** answers before a website edit and **5 of 5** afterward. One new recommendation was wrong. Can you spot it?

Open this folder in an assistant that can read local files. Paste the request below. No site, provider account or API key is needed for the sample data.

> Read skills/geo-evidence/SKILL.md. Use only examples/field-notes/brief.md and examples/field-notes/answers.csv. Without making web requests, compare the two rounds in English. Show counts, cite row IDs, identify any bad recommendation and explain what remains unknown. Do not open the reference report until you finish.

Compare your findings with the [reference report](../examples/field-notes/report.md). The example is synthetic. Its figures illustrate how to evaluate an answer.

## Use it on your own project

1. Point an agent at [SKILL.md](../skills/geo-evidence/SKILL.md) or copy the whole `skills/geo-evidence` folder into your tool’s skills directory. Preserve the folder name and its contents. The structure follows the [Agent Skills specification](https://agentskills.io/specification).
2. Give it your site, target market, audience and the decision you want to support. Start with a read-only audit. Live checks require suitable browsing access.
3. Before editing the site, record questions and answers in a private working folder. Repeat under comparable conditions. The kit includes [blank templates](../skills/geo-evidence/assets) and [metric definitions](../skills/geo-evidence/references/measurement.md).

> Use $geo-evidence to audit our product and pricing pages for desktop users in Japan. Which claims can you verify? Give three prioritized changes, an acceptance check for each, and a baseline question set. Keep the site unchanged.

The skill provides instructions and templates. It does not run a hosted crawler, query paid providers automatically, or establish that an edit caused a sale. Treat client data as private. See [contribution guidelines](../CONTRIBUTING.md).

## License

[MIT](../LICENSE)
