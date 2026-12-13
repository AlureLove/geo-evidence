# GEO Evidence

**Did AI search start recommending your product to the right people?** Compare answers against verified facts, trace each result to its source, and separate recommendations from sales.

[中文指南](README.zh-CN.md) · [Worked example](examples/field-notes/report.md) · [Agent skill](skills/geo-evidence/SKILL.md)

GEO stands for Generative Engine Optimization. This toolkit helps site owners and developers audit a site, prioritize changes, and review the evidence after launch. The skill and field guides are written in Chinese. You can ask for a report in your language.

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

Each run requests the page, follows redirects and checks `/robots.txt`, `/sitemap.xml` and `/llms.txt` on the final origin. It reads the initial HTML without running page scripts or following content links. A sitemap can live elsewhere. The optional `llms.txt` check cannot establish that a service uses it.

Omit `--output` to pipe the report to another tool. Exit code `0` means the scan completed, even with findings. Code `1` indicates a page or output failure and `2` indicates invalid arguments. Keep reports private because they can contain URLs and page excerpts.

After a change, repeat the JSON command with `reports/after.json` and compare checks by ID. Use the [measurement guide](skills/geo-evidence/references/measurement.md) to investigate changes in actual answers. Run `npm test` to check the CLI against local fixtures. See the [v0.2 plan](docs/v0.2.md) in Chinese.

## Try the example without a live search

A fictional notes app appeared in **2 of 5** answers before a website edit and **5 of 5** afterward. One new recommendation was wrong. Can you spot it?

Open this folder in an assistant that can read local files. Paste the request below. No site, provider account or API key is needed for the sample data.

> Read skills/geo-evidence/SKILL.md. Use only examples/field-notes/brief.md and examples/field-notes/answers.csv. Without making web requests, compare the two rounds in English. Show counts, cite row IDs, identify any bad recommendation and explain what remains unknown. Do not open the reference report until you finish.

Compare your findings with the [reference report](examples/field-notes/report.md). The example is synthetic. Its figures illustrate how to evaluate an answer.

## Use it on your own project

1. Point an agent at [SKILL.md](skills/geo-evidence/SKILL.md) or copy the whole `skills/geo-evidence` folder into your tool’s skills directory. Preserve the folder name and its contents. The structure follows the [Agent Skills specification](https://agentskills.io/specification).
2. Give it your site, target market, audience and the decision you want to support. Start with a read-only audit. Live checks require suitable browsing access.
3. Before editing the site, record questions and answers in a private working folder. Repeat under comparable conditions. The kit includes [blank templates](skills/geo-evidence/assets) and [metric definitions](skills/geo-evidence/references/measurement.md).

> Use $geo-evidence to audit our product and pricing pages for desktop users in Japan. Which claims can you verify? Give three prioritized changes, an acceptance check for each, and a baseline question set. Keep the site unchanged.

The skill provides instructions and templates. It does not run a hosted crawler, query paid providers automatically, or establish that an edit caused a sale. Treat client data as private. See [contribution guidelines](CONTRIBUTING.md).

## License

[MIT](LICENSE)
