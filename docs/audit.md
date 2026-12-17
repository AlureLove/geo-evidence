# Single-Page Static Audit CLI

[简体中文](zh-CN/audit.md)

To inspect child sitemaps on the same origin, use `--sitemap-children` (0 to 10, default 0). The default per-file limit is 2 MiB. Adjust it with `--max-sitemap-bytes`. An oversized file leaves coverage unknown. Title and description length hints alone never count as regressions. [Sitemap checks](sitemaps.md)

Give the CLI a public webpage URL to get a report you can review check by check. Developers can re-run it before and after a site update, or hand the report to the existing skill to prioritize fixes against business facts.

## Delivery Order

| Stage | Scope | Acceptance criteria |
|---|---|---|
| 1 · Fetch | Fetch the target page, follow redirects, and record the final URL, status code, and content type. Check `robots.txt`, `sitemap.xml`, and `llms.txt` at the final origin root. | Enforce request timeouts and response size limits. Failure on any single auxiliary request must still produce the rest of the report. |
| 2 · Evaluate | Extract body text, title, description, H1, language, canonical URL, language alternates, image alt text, links, share tags, and JSON-LD from the initial HTML. Read indexing directives and crawler rules for the target path. | Every check traces to a stable ID, observed value, verdict, and recommendation. Distinguish missing data, request failure, and not applicable. |
| 3 · Output | Provide terminal text, schema-versioned JSON, and offline HTML, with an option to write to a file. | Standard output can be piped. Audited page content in HTML is rendered only as data. |
| 4 · Verify | Reproduce normal pages, empty-shell pages, redirects, and failure paths with local HTTP fixtures, then verify the packaged command entry point. | Clean install, build, and tests pass, documented commands are reproducible, and published packages exclude local reports and client data. |

## How to Read the Report

Start with the [commands in README](../README.md). Terminal text works well for quick troubleshooting, HTML for offline evidence review, and JSON for saving baselines. Check `target.finalUrl` first. If the request redirected to a login page or region selector, the report describes that landing page.

| Question | Checks to inspect |
|---|---|
| Is the content users need in the initial response? | `static-visible-text`, `heading-h1`, `image-alt`, `visible-links` |
| How does the page describe itself? | `page-title`, `meta-description`, `open-graph`, `json-ld` |
| Are the canonical URL and language versions clear? | `canonical-url`, `html-lang`, `hreflang-alternates` |
| What restricts crawling and indexing separately? | `robots-txt`, `crawler-access`, `robots-noindex` |
| Which discovery entry points exist at the root path? | `sitemap-xml`, `llms-txt` |

For example, `crawler-access` can allow Googlebot while `robots-noindex` finds `noindex` in the response headers. Both can be true at once. Confirm whether the page should be publicly indexed before changing anything, and keep intentional access restrictions.

Default limits for the main page request are 10 seconds, 5 MiB, and 10 redirects. The three auxiliary files are fetched in parallel, each capped at 5 seconds, 2 MiB, and 5 redirects. For an oversized sitemap, the report shows `size-limit`. If the sitemap is hosted at another path, check it separately. Run the CLI locally only against trusted URLs, and avoid accepting arbitrary user-supplied URLs directly in a public service.

## Independent Acceptance Cases

| Scenario | Expected result |
|---|---|
| Normal page with arrays and nested JSON-LD | Extract entity types. Another malformed JSON-LD block must not hide valid results. |
| Large amount of copy inside scripts with empty initial body text | Report missing body text in the initial HTML and suggest checking rendered output. Do not declare that search engines cannot read the page. |
| Page redirects to another port or domain | Evaluate crawler access against the final origin and path, keeping both original and final URLs in the report. |
| `robots.txt` returns 404, or a crawler is blocked only on a specific path | A missing file does not mean the whole site is blocked. Evaluate each crawler and path separately. |
| All three auxiliary URLs return homepage HTML with status 200 | Do not report fallback pages as valid files. A missing optional `llms.txt` is not a critical error. |
| HTTP header or HTML declares `noindex` | State the directive source and scope. Do not claim indexing status has been confirmed. |
| Title contains executable tags, or the report output directory is not writable | Exported HTML must not execute page input. Write failures return a clear failure status. |
| Invalid CLI arguments, main page fetch failure, or completed audit with findings | Exit codes are 2, 1, and 0 respectively. Error messages must not corrupt successful JSON output. |

## Basis for Later Releases

This version inspects a single page's initial response and three conventional root paths. Full-site crawling, post-JavaScript browser comparisons, live model testing, scheduled runs, historical trends, and commercial attribution each require separate data and validation. Gather real misjudgment examples first before deciding whether to add rendered comparison or batch auditing next.

v0.2 does not output a composite score predicting recommendation rates. Re-run the same URL with the same check version to track technical changes, and evaluate actual answers separately using the [measurement guide](../skills/geo-evidence/references/measurement.md).
