# 命令行与技能使用指南

[首页](../../README.zh-CN.md) · [English](../cli.md)

[任务指南](tasks.md) · [首次上手（英文）](../../examples/first-run/README.md) · [手动记录](manual-recording.md) · [站点地图检查](sitemaps.md)

## 首次上手与真实案例演示（无需 API 密钥）

请使用 Node.js 22.14 或更高版本与 npm。可直接使用已安装的 `geo-evidence` 命令，或从源码目录构建后运行（`npm ci`、`npm run build`，再执行 `node dist/cli.js`）。

### 1. 首次上手：审计公开页面并手动记录一条网页回答

```sh
# 审计 GEO Evidence 公开官网（检查初始静态 HTML、robots.txt、sitemap.xml、llms.txt，不能证明搜索已收录）
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html

# 在已构建的源码目录，用单题空白网页计划 B1 生成离线记录器
npm ci
npm run build
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

在本地打开 `first-question.html`，到 Gemini 网页端新开会话提出 `B1`（取自 [`examples/self-test/plan.csv`](../../examples/self-test/plan.csv)），粘贴真实回答与引用链接，并对照 [`LICENSE`](../../LICENSE) 人工核验事实（MIT 许可证，允许在保留版权与许可声明的前提下修改和再分发）。不含任何预填结果。随后在自己的公开网址与问题上重复上述两步，详见[首次上手指南（英文）](../../examples/first-run/README.md)。

### 2. 真实案例离线演示（A 轮与 B 轮）

与首次上手分开，`demo` 直接统计我们在 Gemini API 上完成的两轮脱敏标注记录（[`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv) 与 [`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)），不含原始回答，也无需 API 密钥：

```sh
geo-evidence demo -f html -o case.html
# 或从已构建的源码目录运行：
node dist/cli.js demo -f html -o case.html
```

A 轮（`v0.9.0`，2026-12-14 JST）取得 `30/30` 有效回答（品牌识别 `0/9`、有效推荐 `0/15`、官方引用 `0/30`）；B 轮（`v0.15.2`，2026-12-20 JST）取得 `27/30` 有效回答，3 次发现题超时按 `error` 保留（品牌识别 `3/9` 且仅命中 `B2`、有效推荐 `8/12`、准确提及 `11/27`、官方引用 `12/27`、事实覆盖 `6/15`、负向对照错误推荐 `0/6`）。残缺样本不可直接对比，不提供差值或因果结论。详见 [Gemini A/B 轮研究](gemini-baseline.md)，也可离线生成配套本地仪表盘：

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

## 采集并统计自己的回答

将[空白记录表](../../skills/geo-evidence/assets/prompt-runs.csv)复制到私有目录。网页或应用观测可用 `record` 与 `import` 手动录入；API 回答也可用 `collect` 请求指定的兼容接口。先准备自己的问题、模型名和完整接口地址。每行发起一次请求，可能产生费用。若需要鉴权，通过环境变量 `GEO_API_KEY` 提供令牌。

```sh
node dist/cli.js collect private/plan.csv --endpoint "$CHAT_ENDPOINT" -o private/round-b
# 人工核对原始回答，在 runs.csv 副本中填写判定后再比较
node dist/cli.js measure private/round-b/reviewed.csv --baseline private/round-a/reviewed.csv -f html -o reports/results.html
```

详见[效果评估与验收标准](measurement.md)。调用 `collect`、实采 `matrix` 或 `probe --live` 时会发送问题。CSV 的地域和搜索条件仅供记录，API 的观测结果不能代表其他产品界面。

## 跟踪多个模型的变化

以下命令使用 `test/fixtures/zh-CN/field-notes/` 下的**合成测试样例**（用于验证 `matrix --dry-run` 与多轮 `trend` 计算逻辑的测试输入，区别于 `examples/self-test/` 中的真实自测案例）。完成构建后均可离线运行。

```sh
node dist/cli.js matrix test/fixtures/zh-CN/field-notes/plan.csv --targets test/fixtures/zh-CN/field-notes/history/targets.json --dry-run
mkdir -p reports
node dist/cli.js trend test/fixtures/zh-CN/field-notes/history/2026-11-01.csv test/fixtures/zh-CN/field-notes/history/2026-11-08.csv test/fixtures/zh-CN/field-notes/history/2026-11-15.csv -f html -o reports/trend.html
```

在这份合成测试样例中，前两轮总体有效推荐均为 3/6，但 cedar 从 1/3 升到 2/3，birch 从 2/3 降到 1/3。逐个模型查看才能发现这两种变化。某个模型缺测时，报告保留空位，不跨轮计算变化。

实际采集前，请替换示例中的地址和模型，核对每个目标的密钥变量及请求费用。完整步骤见[多模型采集与趋势报告](trends.md)。

## 核对搜索证据与消费端回答

[十个服务的配置模板](../../examples/search/targets.example.json)覆盖 OpenAI、Gemini、Anthropic、Perplexity、xAI、DeepSeek、豆包、Kimi、通义千问和腾讯混元。按实际账户替换地址和模型标识，只保留授权目标。协议经过本地模拟验收，真实账号权限需要单独验证。

```sh
node dist/cli.js matrix examples/self-test/plan.csv --targets examples/search/targets.example.json --dry-run
node dist/cli.js probe --targets private/targets.json
```

`probe` 默认离线检查清单与密钥状态。加 `--live` 才会向每个就绪目标发送一次可能计费的测试问题。实采时分开记录搜索意图、触发证据、检索来源和正文引用，并可按自行填写的 token 单价估算费用。网页与 App 的手工观测用 `import` 导入，`review-plan` 在本地生成待复核计划，正式评分须经人工确认。详见[搜索证据采集与操作指南](collection.md)。

## 从源码运行单页审计

准备 Node.js 22.14 或更高版本和 npm，在仓库根目录运行以下命令。把网址换成你有权检查的公开页面。

```sh
npm ci
npm run build
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/
mkdir -p reports
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ --format json --output reports/before.json
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ --format html --output reports/review.html
```

每次命令都会重新请求网页，跟随跳转，并在最终站点检查 `/robots.txt`、`/sitemap.xml` 和 `/llms.txt`。工具读取初始 HTML，不执行页面脚本，也不沿正文链接爬站。站点地图可能位于其他路径。默认 `--sitemap-children 0` 不产生额外请求。将其设为 1 到 10 时，会优先检查 `/sitemap.xml` 索引列出的同源子文件，再检查同源 `robots.txt` 声明的其他同源站点地图，即使根 `/sitemap.xml` 不存在也同样适用。额外站点地图共享去重、数量上限和总字节预算，不跟随重定向或嵌套索引，同时支持包括 `.xml.gz` 在内的独立 gzip 站点地图，并对下载文件与解压内容均限制大小，超限不判为服务器故障。详见[站点地图检查](sitemaps.md)。即使可选的 `llms.txt` 存在，也无法据此确认平台会使用它。

省略 `--output` 可将报告送入管道。退出码 `0` 表示审计完成，报告仍可能包含问题。退出码 `1` 表示主页面请求、内容类型或写入失败，`2` 表示参数有误。报告可能包含网址和网页片段，请保存在私有目录。

## 复测改版、批量检查与渲染对照

```sh
# 改版后，重新采集同一网址并对比
node dist/cli.js audit https://example.com/ -f json -o reports/after.json
node dist/cli.js diff reports/before.json reports/after.json -f html -o reports/change.html

# 每行一个网址
printf '%s\n' 'https://example.com/' 'https://example.org/' > reports/urls.txt
node dist/cli.js batch reports/urls.txt --concurrency 2 -f json -o reports/batch.json

# 用本机 Chrome 检查可信页面
node dist/cli.js render https://example.com/ --wait-ms 1500 -f html -o reports/render.html
```

| 命令 | 如何解读 |
|---|---|
| `diff` | 离线读取两份单页审计报告。先看可比性提示。落地页、工具版本、格式版本不同或时间颠倒时，仅展示差异。 |
| `batch` | 按输入顺序去重，忽略片段、空行和以 `#` 开头的注释。默认同时审计 3 页，可选 1 至 8。有失败行时先输出结果，再返回退出码 1。 |
| `render` | 对照同一次访问的文档响应和渲染后 DOM。会运行网页脚本并加载子资源，默认在 DOMContentLoaded 后等待 1000 毫秒，可选 0 至 10000。可用 `--browser-path` 指定兼容的 Chromium 可执行文件。 |

只有 `render` 需要浏览器，安装时不会下载浏览器。运行 `npm test` 可用本地样例验证命令，设置 `GEO_TEST_BROWSER_PATH` 指向 Chrome 可执行文件可加入浏览器测试。详见[改版复测与验收标准](retesting.md)。要判断实际推荐有没有变化，再按[测量方法](../../skills/geo-evidence/references/zh-CN/measurement.md)对照两轮回答。

## 用在自己的项目（Agent Skill）

直接让助手读取[技能入口](../../skills/geo-evidence/SKILL.md)，或把 `skills/geo-evidence` 整个目录复制到所用工具的技能目录。保留目录名和内部结构，具体位置取决于工具。该目录遵循 [Agent Skills 规范](https://agentskills.io/specification)。

| 你的任务 | 可以直接用的提示 |
|---|---|
| 上线前审计 | 使用 $geo-evidence 只读检查我的网站，目标是让日本用户找到支持离线使用的产品。按证据列出最值得修的三项和验收方法。 |
| 评审报价 | 使用 $geo-evidence 审阅这份提案。把已证实的问题、供应商声称的结果和待核实事项分开，并列出能验证承诺的证据。 |
| 改版前留基线 | 使用 $geo-evidence 根据真实产品限制设计品牌题、非品牌题和不适用场景。先定判定标准，再记录回答。 |
| 效果复盘 | 使用 $geo-evidence 对比两轮记录，按平台和语言拆分。列出错误推荐、缺失证据和下一项值得尝试的改动。 |

技能提供审计方法与记录模板。线上实测取决于可访问的网站、平台及数据。没有实测结果时，报告会标记未验证。项目不提供托管爬虫、定时监测或内置服务凭据。

## 数据放在哪里

把[空白模板](../../skills/geo-evidence/assets)复制到仓库以外的工作目录，或使用已忽略的 `private/`。保留事实依据、审计记录、问题和原始回答。公开贡献请用虚构材料，详见[贡献指南](../../CONTRIBUTING.md)。

## 许可证

[MIT](../../LICENSE)
