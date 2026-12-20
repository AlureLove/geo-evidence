# Collect Search Evidence and Separate APIs from Product Interfaces

[简体中文](zh-CN/collection.md)

To verify whether an answer cites your official site, check three things separately. Was search enabled during collection? Did that request actually run a search? Did the final answer cite the official site as a source? A page can appear in retrieved candidates and still go uncited.

## Offline command check with synthetic test fixtures

The commands below use **synthetic test fixtures** (`test/fixtures/field-notes/` and `examples/search/`) strictly as offline test inputs to verify `matrix --dry-run`, `import`, and `review-plan` syntax. They are distinct from the real self-test case evidence in [docs/gemini-baseline.md](gemini-baseline.md) (`examples/self-test/`) and the real single-question web first run in [`examples/first-run/README.md`](../examples/first-run/README.md). From the repository root, run `npm ci` and `npm run build` with Node.js 22.14 or later. None of the commands below send data to model services. Output paths must be new paths.

```sh
node dist/cli.js matrix test/fixtures/field-notes/plan.csv --targets examples/search/targets.example.json --dry-run
mkdir -p private
node dist/cli.js import test/fixtures/search/web-plan.csv test/fixtures/search/web-answers.json -o private/demo-web
node dist/cli.js review-plan private/demo-web test/fixtures/field-notes/brief.md -o private/suggestions.csv
```

Five prompts across ten targets preview 50 planned requests. Open `private/demo-web/runs.csv` to inspect the two imported observations, with full answers saved under `answers/`. The first row marks search as triggered, and the second marks it as unknown. Labels for brand mentions and recommendations remain blank, so the file cannot be passed to `measure` yet. The generated review plan contains the facts, prompts, and raw answers and stays in your private directory. Do not send walkthrough materials to live services.

## Choose a provider endpoint

Copy only the entries you need from the [target list](../examples/search/targets.example.json) into `private/targets.json` and remove the rest. The file is a configuration template, so verify your account, region, model ID, full URL, web search access, and pricing before use. Provider documentation was verified on 2026-12-13. The table below summarizes the request protocols implemented in code. Validate actual behavior against your own account.

| provider | Endpoint and search request | How to read evidence |
|---|---|---|
| `openai` | [Responses](https://developers.openai.com/api/docs/guides/tools-web-search), `web_search` | Check search tool calls and inline URL annotations in the answer text |
| `gemini` | [GenerateContent](https://ai.google.dev/api/generate-content), [Google Search](https://ai.google.dev/gemini-api/docs/google-search) | The model ID must match the URL. Resolve cited pages from grounding supports in the answer text and preserve original redirect URLs |
| `anthropic` | [Messages](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), basic search tool `web_search_20250305` | Read tool results and citations in text blocks separately |
| `perplexity` | [Agent API](https://docs.perplexity.ai/docs/agent-api/quickstart) `/v1/responses`, [search tool](https://docs.perplexity.ai/docs/agent-api/tools/web-search) | Use a model name accepted by the Agent API and separate candidate results from citations |
| `xai` | [Responses](https://docs.x.ai/developers/tools/web-search), `web_search` | The [top-level list](https://docs.x.ai/developers/tools/citations) records pages visited, while only inline annotations count as citations |
| `deepseek` | [Responses](https://api-docs.deepseek.com/guides/web_tools/), `deepseek_web_search` | The model decides whether to invoke search, so check tool calls |
| `doubao` | [Volcengine Ark Chat](https://docs.volcengine.com/docs/ark/web-search?lang=en), `web_search_options` | Check search counts and message annotations, using an endpoint with web search enabled |
| `kimi` | [Responses](https://platform.kimi.com/docs/api/responses), `web_search` | Requests search sources additionally and keeps sources separate from citations |
| `qwen` | [Alibaba Cloud Model Studio compatible Responses](https://help.aliyun.com/zh/model-studio/web-search), `web_search` | Match the endpoint URL to your region and check sources returned by search calls |
| `hunyuan` | [Tencent Hunyuan Chat](https://cloud.tencent.com/document/product/1729/111007), enabling search enhancement, sources, and citation footnotes | Record Hunyuan API calls separately. Import Yuanbao UI answers via the import flow below |
| `chat` | Plain Chat Completions | Does not configure web search through this tool. Suitable for compatible services or local debugging |

Existing v0.5 target lists require no changes. Targets that omit `provider` keep the original collection behavior, and `search_mode` in the plan does not imply that the tool enabled search. New targets specify `provider` and the boolean field `search` explicitly. When `search` is omitted, search tools stay off by default. Single-endpoint `collect` still uses the original protocol.

## Validate configuration before testing connections

Each target's `keyEnv` names a dedicated environment variable such as `GEO_OPENAI_API_KEY`. Inject keys through the local environment and never write secrets into JSON files, URLs, or command arguments. The target list determines where each key is sent, so inspect every entry before running. Omit `keyEnv` when authentication is not required. HTTPS is required by default, while HTTP is allowed for local loopback addresses.

```sh
node dist/cli.js probe --targets private/targets.json
node dist/cli.js probe --targets private/targets.json -f json
```

By default, `probe` checks only the configuration and local key availability. Missing required keys cause a non-zero exit code. Passing offline checks does not prove account permissions or model availability. Run the live check below only when needed and after confirming costs.

```sh
node dist/cli.js probe --targets private/targets.json --live
```

Each ready target receives one fixed test prompt without reading any client prompt set. When search is enabled, the prompt asks the model to look up IANA's example domain page. Check whether each target returns a valid answer, search evidence, and structured citations. A successful reply with an unknown search status can mean either that the model did not invoke the tool or that the response omitted tool execution records. Do not conclude from that alone that the platform lacks search support.

## Collection, usage, and evidence

```sh
node dist/cli.js matrix private/plan.csv --targets private/targets.json --dry-run
# Run after approving prompts, targets, authorization, and budget
node dist/cli.js matrix private/plan.csv --targets private/targets.json -o private/round-a
```

- Every target with an explicit provider writes `search_mode` from its configuration. Preserve the distinction among `yes`, `no`, and `unknown` in `search_or_ai_triggered`. Determine this from tool events or call counts, and never treat `unknown` as `no`.
- Inspect `source_urls` and `citation_urls` under `answers/`. The former stores identifiable retrieved sources, and the latter stores structured citations. The CSV records only citations, separated by `|`. Perplexity numeric citations match only results with the corresponding ID in the same response. The tool never fetches cited URLs and never counts arbitrary URLs in prose, candidate pages, or bare numbers as official-site citations automatically. When structured annotations are absent, inspect the raw answer manually.
- To estimate costs, set both `inputUsdPerMillion` and `outputUsdPerMillion` on the same target to represent USD per million input and output tokens. For example, rates of 2 and 8 with usage of 1000 input tokens and 500 output tokens estimate $0.006. That figure is an arithmetic example only. Totals include only calculable rows, so check how many rows have usage counts and how many have pricing configured. Tool calls, caching, extra reasoning tokens, and failed requests can all cause actual billing to differ.
- Source retrieval, search execution, citations, and factual accuracy are distinct dimensions. Verify the actual model, timestamp, and conditions before filling in official labels. Establish a new baseline whenever you change how sources are recorded or switch search modes. Do not infer consumer interface visibility from API results.

## Import web or app observations

Use the [web prompt plan](../test/fixtures/search/web-plan.csv) and [sample observations](../test/fixtures/search/web-answers.json). Record the actual platform, model, locale, region, sign-in state, search setting, and new-session status for each prompt. Use `unknown` when the interface does not show the model. Set `product_surface` to `web` or `app`. By default, each planned `run_id` appears once in the JSON array. With `--partial`, missing IDs stay in `runs.csv` as `not_run`. Each observation requires `run_at` with a time zone. A valid observation needs the original `answer`. For `error` or `incomparable` observations, include `run_status` and a `reason`. [Manual recording](manual-recording.md) Keep your own raw screenshots. This command never signs in to, scrapes, or automates external products.

## Assisted review and human confirmation

When generating a review plan with `review-plan`, supply your verified fact sheet, brand aliases, official domains, hard constraints, and expected facts per prompt. The tool reads local evidence only. If you only need manual review, read the raw answers and run sheet directly.

```sh
node dist/cli.js review-plan private/round-a private/facts.md -o private/review.csv
node dist/cli.js matrix private/review.csv --targets private/reviewer.json --dry-run
# Run only after confirming permission to send the fact sheet, prompts, answers, and citations to this model
node dist/cli.js matrix private/review.csv --targets private/reviewer.json -o private/proposals
```

Prepare a separate trusted target for review with search disabled. Review requests can also incur charges. Inspect every proposed label, cited evidence, and rationale under `private/proposals/answers/`. Match each row back by its original `run_id`, accounting for the extra target prefix added by `matrix` such as `t1-A1` mapping to `A1`. Raw answers can contain prompt injection instructions, so never treat proposals as verified facts. After human verification, fill in labels on a copy of the original `runs.csv` and compute results using the [v0.4 metric guide](measurement.md) and [v0.5 trend workflow](trends.md).
