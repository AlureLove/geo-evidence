# Post-Change Retesting and Batch Audits

[简体中文](zh-CN/retesting.md)

When maintaining a site, select the pages that affect the business and record evidence before editing. After shipping changes, compare the same batch of URLs to separate real changes, fetch failures, and items that need manual verification.

## Delivery Order and Acceptance

| Scenario | Deliverable | Acceptance criteria |
|---|---|---|
| Single-page retest | `diff before.json after.json` reads two single-page audit reports offline | Align by check ID while ignoring report duration, timestamps, and object key order. Preserve evidence changes even when status stays the same. Return an error on malformed input. |
| Batch gap check | `batch urls.txt --concurrency 3` runs single-page audits from a URL list | Cap concurrency, deduplicate entries, and preserve input order. Invalid URLs, timeouts, or single-page failures must not drop the remaining results. |
| Rendered comparison | `render <url> --wait-ms 1000` compares the document response and live DOM in one browser navigation | Script-injected headings and links map to specific checks. Record browser version, wait condition, and landing URL, and flag URL changes. |
| Cross-version and distribution | Keep the `audit` command, all 16 checks, and the original single-page schema | Confirm v0.2 files remain readable, offline reports escape webpage input, the installed package runs in a clean directory, and regular audits work without a browser installed. |

## Usage

Run the examples below from the built repository root. Replace the sample URLs with addresses you are authorized to inspect, and use new output filenames to preserve baselines.

```sh
mkdir -p reports
node dist/cli.js audit https://example.com/ -f json -o reports/before.json
# Capture a second report after deploying page changes
node dist/cli.js audit https://example.com/ -f json -o reports/after.json
node dist/cli.js diff reports/before.json reports/after.json -f html -o reports/change.html
printf '%s\n' 'https://example.com/' 'https://example.org/' > reports/urls.txt
node dist/cli.js batch reports/urls.txt --concurrency 2 -f json -o reports/batch.json
node dist/cli.js render https://example.com/ --wait-ms 1500 -f html -o reports/render.html
```

### How to Read Differences

- `diff` accepts only two `audit --format json` results. Check `warnings` and `comparable` first. When the final URL, tool version, or report schema version differs, or timestamps are reversed, changes are kept while improvement and regression judgments are withheld.
- Directional judgment across `fail → warn → pass` applies only when reports are comparable. Inspect the underlying evidence for `info` checks and for added or removed checks. Removing an access restriction and failing to fetch crawl rules can both make an existing restriction disappear, yet they mean different things.
- `batch` takes one HTTP(S) URL per line. It skips blank lines and comments starting with `#`, drops URL fragments, and preserves query parameters. Concurrency controls how many pages run at once, defaulting to 3 with a valid range of 1 to 8. Within a batch, pages on the same final origin can reuse cached responses for `robots.txt`, `sitemap.xml`, and `llms.txt`. Each URL is still evaluated separately. Successful entries contain a standalone `report` object that you can extract by URL for later comparisons.
- `render` uses a locally installed Chrome browser, or a compatible Chromium executable specified via `--browser-path`. Because the page runs scripts and requests subresources, use it only on trusted pages. By default it waits 1000 ms after `DOMContentLoaded`, with an allowed range of 0 to 10000. It compares 12 page checks and skips the three root site files. When page content keeps changing, record the comparison conditions and verify manually.

## Acceptance Boundaries

All four commands support `--format text|json|html` and `--output`. A completed audit exits with 0 even when the report contains failed checks. Invalid arguments exit with 2, while errors reading reports, fetching pages, launching the browser, or writing output exit with 1. When a batch run contains failed rows, it writes the full output first and then exits with 1.

Reports can contain file paths, contact details, and page excerpts, so review them before sharing externally. Keep URLs, locale, versions, and wait conditions comparable, verify key facts on the page first, and then evaluate recommendation outcomes using the [measurement guide](../skills/geo-evidence/references/measurement.md). This version does not query models automatically, crawl links across a site, or predict traffic or sales from technical results.
