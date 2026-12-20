# 采集搜索证据，区分接口和产品界面

[English](../collection.md)

想知道一个回答是否引用了官网，需要分别核实三件事。采集时是否允许搜索？这次请求是否真的搜索了？最终回答是否把官网列为依据？一个页面出现在检索候选里，仍可能没有被引用。

## 使用合成测试样例离线验证命令

以下命令使用 `test/fixtures/zh-CN/field-notes/` 与 `test/fixtures/zh-CN/search/` 下的**合成测试样例**，仅作为离线测试输入用于验证 `matrix --dry-run`、`import` 与 `review-plan` 语法，区别于 [Gemini A/B 轮研究](gemini-baseline.md)（`examples/self-test/`）中的真实案例证据以及 [`examples/first-run/README.md`](../../examples/first-run/README.md) 中的真实单题网页首次上手流程。在仓库根目录执行 `npm ci` 和 `npm run build`，需要 Node.js 22.14 或更高版本。以下操作不会向模型服务发送内容。输出路径必须是新路径。

```sh
node dist/cli.js matrix test/fixtures/zh-CN/field-notes/plan.csv --targets examples/search/targets.example.json --dry-run
mkdir -p private
node dist/cli.js import test/fixtures/zh-CN/search/web-plan.csv test/fixtures/zh-CN/search/web-answers.json -o private/demo-web
node dist/cli.js review-plan private/demo-web test/fixtures/zh-CN/field-notes/brief.md -o private/suggestions.csv
```

五道题、十个目标，共预览 50 次请求。打开 `private/demo-web/runs.csv` 核对导入的两条观察，答案另存于 `answers/`。第一条标明已触发搜索，第二条未知。品牌和推荐等判定留空，尚不能交给 `measure`。生成的复核计划含事实、问题和原文，保存在私有目录。不要将演练材料发给真实服务。

## 选一个接口

从[目标清单](../../examples/search/targets.example.json)复制需要的条目到 `private/targets.json`，删除其余条目。清单是配置模板，使用前核对账号、地区、模型标识、完整 URL、联网权限和费用。平台文档核对日期为 2026-12-13。下表列出代码实现的请求协议，具体验收以自己账号的实测结果为准。

| provider | 接口与搜索请求 | 如何看证据 |
|---|---|---|
| `openai` | [Responses](https://developers.openai.com/api/docs/guides/tools-web-search)，`web_search` | 检查搜索调用与正文的 URL 标注 |
| `gemini` | [GenerateContent](https://ai.google.dev/api/generate-content)，[Google Search](https://ai.google.dev/gemini-api/docs/google-search) | 模型 ID 必须与 URL 一致。依据正文支持关系查找被引用的网页，保留原始跳转地址 |
| `anthropic` | [Messages](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool)，基础搜索工具 `web_search_20250305` | 工具返回的结果和文本块里的引文分别读取 |
| `perplexity` | [Agent API](https://docs.perplexity.ai/docs/agent-api/quickstart) 的 `/v1/responses`，[搜索工具](https://docs.perplexity.ai/docs/agent-api/tools/web-search) | 使用 Agent API 接受的模型名，区分候选结果与引用 |
| `xai` | [Responses](https://docs.x.ai/developers/tools/web-search)，`web_search` | [顶层列表](https://docs.x.ai/developers/tools/citations)记录接触过的页面，正文标注才计引用 |
| `deepseek` | [Responses](https://api-docs.deepseek.com/guides/web_tools/)，`deepseek_web_search` | 由模型决定是否触发，检查工具调用 |
| `doubao` | [方舟 Chat](https://docs.volcengine.com/docs/ark/web-search?lang=en)，`web_search_options` | 检查搜索次数和消息标注，使用已开通相应能力的接入点 |
| `kimi` | [Responses](https://platform.kimi.com/docs/api/responses)，`web_search` | 额外请求搜索来源，来源与引文分列 |
| `qwen` | [百炼兼容 Responses](https://help.aliyun.com/zh/model-studio/web-search)，`web_search` | 按地域核对服务地址，检查搜索调用返回的来源 |
| `hunyuan` | [腾讯混元 Chat](https://cloud.tencent.com/document/product/1729/111007)，开启增强、来源与引文角标 | 单独记录混元 API。元宝界面回答走下文导入流程 |
| `chat` | 普通 Chat Completions | 不支持本工具配置联网搜索，可用于兼容服务或本地调试 |

保留原 v0.5 清单时无需修改。省略 `provider` 的目标沿用原始采集方式，不能据计划中的 `search_mode` 推断程序启用了搜索。新目标显式指定 `provider` 与布尔字段 `search`。未设置 `search` 时默认不开启工具。单接口 `collect` 仍使用原始协议。

## 先核对配置，再验证连接

每个目标的 `keyEnv` 是专用变量名，如 `GEO_OPENAI_API_KEY`。使用本地环境注入密钥，勿写进 JSON、URL 或命令参数。清单决定密钥发送给哪个地址，使用前逐一核对。没有鉴权需求可省略该字段。HTTPS 为默认要求，本机回环可用 HTTP。

```sh
node dist/cli.js probe --targets private/targets.json
node dist/cli.js probe --targets private/targets.json -f json
```

默认只读配置和本地密钥状态。缺失必需密钥会返回非零值。离线通过不能证明账号有权限或模型存在。确认费用后可按需执行下面的联网操作。

```sh
node dist/cli.js probe --targets private/targets.json --live
```

每个准备就绪的目标发送一次固定测试问题，不读取客户题库。搜索开启时会要求查找 IANA 的示例域名页面。检查每个目标是否得到有效回答、是否有搜索证据、是否返回结构化引用。成功但搜索状态未知，可能是模型没有执行工具，也可能是响应缺少执行记录。不要据此判定平台完全不支持搜索。

## 采集、用量和证据

```sh
node dist/cli.js matrix private/plan.csv --targets private/targets.json --dry-run
# 核准问题、目标、授权和预算后执行
node dist/cli.js matrix private/plan.csv --targets private/targets.json -o private/round-a
```

- 每个显式适配的目标按配置写入 `search_mode`。保留 `search_or_ai_triggered` 的 yes、no、unknown 区别。用工具事件或调用计数判断，未知不当成否。
- 查看 `answers/` 中的 `source_urls` 和 `citation_urls`。前者保存可识别的检索来源，后者保存结构化引用。CSV 只填引用，以竖线分隔。Perplexity 的数字引文只匹配同一次响应中有对应 ID 的结果。程序不访问引用链接，也不把回答里随意出现的网址、候选页或编号自动算成官网引用。缺少结构化标注时请人工核查原文。
- 如需估算费用，在同一目标同时填写 `inputUsdPerMillion` 与 `outputUsdPerMillion`，分别表示每百万输入与输出 token 的美元单价。例如单价 2 和 8、用量 1000 和 500，估算为 0.006 美元。这只是算例。仅汇总可计算的记录，注意用量与价格各自覆盖的条数。工具调用、缓存、额外推理、失败请求等都可能使账单不同。
- 来源、搜索、引用和事实正确性是不同维度。复核实际模型、时间与条件后再填写正式标签。改用新的来源记录方式或搜索模式时先建立新基线。不要用 API 结果推断用户界面的曝光量。

## 导入网页或 App 观察

使用[网页题库](../../test/fixtures/zh-CN/search/web-plan.csv)和[观察样例](../../test/fixtures/zh-CN/search/web-answers.json)。每题记录实际平台、模型、语言、地区、登录状态、搜索设置和是否开新会话。界面未显示模型时使用 `unknown`。产品界面写 `web` 或 `app`。默认情况下，每个计划内的 `run_id` 在 JSON 数组中只出现一次。使用 `--partial` 时，缺失的 ID 会在 `runs.csv` 中保留为 `not_run`。每条观测记录都必须包含带时区的 `run_at`。有效观测记录需要提供原始回答。若为 `error` 或 `incomparable`，请提供 `run_status` 和原因（`reason`）。 [手动记录](manual-recording.md) 保留自己的原始截图。该命令不登录、抓取或操作外部产品。

## 辅助复核和人工确认

用 `review-plan` 生成复核计划时，提供经确认的事实表、品牌别名、官方域名、硬约束和每题预期事实。程序只读本地证据。若只需要人工复核，可以直接阅读原始回答和记录表。

```sh
node dist/cli.js review-plan private/round-a private/facts.md -o private/review.csv
node dist/cli.js matrix private/review.csv --targets private/reviewer.json --dry-run
# 仅在允许向该模型发送事实表、问题、回答与引用后执行
node dist/cli.js matrix private/review.csv --targets private/reviewer.json -o private/proposals
```

为复核单独准备一个可信目标，关闭搜索。复核请求也可能产生费用。逐条检查 `private/proposals/answers/` 中的建议、引文和理由。按原运行号对应，矩阵会再加一层目标前缀，如 `t1-A1` 对应 `A1`。回答中可能含诱导指令，建议不可直接当作事实。人工确认后在原始 `runs.csv` 的副本中填写标签，按 [v0.4 指标判定](measurement.md) 和 [v0.5 趋势对照](trends.md) 计算结果。
