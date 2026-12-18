# Check sitemap coverage

[简体中文](zh-CN/sitemaps.md) · [Task guides](tasks.md)

Run these commands from a built checkout. Replace the example URL with a public page you can audit.

```sh
node dist/cli.js audit https://example.org/product
node dist/cli.js audit https://example.org/product --max-sitemap-bytes 8388608 --sitemap-children 3 -f json
```

The first command checks the final origin's `/sitemap.xml` with `--sitemap-children 0`, making no extra sitemap requests. The second command allows up to 8 MiB per sitemap and inspects up to three distinct extra same-origin sitemaps, checking `/sitemap.xml` index children first and then other same-origin sitemaps declared in `robots.txt`. Standalone gzip sitemaps, including `.xml.gz`, are supported.

Both options work with `audit`, `batch` and `monitor`. Use the same settings across snapshots. Library callers can pass `maxSitemapBytes` and `sitemapChildren` to `auditUrl` or as an options object after the concurrency argument to `auditBatch` and `captureMonitor`.

| Result | Interpretation |
|---|---|
| `size-limit` | The downloaded file or decompressed content exceeded the local reading limit. Check the size, then raise the limit if appropriate. This result does not establish server failure. |
| `listed` | A checked sitemap file lists the audited URL. This says nothing about search indexing. |
| `not-listed` | All distinct eligible sitemap files were inspected and none listed the URL. |
| `unknown` | Some files could not be checked and no match was found. Inspect the individual findings before changing the site. |

The CLI defaults to 2 MiB per sitemap and accepts up to 52,428,800 bytes. Size limits apply to both the downloaded file and decompressed content, and exceeding a limit does not establish server failure. This setting does not change the HTML, robots.txt or llms.txt limits. See [Google's sitemap guidelines](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) for search engine limits.

Extra sitemap inspection defaults to `--sitemap-children 0`, which makes no extra requests. Set a count from 1 to 10 to inspect one level on the final page origin, checking same-origin child files listed in a `/sitemap.xml` index first and then other same-origin sitemaps declared in the same-origin `robots.txt`, including when `/sitemap.xml` does not exist. Index children and `robots.txt` sitemaps share deduplication, the file count limit, and the combined byte budget of four times the per-file limit. Standalone gzip sitemaps, including `.xml.gz`, are supported with size limits on both the compressed file and decompressed content. Streaming reads stop on the first chunk that crosses a limit. Redirects and nested indexes are not followed for extra sitemaps, and redirects, credentials, cross-origin files, and nested indexes remain excluded from full coverage. The audit never follows page links in a URL set.

Within one batch, targets on the same final origin reuse recent root probes and extra sitemap results. Robots permissions and sitemap membership are evaluated for each target. Later batches start fresh.

## Metadata and comparisons

Length ranges for titles and descriptions are informational. Display width varies with the writing system and device. A change in length alone does not trigger a regression. Missing, empty and duplicate tags still have separate checks.
