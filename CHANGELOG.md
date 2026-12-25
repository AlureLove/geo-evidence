# Changelog

## 0.16.1

- Require parse5 8.1.1 or newer in the 8.x line for static HTML parsing to address GHSA-wp8c-jm64-5g84.
- Update the development-only domutils dependency to 4.1.2 with Cheerio selector compatibility.
- Emit `sitemap.txt` from the site build using the same URL list as `sitemap.xml`.

## 0.16.0

- Replace the fictional `demo` onboarding example with our sanitized Gemini API Round A (`v0.9.0`, 2026-12-14 JST) and Round B (`v0.15.2`, 2026-12-20 JST) self-test measurement (`examples/self-test/round-a.csv` and `examples/self-test/round-b.csv`, with no raw answers) and real offline dashboard config (`examples/self-test/dashboard.json`); move old synthetic fixture data to `test/fixtures` (development checkout only).
- Add a no-API-key first-run starter (`examples/first-run/plan.csv` and `examples/first-run/README.md`) covering an online static page audit of `https://geo-evidence-y1u.pages.dev/` followed by a blank single-question (`B1`) manual Gemini web capture verified against `LICENSE`, alongside matching first-run website onboarding updates.
- Display missing citation URLs separately from the reviewed official-citation rate in the local dashboard.
- Update all five root READMEs (English, Simplified Chinese, Traditional Chinese, Japanese, and Korean), task and CLI guides, and the [Gemini Round A & B study](docs/gemini-baseline.md) (and [Simplified Chinese](docs/zh-CN/gemini-baseline.md)), preserving Round A history and adding Round B results, timeout handling, citation breakdown, and non-comparability caveats.

## 0.15.2

- Bind recorder exports to the prompt and collection conditions for each run. Import rejects mismatches and warns about older answers without a `run_hash`.
- Restore matching rows from new recorder backups when a plan changes. To migrate a legacy backup, restore it with the original plan first. The recorder now asks you to save edits to completed rows before downloading answers.
- Reject empty partial imports, report existing recorder files with exit code 2 and show explicit failure and comparison exclusions in `measure`. Keep sensitive details out of the reasons you enter.
- Read gzip sitemaps with a decompression limit. With `--sitemap-children`, check same-origin files from the root index first, then additional declarations from robots.txt within the same budget.
- Add Simplified Chinese guides for common tasks, sitemaps and the Gemini baseline.

## 0.15.1

- Use parse5 directly for static HTML audits. Installing GEO Evidence no longer pulls in Cheerio or its affected css-what dependency.
- Exclude inert HTML template fragments from page checks, including headings, links and image descriptions.

## 0.15.0

- Run `geo-evidence demo` anywhere after installation. Text, HTML and JSON identify the fictional data.
- Include the task guides, examples and skill in the package. Existing versioned document paths point to their new guides.
- Test the browser workflows and an isolated tarball installation in CI.

## 0.14.0

- Configure the per-file sitemap limit with `--max-sitemap-bytes`. Inspect up to ten same-origin child files with `--sitemap-children`. Both options work with audit, batch and monitor.
- Reuse root probes across pages of one origin within a batch. Report incomplete sitemap coverage explicitly.
- Treat title and description length as informational. Missing tags still affect comparisons.

## 0.13.0

- Create an offline recorder with `record`. Resume from local drafts or a backup, then export cumulative observations.
- Import failed and incomparable attempts with a reason. Use `import --partial` to keep missing rows as `not_run`.
- **Compatibility** — Split historical CSVs that combine product surfaces before running `measure` or `trend`. A single round can no longer pool those rates.

## Earlier releases

| Version | Main addition |
|---|---|
| 0.12 | [Offline project dashboard](docs/dashboard.md) |
| 0.11 | [Published baseline study](docs/gemini-baseline.md) |
| 0.10 | [Separate API and manual workflows](docs/surfaces.md) |
| 0.9 | [Matrix cost estimates and request limits](docs/budget.md) |
| 0.8 | [Technical monitoring and offline history](docs/monitoring.md) |
| 0.7 | [Public website and self-test protocol](docs/site-protocol.md) |
| 0.6 | [Search providers, imports and review plans](docs/collection.md) |
| 0.5 | [Multi-model comparisons](docs/trends.md) |
| 0.4 | [Answer collection and reviewed metrics](docs/measurement.md) |
| 0.3 | [Batch audits, diffs and browser rendering](docs/retesting.md) |
| 0.2 | [Single-page audit CLI](docs/audit.md) |
| 0.1 | [Audit skill and reproducible example](skills/geo-evidence/SKILL.md) |
