# GEO Evidence

[English](README.md) · **简体中文** · [繁體中文](README.zh-TW.md) · [日本語](README.ja.md) · [한국어](README.ko.md)

**AI 搜索会把你的产品推荐给合适的人吗？** GEO Evidence 是一套开源的生成式引擎优化（GEO）命令行工具和智能体技能。先检查网页公开了哪些信息，再用同一组问题对比改版前后的回答，逐条核对推荐是否符合产品事实。

[官方网站](https://geo-evidence-y1u.pages.dev/zh-cn/) · [示例报告](examples/zh-CN/field-notes/report.md) · [命令行指南](docs/zh-CN/cli.md) · [技能说明](skills/geo-evidence/references/zh-CN/guide.md)

## 离线体验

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

## 在自己的网站上实测

| 目标 | 命令 | 指南 |
|---|---|---|
| 检查初始 HTML、robots.txt、sitemap.xml 和 llms.txt | `audit` | [单页审计](docs/zh-CN/v0.2.md) |
| 比较快照、批量检查页面或对比文档响应与渲染后的 DOM | `diff`、`batch`、`render` | [复测](docs/zh-CN/v0.3.md) |
| 采集回答并统计人工复核后的记录 | `collect`、`measure` | [效果评估](docs/zh-CN/v0.4.md) |
| 向多个模型重复提问，跟踪变化 | `matrix`、`trend` | [多模型趋势](docs/zh-CN/v0.5.md) |
| 校验配置（可按需在线检测）、导入手动保存的观察记录并准备复核提示词 | `probe`、`import`、`review-plan` | [搜索证据](docs/zh-CN/v0.6.md) |
| 为 URL 清单保存带时间戳的抓取快照，并离线回放技术变化 | `monitor`、`history` | [抓取监测](docs/zh-CN/v0.8.md) |
| 运行多模型矩阵前离线估算请求数与美元预算，并按上限拦截 | `matrix --budget` | [矩阵预算](docs/zh-CN/v0.9.md) |

各轮固定问题、语言、模型和搜索设置。评分前人工核对事实与引用。仅凭回答变化无法确定原因或对销量的影响。

密钥和原始回答请私密保存。先用 `matrix --dry-run` 预览请求数，实际调用 API 可能产生费用。

[参与贡献](CONTRIBUTING.md)

[MIT](LICENSE)
