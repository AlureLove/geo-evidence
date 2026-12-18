# GEO Evidence

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜索会把你的产品推荐给合适的人吗？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）是一套开源的生成式引擎优化（GEO）Node.js 命令行工具和 Agent Skill，用来对比网页快照与人工复核后的模型回答，逐条核对推荐是否符合产品事实。工具不提供自动打分，计算指标前必须由人工核对陈述与引用。项目采用 [MIT](LICENSE) 许可证，允许修改与再分发，但需保留版权与许可声明。运行需要 Node.js 22.14 及以上版本，完成安装后即可在本地运行离线示例，无需 API 密钥。

[官方网站](https://geo-evidence-y1u.pages.dev/zh-cn/) · [API 与手动观察指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/api-vs-manual/) · [网页审计指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/page-audit/) · [可见性基线指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/visibility-baseline/) · [本地仪表盘](docs/zh-CN/dashboard.md) · [Gemini 基线技术文章](docs/zh-CN/gemini-baseline.md) · [示例报告](examples/zh-CN/field-notes/report.md) · [命令行指南](docs/zh-CN/cli.md) · [技能说明](skills/geo-evidence/references/zh-CN/guide.md)

[任务指南](docs/zh-CN/tasks.md) · [更新日志（英文）](CHANGELOG.md)

## 离线体验

构建完成后，运行 `node dist/cli.js demo` 使用虚构数据进行离线对比。如果已安装该包，请使用 `geo-evidence demo`。

请使用 Node.js 22.14 及以上版本和 npm。安装完成后，虚构案例可在本地运行，无需 API 密钥。

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
mkdir -p reports
node dist/cli.js measure examples/zh-CN/field-notes/after.csv --baseline examples/zh-CN/field-notes/before.csv -f html -o reports/comparison.html
```

打开 `reports/comparison.html`。五道题中，一道直接问品牌，三道描述适合使用该产品的场景，还有一道提出产品无法满足的要求。

| 指标 | 改版前 | 改版后 |
|---|---:|---:|
| 提及产品 | 2/5 | 5/5 |
| 有效推荐 | 1/3 | 2/3 |
| 错误推荐 | 0/1 | 1/1 |

**看看 B5。** 回答把一款仅支持 Mac 的软件推荐给 Windows 用户，还引用了写明这一限制的官网页面。统计时，这条回答同时计入官网引用和错误推荐。

如需在同一组虚构 Pineleaf Notes 轮次基础上，连同样例分析、伪匿名活跃与事件一起离线预览本地单文件仪表盘（安装构建后无需联网）：

```sh
mkdir -p reports
node dashboard/cli.mjs build --config examples/dashboard/project.json --out reports/dashboard.html --as-of 2026-11-14
```

在本地打开 `reports/dashboard.html`（可加 `--lang zh-CN` 切换简体中文界面），不要公开发布生成的仪表盘。详见[本地仪表盘指南](docs/zh-CN/dashboard.md)。

## 在自己的网站上实测

| 目标 | 命令 | 指南 |
|---|---|---|
| 离线记录网页或应用的回答，从备份恢复，并使用 `--partial` 导入未完成的轮次。 | `record`, `import` | [手动记录](docs/zh-CN/manual-recording.md) |
| [在下载限制内检查站点地图及其子文件](docs/zh-CN/sitemaps.md) | `audit`, `batch`, `monitor` | [站点地图](docs/zh-CN/sitemaps.md) |
| 检查初始 HTML、robots.txt、sitemap.xml 和 llms.txt | `audit` | [单页审计](docs/zh-CN/audit.md) |
| 比较快照、批量检查页面或对比文档响应与渲染后的 DOM | `diff`、`batch`、`render` | [复测](docs/zh-CN/retesting.md) |
| 采集回答并统计人工复核后的记录 | `collect`、`measure` | [效果评估](docs/zh-CN/measurement.md) |
| 向多个模型重复提问，跟踪变化 | `matrix`、`trend` | [多模型趋势](docs/zh-CN/trends.md) |
| 校验配置（可按需在线检测）、导入手动保存的观察记录并准备复核提示词 | `probe`、`import`、`review-plan` | [搜索证据](docs/zh-CN/collection.md) |
| 为 URL 清单保存带时间戳的抓取快照，并离线回放技术变化 | `monitor`、`history` | [抓取监测](docs/zh-CN/monitoring.md) |
| 运行多模型矩阵前离线估算请求数与美元预算，并按上限拦截 | `matrix --budget` | [矩阵预算](docs/zh-CN/budget.md) |
| 将手动导入的网页观察与 API 轮次分开统计，并对照官网两条工作流 | `import`、`measure` | [API 与手动观察](docs/zh-CN/surfaces.md) |
| 汇总人工复核轮次、批量审计、可选 CSV 与按需同步的 GitHub 快照，生成离线多项目仪表盘 | `geo-dashboard sync`、`geo-dashboard build` | [本地仪表盘](docs/zh-CN/dashboard.md) |

各轮固定问题、语言、模型和搜索设置。评分前人工核对事实与引用。仅凭回答变化无法确定原因或对销量的影响。

密钥和原始回答请私密保存。先用 `matrix --dry-run` 预览请求数，实际调用 API 可能产生费用。

[参与贡献](CONTRIBUTING.md)

[MIT](LICENSE)
