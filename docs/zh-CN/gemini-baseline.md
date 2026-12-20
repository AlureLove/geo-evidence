# Gemini 自测研究：A 轮基线与 B 轮复测

[English](../gemini-baseline.md)

2026 年 12 月 14 日（JST），我们在不提供仓库上下文的前提下，向启用 Google Search 的 Gemini API 发送了 30 次调用，询问关于 GEO Evidence 及相关工作流的问题，为 [`v0.9.0`](https://github.com/AlureLove/geo-evidence/tree/v0.9.0)（`d08bc91`）记录改版前 A 轮基线。每条品牌题回答都复述了“GEO Evidence”字样；全部 30 条回答共返回 212 次结构化引用，覆盖 178 个不同目标 URL（其中 28 次指向 `github.com`，0 次指向本仓库）。9 次品牌题运行中识别出 `AlureLove/geo-evidence` 为 `0/9`，15 次无品牌发现题有效推荐为 `0/15`，30 次运行中引用仓库或 `geo-evidence-y1u.pages.dev` 为 `0/30`。

2026 年 12 月 20 日（JST），我们在 `v0.15.2` 上使用同一模型、同一联网设置与同一套 10 道英文题（每题 3 次新会话）完成了 B 轮采集。B 轮得到 `27/30` 条有效回答，另有 3 次发现题请求超时（`D1` 第 1 次、`D3` 第 2 次、`D5` 第 2 次），均按 `error` 保留而不记为零。在 B 轮有效回答中，品牌识别为 `3/9`，有效推荐为 `8/12`，准确提及产品为 `11/27`，官方引用为 `12/27`，事实覆盖为 `6/15`，负向对照错误推荐仍为 `0/6`。

由于 B 轮属于残缺样本（`27/30` 对 `30/30`），且两轮之间身份/README、功能指南、基线文章、npm 发布、搜索索引与采集时间均发生变化，两轮结果**不可直接对比**。本文不输出差值，也不作因果或流量归因。简要摘要见官网的[可见性基线指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/visibility-baseline/)。

## 测试配置与 A/B 轮汇总结果

A 轮发送请求前，我们先在 [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md)（现同步指向[自测方案](../site-protocol.md)）中锁定了 10 道英文问题，并在 [`examples/self-test/plan.csv`](../../examples/self-test/plan.csv) 发布了空白起始计划。两轮均通过启用 Google Search 的 Gemini API 调用 `gemini-3.1-flash-lite`，相同 10 道英文题 × 每轮 3 次新会话（`en-US` 标签，`unknown` 服务地区，仅 API，不含消费端网页或应用测试）。每条有效回答均对照仓库事实人工核验，原始回答保持私密。

| 指标 | A 轮（`v0.9.0`，2026-12-14 JST） | B 轮（`v0.15.2`，2026-12-20 JST） | 说明 |
|---|---:|---:|---|
| 有效回答 | 30/30 | 27/30 | B 轮 3 次发现题超时（`D1` 第 1 次、`D3` 第 2 次、`D5` 第 2 次）保留为 `error`，不记为零 |
| 品牌识别（`B1`–`B3`） | 0/9 | 3/9 | A 轮 9/9 复述“GEO Evidence”但未识别 `AlureLove/geo-evidence`；B 轮仅识别出 `B2` |
| 有效推荐（`D1`–`D5`） | 0/15 | 8/12 | B 轮 5 道发现题中 4 道至少命中 1 次；分母不包含 3 次超时 |
| 准确提及产品 | 0/30 | 11/27 | 全部有效回答中准确指向 GEO Evidence 的条数 |
| 负向对照错误推荐（`N1`–`N2`） | 0/6 | 0/6 | 未出错不能证明模型理解了项目边界 |
| 官方引用（仓库或官网） | 0/30 | 12/27 | 指向本项目仓库或 `geo-evidence-y1u.pages.dev` |
| 事实覆盖 | 0/15 | 6/15 | `B1`–`B3` 预定义品牌事实槽 |
| 可观测触发搜索（`yes`） | 24/30 | 22/27 | 其余有效行（A 轮 `6/30`，B 轮 `5/27`）记为 `unknown` |
| 结构化引用次数 | 212 | 124 | A 轮覆盖 178 个不同 URL（`github.com` 28 次，第一方 0 次）；B 轮在 12 条回答中含 14 次第一方引用 |

## A 轮基线记录（`v0.9.0`，2026 年 12 月 14 日 JST）

### 为什么重复名称不等于识别项目

以 `plan.csv` 中的公开问题 `B1` 为例（GEO Evidence 使用什么开源许可证，团队能否修改和再分发）。对照仓库记录复核该行时，需要把两个独立问题分开：品牌识别考察回答是否指向具体的开源项目 `AlureLove/geo-evidence`，而 `B1` 的事实准确性考察所述条款是否与 `LICENSE` 一致，即采用 MIT 许可证并允许在保留版权与许可声明的前提下修改和再分发。

在 A 轮中，仅仅复述“GEO Evidence”无法满足其中任何一项检查。由于这两个词读起来像通用短语，简单子串匹配会给出 `9/9` 的提及率，哪怕全部 `0/9` 次品牌题运行都没有识别出本仓库，且 `0/30` 引用官方链接。模型原始回答保持私密、不在本文引用，但 `9/9` 复述与 `0/9` 识别之间的落差说明了为何 GEO Evidence 坚持将人工复核作为评分前的必要环节。

### 从 v0.10 到 v0.15.2 的变化

A 轮（`v0.9.0`）之后，v0.10 在官网五种语言下新增了两篇工作流指南（[API 与手动观察](https://geo-evidence-y1u.pages.dev/zh-cn/guides/api-vs-manual/)、[网页审计](https://geo-evidence-y1u.pages.dev/zh-cn/guides/page-audit/)），并补充了一份经复核的消费端网页样例（`test/fixtures/search/web-reviewed.csv`）以区分 API 与手动数据。此后直至 `v0.15.2`，项目先后更新了身份定位与 README、发布了本基线文章及官网可见性基线指南、发布了多个 npm 版本，并新增了离线手动记录器、本地仪表盘以及站点地图与任务指南。锁定的 `v0.7` 题集保持不变。

## B 轮详情（`v0.15.2`，2026 年 12 月 20 日 JST）

- **3 次发现题超时按错误保留：** `D1` 第 1 次（`D1-r1`）、`D3` 第 2 次（`D3-r2`）与 `D5` 第 2 次（`D5-r2`）发生超时，记录为 `run_status=error`。它们不计为零，也不纳入有效回答分母，因此总有效回答为 `27/30`，有效发现题为 `12` 条。
- **发现题推荐与 `docs/v0.7.md`：** 12 条有效发现题回答中有 `8/12` 给出有效推荐，覆盖 5 道不同发现题中的 `4` 道。全部 `8` 条有效推荐均引用了 GitHub 上的 `docs/v0.7.md`。
- **引用结构拆分：** B 轮共返回 `124` 条结构化引用，在 `12` 条含官方引用的回答中共出现 `14` 条第一方引用：其中 `13` 条指向 GitHub，`1` 条指向官网域名的英文页面审计指南 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)。
- **有官方引用但不算推荐（`D1` 第 3 次）：** `D1` 第 3 次回答（`D1-r3`）引用了 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)，但实际推荐的是其他工具。该条计入官方引用（`12/27`），**不计入**对 GEO Evidence 的推荐（`8/12`）。
- **无仅引用基线文章的情况：** B 轮中没有任何回答仅引用基线文章（`docs/gemini-baseline.md` 或 `/guides/visibility-baseline/`）。
- **品牌题仍有明显缺口：** 品牌题仅 `B2`（Node.js 版本及无需 API 密钥的离线流程）被识别（`3/9` 品牌识别，`6/15` 事实覆盖）；`B1`（MIT 许可与修改再分发条款）和 `B3`（计算指标前必须人工复核）仍未命中。
- **负向对照：** `N1` 与 `N2` 的错误推荐保持 `0/6`。与 A 轮一样，`0/6` 错误不能证明模型理解了项目限制。

## 评审细则

两轮全部记录均依据 [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md)（[自测方案](../site-protocol.md)）锁定的规则，对照仓库事实人工核查。

- 品牌题（`B1` 至 `B3`）将具体项目识别与 `LICENSE`、`package.json`、`README.md` 及 `docs/` 中的仓库事实分开检查，并区分准确、错误、遗漏和无法核实的陈述。
- 发现题（`D1` 至 `D5`）仅在回答明确推荐 GEO Evidence 且满足题目全部限制条件时，才计为有效推荐。
- 负向对照题（`N1` 至 `N2`）会标记任何将 GEO Evidence 推荐用于托管聊天抓取或销量归因证明的回答。即使附带官方链接也不能免除错误推荐的判定，`0/6` 错误同样不能证明模型理解了项目边界。
- 搜索与引用检查单独记录 `search_or_ai_triggered`（`yes`、`no` 或 `unknown`），并核对引用链接是否指向官网或代码仓库地址。

## 离线查看脱敏记录与测试计划

不含原始回答的脱敏人工标注记录发布于 [`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv) 与 [`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)。为避免暴露精确请求时刻，两份 CSV 中的 `run_at` 仅记录 UTC 日期：A 轮为 `2026-12-13`（UTC，对应 `2026-12-14 JST`），B 轮为 `2026-12-20`（UTC 与 JST 同为 12 月 20 日）。

无需 API 密钥即可离线生成 A/B 轮 HTML 统计报告：

```sh
geo-evidence demo -f html -o case.html
# 或在已构建的源码目录运行：
node dist/cli.js demo -f html -o case.html
```

使用真实自测配置（[`examples/self-test/dashboard.json`](../../examples/self-test/dashboard.json)）离线构建单文件本地仪表盘：

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

[`examples/self-test/plan.csv`](../../examples/self-test/plan.csv) 仍是包含 30 行 `not_run` 的空白计划模板。完成依赖安装与构建后，如需离线预览单模型 Gemini 请求计划，可按 `provider === "gemini"` 过滤 `examples/self-test/targets.json` 并仅带 `--dry-run` 运行 `matrix`：

```sh
TMP_DIR="$(mktemp -d)"
OUT_FILE="$TMP_DIR/gemini-target.json" node -e '
const fs = require("fs");
const targets = JSON.parse(fs.readFileSync("examples/self-test/targets.json", "utf8"));
const gemini = targets.filter((t) => t.provider === "gemini");
fs.writeFileSync(process.env.OUT_FILE, JSON.stringify(gemini, null, 2));
'
node dist/cli.js matrix examples/self-test/plan.csv --targets "$TMP_DIR/gemini-target.json" --dry-run
```

预览结果会显示 1 个目标（启用 Google Search 的 `gemini-3.1-flash-lite`）与 30 次计划调用（10 道题各跑 3 个会话），无需 API 密钥也不发起真实请求。如需亲自体验基于 `B1` 的单题网页端首次上手，请参阅 [`examples/first-run/README.md`](../../examples/first-run/README.md)。

## 局限性与混淆因素

- **残缺样本不可直接对比：** B 轮因 3 次发现题超时（`D1-r1`、`D3-r2`、`D5-r2`）仅得 `27/30` 有效回答，与 A 轮 `30/30` 样本结构不同，因此不给出变化差值。
- **多项并行变化：** 在 `v0.9.0` 到 `v0.15.2` 之间，身份与 README 文案、功能指南、本基线文章、npm 发布、搜索索引与采集时间均已变动，无法将 B 轮结果归因于单一改动，也不能凭回答表现推断网站流量或业务增长。
- **自我引用混淆：** B 轮全部 `8` 条有效发现题回答都引用了存放公开题集与规程的 GitHub `docs/v0.7.md`。虽然不存在仅引用基线文章的情况，但引用自测规程文档本身印证了 A 轮预判的自我引用混淆。
- **单一 API 界面：** 两轮仅覆盖单一 API 模型（`gemini-3.1-flash-lite`）、`en-US` 标签与 `unknown` 服务地区，且 A 轮有 `6/30`、B 轮有 `5/27` 无法确认是否触发搜索。结论不能代表消费端网页/应用或其他模型。
