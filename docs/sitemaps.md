# Check sitemap coverage

Run these commands from a built checkout. Replace the example URL with a public page you can audit.

```sh
node dist/cli.js audit https://example.org/product
node dist/cli.js audit https://example.org/product --max-sitemap-bytes 8388608 --sitemap-children 3 -f json
```

The first command checks the final origin's `/sitemap.xml`. An index is checked for child references only. The second command allows up to 8 MiB per sitemap and checks up to three distinct child files.

Both options work with `audit`, `batch` and `monitor`. Use the same settings across snapshots. Library callers can pass `maxSitemapBytes` and `sitemapChildren` to `auditUrl` or as an options object after the concurrency argument to `auditBatch` and `captureMonitor`.

| Result | Interpretation |
|---|---|
| `size-limit` | The response exceeded the local reading limit. Check the size, then raise the limit if appropriate. This result does not establish server failure. |
| `listed` | A checked child lists the audited URL. This says nothing about search indexing. |
| `not-listed` | All distinct child files were inspected and none listed the URL. |
| `unknown` | Some files could not be checked and no match was found. Inspect the individual findings before changing the site. |

The CLI defaults to 2 MiB per sitemap and accepts up to 52,428,800 bytes. This setting does not change the HTML, robots.txt or llms.txt limits. See [Google's sitemap guidelines](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) for search engine limits.

Child inspection defaults to zero. Set a count from 1 to 10 to inspect one level on the final page origin. The combined child budget is four times the per-file limit. Streaming reads stop on the first chunk that crosses a limit. Redirects, credentials, cross-origin files, nested indexes and standalone gzip files are excluded from full coverage. The audit never follows page links in a URL set.

Within one batch, targets on the same final origin reuse recent root probes and child results. Robots permissions and sitemap membership are evaluated for each target. Later batches start fresh.

## Metadata and comparisons

Length ranges for titles and descriptions are informational. Display width varies with the writing system and device. A change in length alone does not trigger a regression. Missing, empty and duplicate tags still have separate checks.
