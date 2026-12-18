# 三十次 Gemini API 调用、212 次引用、零识别

[English](../gemini-baseline.md)

2026 年 12 月 14 日（JST），我们在不提供仓库上下文的前提下，向启用了搜索功能的 Gemini API 发送了 30 次调用，询问关于 GEO Evidence 及相关工作流的问题，为这个开源项目记录改版前基线。每条直接询问品牌的回答都重复了“GEO Evidence”字样。在全部 30 条回答中，API 共返回 212 次结构化引用，覆盖 178 个不同的目标 URL，其中 28 次指向 `github.com`，但没有任何一次指向本项目仓库。

没有任何一条回答识别出我们的开源项目。9 次品牌题运行中识别出 `AlureLove/geo-evidence` 的次数为 0，15 次无品牌发现题运行中推荐它的次数为 0，30 次运行中引用本项目仓库或 `geo-evidence-y1u.pages.dev` 的次数同样为 0。简单的字符串计数器会把品牌提及记为满分，却会完全漏掉这份基线中的零项目识别与零官方引用。

本文记录了基于 [`v0.9.0`](https://github.com/AlureLove/geo-evidence/tree/v0.9.0)（`d08bc91`）的 A 轮改版前基线、逐行对照仓库事实的复核方式、v0.10 的改动，以及如何离线查看这套工作流。简要摘要见官网的[可见性基线指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/visibility-baseline/)。B 轮尚未运行，我们不作任何因果归因或可见性提升宣称。

## 测试配置与汇总结果

发送请求前，我们先在 [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md) 中锁定了 10 道英文问题，并在 [`examples/self-test/plan.csv`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/examples/self-test/plan.csv) 发布了空白起始计划。2026 年 12 月 14 日（JST），我们通过启用 Google Search 的 Gemini API，从 `gemini-3.1-flash-lite` 采集了 30 条成功响应。每道题在同一较短时间窗口内分别在新会话中运行 3 次，使用 `en-US` 提示词标签，服务地区记为 `unknown`。每一行均对照仓库事实人工核验，仅覆盖 API，不包含消费端网页或应用测试。

| 指标 | A 轮（`v0.9.0`，2026 年 12 月 14 日 JST） | 说明 |
|---|---|---|
| 重复品牌名称（`B1` 至 `B3`） | 9/9 | 每条品牌题均原样复述该短语 |
| 识别具体项目（`B1` 至 `B3`） | 0/9 | 无一指向 `AlureLove/geo-evidence` |
| 有效推荐（`D1` 至 `D5`） | 0/15 | 无品牌发现类问题 |
| 错误推荐（`N1` 至 `N2`） | 0/6 | 未出错不能证明模型理解了项目限制 |
| 官方引用 | 0/30 | 未引用官网或代码仓库 |
| 明确搜索证据 | 24/30 | 其余 6/30 标记为 `unknown` |
| 结构化引用次数 | 212 | 覆盖 178 个不同目标 URL，其中 28 次指向 `github.com`，0 次指向本仓库 |

## 为什么重复名称不等于识别项目

以 `plan.csv` 中的公开问题 `B1` 为例（GEO Evidence 使用什么开源许可证，团队能否修改和再分发）。对照仓库记录复核该行时，需要把两个独立问题分开。品牌识别考察回答是否指向这个具体的开源项目（`AlureLove/geo-evidence`），而 `B1` 的事实准确性考察所述条款是否与仓库一致，即采用 MIT 许可证并允许在保留版权与许可声明的前提下修改和再分发。

仅仅复述“GEO Evidence”无法满足其中任何一项检查。由于这两个词读起来像通用短语，子串匹配会给出 `9/9` 的提及率，哪怕全部 `0/9` 次品牌题运行都没有识别出本仓库，这与回答中对 `B1` 许可证事实的表述是否准确也是两回事。模型原始回答保持私密、不在本文引用，但 `9/9` 复述与 `0/9` 识别之间的落差说明了为何 GEO Evidence 坚持将人工复核作为评分前的必要产品环节。

## 评审细则

全部 30 行记录均依据 [`docs/v0.7.md`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/docs/v0.7.md) 中锁定的规则，对照仓库事实完成核查。

- 品牌题（`B1` 至 `B3`）将具体项目识别与 `LICENSE`、`package.json`、`README.md` 及 `docs/` 中的仓库事实分开检查，并区分准确、错误、遗漏和无法核实的陈述。
- 发现题（`D1` 至 `D5`）仅在回答明确推荐 GEO Evidence 且满足题目全部限制条件时，才计为有效推荐。
- 负向对照题（`N1` 至 `N2`）会标记任何将 GEO Evidence 推荐用于托管聊天抓取或销量归因证明的回答。即使附带官方链接也不能免除错误推荐的判定，而此处 `0/6` 错误同样不能证明模型理解了项目边界。
- 搜索与引用检查单独记录 `search_or_ai_triggered`（`yes`、`no` 或 `unknown`），并核对引用链接是否指向官网或代码仓库地址。

## v0.10 的变更

A 轮之后，v0.10 在官网五种语言版本中新增了两篇工作流指南（API 与手动网页观察、网页审计），并补充了一份经复核的消费端网页样例（`examples/search/web-reviewed.csv`），帮助团队将 API 与手动观察数据分开管理。CLI 指标定义、命令及 `v0.7` 题集均保持不变。

## 离线查看测试计划

[`examples/self-test/plan.csv`](https://github.com/AlureLove/geo-evidence/blob/v0.9.0/examples/self-test/plan.csv) 是一份包含 30 行 `not_run` 的计划模板，并非已采集结果。完成依赖安装与构建后，如需在本地复刻这套单模型配置，可按 `provider === "gemini"` 过滤 `examples/self-test/targets.json` 并写入新本地目录中的独立 JSON 文件，再使用该 `--targets` 文件仅带 `--dry-run` 运行 `matrix`。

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

预览结果会显示 1 个目标（启用 Google Search 的 `gemini-3.1-flash-lite`）与 30 次计划调用（10 道题各跑 3 个会话），全程不需要 API 密钥，也不会发起真实请求。

## 局限性与后续混淆因素

这份基线仅覆盖单一 API 模型、2026 年 12 月 14 日（JST）的单个短时间窗口、仅含 `en-US` 提示词标签及 `unknown` 服务地区，且有 `6/30` 次运行的搜索证据未知。它不能代表消费端界面或其他模型。

未来任何 B 轮测试也都会面临混淆因素。模型版本更新、搜索索引变动以及无关的仓库改动都可能独立改变回答结果。将本文与官网基线指南连同早已公开的 `v0.7` 题集一同发布，还会带来自我引用混淆，因为后续联网搜索调用可能检索到基准说明文档而非普通产品页面。在按记录条件完成 B 轮之前，这些数字只是一条坦诚的起跑线。
