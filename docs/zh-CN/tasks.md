# 任务指南

## 运行首次对比

请使用 Node.js 22.14 或更高版本。从源码目录运行 `npm ci` 和 `npm run build`，再执行 `node dist/cli.js demo`。如果已安装命令行工具，可在任意目录运行对应命令。

```sh
geo-evidence demo
geo-evidence demo -f html -o comparison.html
```

这个虚构示例显示，面向合适用户的有效推荐从 1/3 升至 2/3，同时新增了 1 条错误推荐（0/1 升至 1/1）。可在[复核记录](../../examples/zh-CN/field-notes/report.md)中查看 B5，该条回答在引用官网的同时给出了错误推荐。

## 选择下一步任务

| 我想…… | 从这里开始 | 将会获得 |
|---|---|---|
| 保存来自网页或应用的回答 | [手动记录一轮回答](manual-recording.md) | 离线记录器、备份文件与可导入的观测记录 |
| 分开统计消费端与 API 结果 | [对比不同界面](surfaces.md) | 两份相互独立的报告 |
| 核对陈述并计算指标比率 | [复核回答](measurement.md) | 分子、分母、排除的 ID 及证据依据 |
| 通过 API 采集回答 | [采集搜索证据](collection.md)与[估算成本](budget.md) | 校验后的目标清单与请求量估算 |
| 重复测试固定题集 | [对比多模型轮次](trends.md) | 可比变化结果与可比性警告 |
| 检查公开网页 | [审计初始 HTML](audit.md)与[检查站点地图](sitemaps.md) | 单个 URL 的技术检查发现 |
| 核验页面改版 | [复测页面](retesting.md)与[监测变化](monitoring.md) | 改版前后证据与本地历史记录 |
| 汇总展示项目进展 | [构建本地仪表盘](dashboard.md) | 基于已复核数据的私有 HTML 报告 |
| 复现本项目自测研究 | [自测方案（英文）](../site-protocol.md)与[基线记录](gemini-baseline.md) | 题集、运行条件与局限说明 |

[命令行参考](cli.md) · [English](../tasks.md) · [更新日志（英文）](../../CHANGELOG.md)
