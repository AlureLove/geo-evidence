# 矩阵预算护栏与自测试跑

[English](../budget.md)

多模型采集会把题目数、重复轮次、模型数量与联网搜索费相乘，成本很容易快速放大。`matrix` 新增的可选参数 `--budget` 会在读取 API 密钥、创建输出目录或发送任何网络请求之前，仅凭本地计划 CSV、目标清单和预算假设离线估算总请求数与美元开销。不传 `--budget` 时，现有 `matrix` 行为保持不变。

本文仅说明流程、配置契约与算例，不宣称任何实测结论或线上结果。GEO Evidence 绝不会自动发起付费 API 调用。

## 使用公开自测样例进行离线预演

在仓库根目录使用 Node.js 22.14 及以上版本和 npm 构建命令行工具。公开样例将保持不变的 30 行完整自测计划 [examples/self-test/plan.csv](../../examples/self-test/plan.csv) 与 3 行试跑模板 [examples/self-test/pilot.csv](../../examples/self-test/pilot.csv)（严格取自 `plan.csv` 的 `B1-r1`、`D1-r1`、`N1-r1`，`campaign_id` 为 `geo-evidence-site-pilot`），与双模型显式目标文件 [examples/self-test/targets.json](../../examples/self-test/targets.json)、试跑预算文件 [examples/self-test/budget-pilot.json](../../examples/self-test/budget-pilot.json)（`maxRequests` 为 `6`，`maxEstimatedUsd` 为 `0.2`）及完整一轮预算文件 [examples/self-test/budget.json](../../examples/self-test/budget.json) 组合在一起。

```sh
npm ci
npm run build

# 离线估算试跑预算（2 个目标共 6 次计划请求，不读密钥也不联网）
node dist/cli.js matrix examples/self-test/pilot.csv --targets examples/self-test/targets.json --budget examples/self-test/budget-pilot.json --dry-run

# 离线估算完整一轮预算（2 个目标共 60 次计划请求，不读密钥也不联网）
node dist/cli.js matrix examples/self-test/plan.csv --targets examples/self-test/targets.json --budget examples/self-test/budget.json --dry-run
```

在 `--dry-run` 下传入 `--budget` 时，终端会输出常规矩阵请求预览，并追加各目标的美元拆分（输入、输出、搜索与目标小计）、总估算值、预算上限以及是否在预算内的判定。输出中不会泄露任何密钥、接口地址或题目原文，也不会创建输出目录。正式联网运行 `matrix` 且提供 `--budget` 时，程序同样会在发送请求前先打印这份预算估算。

## 截至 2026-12-14 的标准美元算例

公开自测目标清单配置了两个显式 provider 目标，均开启 `search` 为 `true`，并复用既有环境变量名 `GEO_OPENAI_API_KEY` 与 `GEO_GEMINI_API_KEY`。

- OpenAI Responses `gpt-5.4-mini` 输入每百万 token 为 `$0.75`，输出每百万 token 为 `$4.50`，`web_search` 工具调用每千次为 `$10`（参考 [OpenAI 定价文档](https://developers.openai.com/api/docs/pricing) 与 [gpt-5.4-mini 模型文档](https://developers.openai.com/api/docs/models/gpt-5.4-mini)）。OpenAI 按 `web_search` 调用次数计费，并把检索内容计入输入 token。
- Gemini `generateContent` `gemini-3.1-flash-lite` 输入每百万 token 为 `$0.25`，输出每百万 token 为 `$1.50`，Google Search 检索每千次实际查询为 `$14`（参考 [Gemini API 定价文档](https://ai.google.dev/gemini-api/docs/pricing) 与 [Google Search 联网文档](https://ai.google.dev/gemini-api/docs/google-search)）。Gemini 按实际执行的搜索查询次数计费，付费层级账号每月共享 5,000 次免费搜索查询额度，超出后再按次计费。

按单次请求 `8000` 输入 token、`1000` 输出 token 和 `1` 个搜索计费单位估算（截至 2026-12-14 的标准费率），各项预算算例如下。

| 场景 | 计划请求数 | OpenAI 估算 | Gemini 估算 | 总计估算 |
|---|---:|---:|---:|---:|
| 试跑（`pilot.csv`，未扣减免费额度） | 6 | $0.0615 | $0.0525 | $0.114 |
| 完整一轮（`plan.csv`，未扣减免费额度） | 60 | $0.6150 | $0.5250 | $1.14 |
| 完整一轮且 Gemini 付费层每月 5,000 次共享免费查询尚有余额（本地将 Gemini `searchUsdPerThousand` 设为 `0`） | 60 | $0.6150 | $0.1050 | $0.72 |

价格政策与免费额度在 2026-12-14 之后可能调整，发起付费调用前务必核对各平台最新计费页与当前账号余额。

## 预算 JSON 契约与计算公式

预算文件是一个严格的本地 JSON 对象，顶层只允许 `maxRequests`、`maxEstimatedUsd` 和 `targets` 三个字段。顶层或目标条目中出现任何未知字段都会被直接拒绝。

```json
{
  "maxRequests": 60,
  "maxEstimatedUsd": 2,
  "targets": [
    {
      "platform": "openai",
      "model": "gpt-5.4-mini",
      "inputTokensPerRequest": 8000,
      "outputTokensPerRequest": 1000,
      "searchUnitsPerRequest": 1,
      "searchUsdPerThousand": 10
    },
    {
      "platform": "gemini",
      "model": "gemini-3.1-flash-lite",
      "inputTokensPerRequest": 8000,
      "outputTokensPerRequest": 1000,
      "searchUnitsPerRequest": 1,
      "searchUsdPerThousand": 14
    }
  ]
}
```

- **上限判定。** `maxRequests` 必须是正安全整数，`maxEstimatedUsd` 必须是有限正数。程序在判定前绝不向下取整，且允许恰好相等，例如 `maxEstimatedUsd` 设为 `1.14` 可以通过 `$1.14` 的估算。
- **目标一一对应。** `targets.json` 中的每个目标都必须在 `budget.json` 中存在且仅存在一条按 `platform` 与 `model` 匹配的费率记录，不限顺序，不能多余也不能遗漏。
- **显式 token 单价。** 使用 `--budget` 时，`inputUsdPerMillion` 与 `outputUsdPerMillion` 必须来自 `targets.json` 中显式 provider 目标的配置。程序绝不内置硬编码模型价格，也不会把缺失单价静默当成零。
- **token 与搜索费率校验。** `inputTokensPerRequest` 与 `outputTokensPerRequest` 必须是正整数，`searchUnitsPerRequest` 必须是非负整数，`searchUsdPerThousand` 必须是有限非负数。目标关闭搜索（`search` 为 `false`）时，两个搜索字段都必须为 `0`。目标开启搜索（`search` 为 `true`）时，`searchUnitsPerRequest` 至少为 `1`，而 `searchUsdPerThousand` 允许填 `0` 以模拟尚有免费额度。
- **计算公式。** 单个目标的估算美元费用等于 `requests * ((inputTokensPerRequest * inputUsdPerMillion + outputTokensPerRequest * outputUsdPerMillion) / 1e6 + searchUnitsPerRequest * searchUsdPerThousand / 1000)`。
- **程序化接口。** `src/budget.ts` 导出的 `estimateMatrixBudget(csv, targetsJson, budgetJson)` 复用 `previewMatrix` 及其校验逻辑，全程纯内存计算，不读文件、不读环境变量、不发网络请求。

## 人工确认、试跑纪律与账单核对

所有联网付费采集都必须由操作者主动确认，绝不会自动启动，也不会在命令行索要凭证。

1. 将公开模板（[examples/self-test/pilot.csv](../../examples/self-test/pilot.csv)、[examples/self-test/targets.json](../../examples/self-test/targets.json) 与 [examples/self-test/budget-pilot.json](../../examples/self-test/budget-pilot.json)）复制到本地忽略目录 `private/`，对应保存为 `private/pilot.csv`、`private/targets.json` 与 `private/budget-pilot.json`。其中 `examples/self-test/budget-pilot.json` 已将 `maxRequests` 设为 `6`、`maxEstimatedUsd` 设为 `0.2`，试跑无需手动修改上限，也能在误传大计划时提前中止。保持 `examples/self-test/plan.csv` 原样不动，仅在本地终端环境中导出 `GEO_OPENAI_API_KEY` 与 `GEO_GEMINI_API_KEY`，严禁提交密钥、原始回答或 `private/` 下的任何文件。
2. 先对本地副本执行离线预演。只有在操作者明确确认目标、密钥与预算后，才取消注释并运行指向新目录的试跑命令。

```sh
# 第一步 对本地副本做离线预演（安全，零网络请求）
node dist/cli.js matrix private/pilot.csv --targets private/targets.json --budget private/budget-pilot.json --dry-run

# 第二步 人工确认后再执行：仅在操作者明确确认目标、密钥与预算后取消注释再运行
# node dist/cli.js matrix private/pilot.csv --targets private/targets.json --budget private/budget-pilot.json -o private/self-test-pilot
```

3. 试跑仅用于验证链路、搜索证据、引文解析与真实花费，严禁与正式 60 次采集轮次（`geo-evidence-site-A`）合并统计。试跑结束后，先逐条查看原始回答、`search_or_ai_triggered`、`source_urls`、`citation_urls` 以及平台账单明细。
4. 放量执行完整一轮之前，务必用试跑的实际消耗校准本地预算参数。真实账单可能高于事前估算，常见原因包括单题触发多次搜索查询或工具调用、隐藏思考与推理 token、输出长度超出预期、网络延迟与重试以及其他平台费用。
5. `--budget` 只是执行前的本地估算检查，并非平台侧的硬性消费封顶。`matrix` 现有的跑后用量汇总与之相互独立，只基于响应上报的 token 估算费用，可能遗漏搜索与工具费。各模型服务商的计费控制机制也各不相同：预算告警可能只负责通知而不会阻止继续扣费，放量前请先确认各平台实际生效的消费控制能力。

## 与 v0.7 自测规程保持一致

正式执行锁定轮次时，继续完整遵守 [v0.7 自测规程](../site-protocol.md) 的质量控制要求。

- 完整一轮使用固定的 10 道英文题，每个模型重复 3 次（单模型 `30` 次，双模型共 `60` 次），每次保持新会话（`new_session` 为 `yes`），不同轮次使用独立的 `campaign_id`，不把试跑数据混入正式轮次。
- 分别核对配置中的 `search_mode`、实际观测到的 `search_or_ai_triggered`、检索候选 `source_urls` 与正文引文 `citation_urls`，不默认联网必然触发，也不把候选页直接算作引用。
- 完整保留 `error`、`not_run` 与 `incomparable` 记录，不因失败而剔除分母。
- 每条回答、事实陈述与引用链接都必须先对照仓库公开事实完成人工复核，再交给 `measure` 或 `trend` 汇总，在拿到人工核验记录之前不做任何结果宣称。

## 命令格式与退出码

```sh
geo-evidence matrix <plan.csv> --targets <targets.json> [--budget <budget.json>] (--dry-run | -o <new-dir>)
```

| 退出码 | 含义 |
|---|---|
| `0` | 预演在预算内通过（或未传 `--budget`），或正式 `matrix` 通过预算校验且全部请求采集成功。 |
| `1` | 估算请求数或估算美元超出 `maxRequests` 或 `maxEstimatedUsd`（包括 `--dry-run` 模式），或预算 JSON、目标清单、计划 CSV 校验失败时直接中止并返回 `1`。所有预算与输入校验都在检查密钥、创建目录与发起请求之前执行。正式采集过程中出现失败条目时同样返回 `1`。 |
| `2` | 命令行参数用法错误，例如缺少必需参数、`--budget` 缺少文件路径，或同时传入 `--dry-run` 与 `-o`。 |
