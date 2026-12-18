# 命令行与技能使用指南

[首页](../../README.zh-CN.md) · [English](../cli.md)

[手动记录](manual-recording.md) · [单页静态审计](audit.md)

## 先用两轮回答复盘

在仓库根目录使用 Node.js 22.14 或更高版本和 npm。这个虚构案例在安装依赖后可离线运行。

```sh
npm ci
npm run build
node dist/cli.js measure examples/zh-CN/field-notes/after.csv --baseline examples/zh-CN/field-notes/before.csv
```

松页笔记的提及率从 2/5 升到 5/5，有效推荐从 1/3 升到 2/3，但 B5 把仅支持 Mac 的产品推荐给了 Windows 用户。加上 `-f html -o results.html` 查看各项分子、分母和回答编号，或用 `-f json` 导出数据。

自己的项目可以手工填写[记录表](../../skills/geo-evidence/assets/prompt-runs.csv)，也可用 `collect` 请求指定的兼容接口。先准备问题、模型名和完整接口地址。每行发起一次请求，可能产生费用。若需要鉴权，通过环境变量 `GEO_API_KEY` 提供令牌。

```sh
node dist/cli.js collect private/plan.csv --endpoint "$CHAT_ENDPOINT" -o private/round-b
# 核对原始回答，在 runs.csv 中填写人工判定后再比较
node dist/cli.js measure private/round-b/runs.csv --baseline private/round-a/runs.csv
```

详见[效果评估与验收标准](measurement.md)。调用 `collect`、实采 `matrix` 或 `probe --live` 时会发送问题。CSV 的地域和搜索条件仅供记录，API 的观测结果不能代表其他产品界面。

## 跟踪多个模型的变化

完成上面的构建后，可离线预览五道题在两个模型上的请求量，再用三轮虚构数据生成报告。

```sh
node dist/cli.js matrix examples/zh-CN/field-notes/plan.csv --targets examples/zh-CN/field-notes/history/targets.json --dry-run
mkdir -p reports
node dist/cli.js trend examples/zh-CN/field-notes/history/2026-11-01.csv examples/zh-CN/field-notes/history/2026-11-08.csv examples/zh-CN/field-notes/history/2026-11-15.csv -f html -o reports/trend.html
```

打开 `reports/trend.html`。前两轮总体有效推荐均为 3/6，但 cedar 从 1/3 升到 2/3，birch 从 2/3 降到 1/3。逐个模型查看，才能发现这两种变化。某个模型缺测时，报告保留空位，不跨轮计算变化。

实际采集前，请替换示例中的地址和模型，核对每个目标的密钥变量及请求费用。完整步骤见[多模型采集与趋势报告](trends.md)。

## 核对搜索证据与消费端回答

[十个服务的配置模板](../../examples/search/targets.example.json)覆盖 OpenAI、Gemini、Anthropic、Perplexity、xAI、DeepSeek、豆包、Kimi、通义千问和腾讯混元。按实际账户替换地址和模型标识，只保留授权目标。协议经过本地模拟验收，真实账号权限需要单独验证。

```sh
node dist/cli.js matrix examples/zh-CN/field-notes/plan.csv --targets examples/search/targets.example.json --dry-run
node dist/cli.js probe --targets private/targets.json
```

`probe` 默认离线检查清单与密钥状态。加 `--live` 才会向每个就绪目标发送一次可能计费的测试问题。实采时分开记录搜索意图、触发证据、检索来源和正文引用。可按自行填写的 token 单价估算费用。网页与 App 的手工观测用 `import` 导入，`review-plan` 在本地生成待复核计划，正式评分须经人工确认。详见[搜索证据采集与操作指南](collection.md)。

## 从源码运行单页审计

准备 Node.js 22.14 或更高版本和 npm，在仓库根目录运行以下命令。把示例网址换成你有权检查的公开页面。

```sh
npm ci
npm run build
node dist/cli.js audit https://example.com/
mkdir -p reports
node dist/cli.js audit https://example.com/ --format json --output reports/before.json
node dist/cli.js audit https://example.com/ --format html --output reports/review.html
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

## 先试一个案例

一家虚构的笔记应用，改版前出现在 5 条回答中的 2 条，改版后出现在全部 5 条里。新出现的推荐中有一条会误导用户。

让能读取本地文件的助手打开项目，直接发送下面这段话。样例无需联网查询或另配搜索平台密钥。

> 阅读 skills/geo-evidence/SKILL.md。只使用 examples/zh-CN/field-notes/brief.md 和 examples/zh-CN/field-notes/answers.csv 的数据，离线评估两轮结果。给出每项指标的分子、分母和回答编号，指出错误推荐，说明能否证明业务增长。完成后再与示例报告核对。

可以直接查看[业务事实](../../examples/zh-CN/field-notes/brief.md)、[十条模拟回答](../../examples/zh-CN/field-notes/answers.csv)和[参考答案](../../examples/zh-CN/field-notes/report.md)。这些数字仅演示评估方法。

## 用在自己的项目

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
