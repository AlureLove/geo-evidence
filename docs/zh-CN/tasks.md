# 任务指南

## 首次上手（无需 API 密钥）

请使用 Node.js 22.14 或更高版本。可直接使用已安装的 `geo-evidence` 命令行工具，或在源码目录运行 `npm ci` 和 `npm run build` 后使用 `node dist/cli.js`。

1. 先在线审计公开官网，查看初始静态 HTML、`robots.txt`、`sitemap.xml` 与 `llms.txt`（静态结果不能证明搜索引擎已收录）：

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

2. 在已构建的源码目录中，用单题空白网页计划 [`examples/first-run/plan.csv`](../../examples/first-run/plan.csv)（取自 [`examples/self-test/plan.csv`](../../examples/self-test/plan.csv) 的 `B1`，配置为 `gemini`/`unknown`、`web`/`auto`，不含预填结果）生成离线记录器：

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

在 Gemini 网页端新开会话提出 `B1`，把真实回答和引用链接粘贴到 `first-question.html`，再对照 [`LICENSE`](../../LICENSE) 人工核验事实（MIT 许可证，允许在保留版权与许可声明的前提下修改和再分发）。随后在自己的公开网址与问题上重复这两步。详见[首次上手指南（英文）](../../examples/first-run/README.md)。

## 离线查看真实案例

与首次上手分开，`demo` 直接统计我们在 Gemini API 上完成的 A 轮（`v0.9.0`，2026-12-14 JST，`30/30` 有效）与 B 轮（`v0.15.2`，2026-12-20 JST，`27/30` 有效，3 次发现题超时按 `error` 保留）脱敏人工标注记录（[`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv) 与 [`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)），不含原始回答，也无需 API 密钥：

```sh
geo-evidence demo
geo-evidence demo -f html -o case.html
```

从源码目录运行时改用 `node dist/cli.js demo -f html -o case.html`。残缺样本不可直接对比，不提供差值或因果结论。完整说明见 [Gemini A/B 轮研究](gemini-baseline.md)，也可用 `node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20` 离线生成配套本地仪表盘。

## 选择下一步任务

| 我想…… | 从这里开始 | 将会获得 |
|---|---|---|
| 完成首次单页审计与单题手动采集 | [首次上手指南（英文）](../../examples/first-run/README.md) | `first-audit.html`、`first-question.html` 与人工核验步骤 |
| 保存来自网页或应用的回答 | [手动记录一轮回答](manual-recording.md) | 离线记录器、备份文件与可导入的观测记录 |
| 分开统计消费端与 API 结果 | [对比不同界面](surfaces.md) | 两份相互独立的报告 |
| 核对陈述并计算指标比率 | [复核回答](measurement.md) | 分子、分母、排除的 ID 及证据依据 |
| 通过 API 采集回答 | [采集搜索证据](collection.md)与[估算成本](budget.md) | 校验后的目标清单与请求量估算 |
| 重复测试固定题集 | [对比多模型轮次](trends.md) | 可比变化结果与可比性警告 |
| 检查公开网页 | [审计初始 HTML](audit.md)与[检查站点地图](sitemaps.md) | 单个 URL 的技术检查发现 |
| 核验页面改版 | [复测页面](retesting.md)与[监测变化](monitoring.md) | 改版前后证据与本地历史记录 |
| 汇总展示项目进展 | [构建本地仪表盘](dashboard.md) | 基于已复核数据的私有 HTML 报告 |
| 查看或复现本项目自测研究 | [自测方案（英文）](../site-protocol.md)与 [A/B 轮研究](gemini-baseline.md) | 题集、运行条件、脱敏记录与局限说明 |

[命令行参考](cli.md) · [English](../tasks.md) · [更新日志（英文）](../../CHANGELOG.md)
