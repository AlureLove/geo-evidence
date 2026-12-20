# GEO Evidence

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜索会把你的产品推荐给合适的人吗？** GEO Evidence（[AlureLove/geo-evidence](https://github.com/AlureLove/geo-evidence)）是一套开源的生成式引擎优化（GEO）Node.js 命令行工具和 Agent Skill，用来对比网页快照与人工复核后的模型回答，逐条核对推荐是否符合产品事实。工具不提供自动打分，计算指标前必须由人工核对陈述与引用。项目采用 [MIT](LICENSE) 许可证，允许修改与再分发，但需保留版权与许可声明。运行需要 Node.js 22.14 及以上版本，首次上手与离线真实案例演示均无需 API 密钥，也不会发起隐式外部请求。

[官方网站](https://geo-evidence-y1u.pages.dev/zh-cn/) · [API 与手动观察指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/api-vs-manual/) · [网页审计指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/page-audit/) · [可见性基线指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/visibility-baseline/) · [本地仪表盘](docs/zh-CN/dashboard.md) · [Gemini A/B 轮研究](docs/zh-CN/gemini-baseline.md) · [首次上手指南（英文）](examples/first-run/README.md) · [命令行指南](docs/zh-CN/cli.md) · [技能说明](skills/geo-evidence/references/zh-CN/guide.md)

[任务指南](docs/zh-CN/tasks.md) · [更新日志（英文）](CHANGELOG.md)

## 首次上手（无需 API 密钥）

请使用 Node.js 22.14 及以上版本和 npm。从零开始时，先克隆仓库并构建一次，再按顺序执行下方步骤：

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

### 1. 在线审计公开页面

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

打开 `first-audit.html`，查看初始静态 HTML、`robots.txt`、`sitemap.xml` 和 `llms.txt` 的检查结果。报告反映的是页面静态公开的内容，不能证明已被搜索引擎收录。

### 2. 手动记录一条真实网页回答（`B1`）

在同一构建目录中，用单题空白网页计划 [`examples/first-run/plan.csv`](examples/first-run/plan.csv)（取自 [`examples/self-test/plan.csv`](examples/self-test/plan.csv) 的 `B1`，配置为 `gemini`/`unknown`、`web`/`auto`，不含预填结果）生成离线记录器：

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

在本地打开 `first-question.html`，到 Gemini 网页端新开会话提出 `B1`，将真实回答与引用链接粘贴回记录器，再对照 [`LICENSE`](LICENSE) 人工核验事实（MIT 许可证，允许在保留版权与许可声明的前提下修改和再分发）。安全导入步骤以及如何在自己的公开网址与问题上重复这两步，详见[首次上手指南（英文）](examples/first-run/README.md)。

### 可选：全局安装 CLI 的替代方式

如需全局安装（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`），可在任意目录执行单页审计：

```sh
geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

手动记录 `record` 需要传入上方源码目录中的 `examples/first-run/plan.csv`（或你自己的空白计划 CSV 副本）。

## 真实案例：A 轮与 B 轮离线演示

与上面的首次上手分开，离线 `demo` 直接统计我们在启用 Google Search 的 Gemini API（`gemini-3.1-flash-lite`）上用相同 10 道英文题 × 每轮 3 次新会话采集的脱敏标注数据（[`examples/self-test/round-a.csv`](examples/self-test/round-a.csv) 与 [`examples/self-test/round-b.csv`](examples/self-test/round-b.csv)），不含原始回答，也无需 API 密钥。

在同一构建目录运行：

```sh
node dist/cli.js demo -f html -o case.html
```

如已全局安装 CLI（`npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`）：

```sh
geo-evidence demo -f html -o case.html
```

| 指标 | A 轮（`v0.9.0`，2026-12-14 JST） | B 轮（`v0.15.2`，2026-12-20 JST） |
|---|---:|---:|
| 有效回答 | 30/30 | 27/30 |
| 品牌识别（`B1`–`B3`） | 0/9 | 3/9 |
| 有效推荐（`D1`–`D5`） | 0/15 | 8/12 |
| 准确提及产品 | 0/30 | 11/27 |
| 负向对照错误推荐（`N1`–`N2`） | 0/6 | 0/6 |
| 官方引用（仓库或官网） | 0/30 | 12/27 |
| 事实覆盖 | 0/15 | 6/15 |
| 可观测触发搜索（`yes`） | 24/30 | 22/27 |

- B 轮有 3 次发现题请求超时（`D1` 第 1 次、`D3` 第 2 次、`D5` 第 2 次），均按 `error` 保留而不记为零；其余未明确观测到搜索触发的条目（A 轮 `6/30`、B 轮 `5/27`）记为 `unknown`。
- B 轮 5 道发现题中有 4 道至少命中一次，全部 8 条有效推荐均引用了 GitHub 上的 `docs/v0.7.md`。品牌题仅识别出 `B2`（Node.js 与离线体验），`B1`（MIT 许可）和 `B3`（必须人工复核）仍未命中。
- B 轮共返回 `124` 条结构化引用，在 `12` 条含官方引用的回答中共出现 `14` 条第一方引用：`13` 条指向 GitHub，`1` 条指向官网域名的英文页面审计指南 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)。`D1` 第 3 次回答（`D1-r3`）引用了 [`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)，但推荐的是其他工具，不计为对 GEO Evidence 的推荐。不存在仅引用基线文章的情况。
- 残缺样本（`27/30` 与 `30/30`）不可直接对比。两轮之间身份/README、功能指南、基线文章、npm 发布、搜索索引与时间均已变化，因此不列出变化差值，也不作因果或流量归因。完整记录见[Gemini A/B 轮研究](docs/zh-CN/gemini-baseline.md)。

使用同一份真实自测配置（[`examples/self-test/dashboard.json`](examples/self-test/dashboard.json)）离线构建单文件本地仪表盘：

```sh
node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20
```

在本地打开 `dashboard.html`（可加 `--lang zh-CN` 切换简体中文界面），切勿公开发布生成的仪表盘。详见[本地仪表盘指南](docs/zh-CN/dashboard.md)。

## 常用工作流与指南

| 目标 | 命令 | 指南 |
|---|---|---|
| 离线记录网页或应用的回答，从备份恢复，并用 `--partial` 导入未完成的轮次 | `record`、`import` | [手动记录](docs/zh-CN/manual-recording.md) |
| 在下载限制内检查站点地图及其子文件 | `audit`、`batch`、`monitor` | [站点地图](docs/zh-CN/sitemaps.md) |
| 检查初始 HTML、robots.txt、sitemap.xml 和 llms.txt | `audit` | [单页审计](docs/zh-CN/audit.md) |
| 比较快照、批量检查页面或对比文档响应与渲染后的 DOM | `diff`、`batch`、`render` | [复测](docs/zh-CN/retesting.md) |
| 采集回答并统计人工复核后的记录 | `collect`、`measure` | [效果评估](docs/zh-CN/measurement.md) |
| 向多个模型重复提问，跟踪变化 | `matrix`、`trend` | [多模型趋势](docs/zh-CN/trends.md) |
| 校验配置（可按需在线检测）、导入手动保存的观察记录并准备复核提示词 | `probe`、`import`、`review-plan` | [搜索证据](docs/zh-CN/collection.md) |
| 为 URL 清单保存带时间戳的抓取快照，并离线回放技术变化 | `monitor`、`history` | [抓取监测](docs/zh-CN/monitoring.md) |
| 运行多模型矩阵前离线估算请求数与美元预算，并按上限拦截 | `matrix --budget` | [矩阵预算](docs/zh-CN/budget.md) |
| 将手动导入的网页观察与 API 轮次分开统计，并对照官网两条工作流 | `import`、`measure` | [API 与手动观察](docs/zh-CN/surfaces.md) |
| 汇总人工复核轮次、批量审计、可选 CSV 与按需同步的 GitHub 快照，生成离线多项目仪表盘 | `geo-dashboard sync`、`geo-dashboard build` | [本地仪表盘](docs/zh-CN/dashboard.md) |

各轮固定问题、语言、模型和搜索设置。评分前人工核对事实与引用。仅凭回答变化无法确定原因或对流量与销量的影响。

密钥和原始回答请私密保存。先用 `matrix --dry-run` 预览请求数，实际调用 API 可能产生费用。

[参与贡献](CONTRIBUTING.md)

[MIT](LICENSE)
