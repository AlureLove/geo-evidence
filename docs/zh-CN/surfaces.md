# 官网工作流指南与分界面离线样例

[English](../surfaces.md)

GEO Evidence v0.10 在公开官网的全部五种语言下新增两条工作流指南，并在仓库提供一份已完成人工复核的网页端样例 [test/fixtures/search/web-reviewed.csv](../../test/fixtures/search/web-reviewed.csv)。现有命令行指标、子命令行为与 [v0.7 自测规程](../site-protocol.md) 保持不变。

下文引用的样例文件（`test/fixtures/search/web-*` 与 `test/fixtures/field-notes/*`）均来自虚构 Pineleaf Notes 练习的**合成测试样例**，仅作为技术测试输入用于演示文件结构与人工核对流程，区别于 [Gemini A/B 轮研究](gemini-baseline.md)（`examples/self-test/`）中的真实案例证据以及 [`examples/first-run/README.md`](../../examples/first-run/README.md) 中的真实单题网页首次上手流程。

## 官网两条工作流指南

两条指南已同步发布于 `https://geo-evidence-y1u.pages.dev` 的 `/`、`/zh-cn/`、`/zh-tw/`、`/ja/` 与 `/ko/` 五个语言路径下。

- [API 与手动观察指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/api-vs-manual/) 说明如何将 API 采集与手动保存的网页或 App 观察分开记录、人工核对陈述与引用，并分别生成报告。
- [网页审计指南](https://geo-evidence-y1u.pages.dev/zh-cn/guides/page-audit/) 说明如何在站点改版前后检查初始 HTML、`robots.txt`、`sitemap.xml`、`llms.txt`、渲染 DOM 差异以及本地快照对比。

## 离线导入与两份独立 HTML 统计

在仓库根目录使用 Node.js 22.14 及以上版本和 npm 安装依赖并构建一次命令行工具。`npm ci` 通常会访问 npm registry 下载依赖包。安装完成后，`npm run build` 与下方演示的命令行操作都在本地离线运行，不需要 API 密钥，也不会发起网络请求。每次运行 `import` 都必须指定全新的输出目录。

```sh
npm ci
npm run build
mkdir -p private reports

# 将虚构的网页观察导入新目录，复核标签默认留空
node dist/cli.js import test/fixtures/search/web-plan.csv test/fixtures/search/web-answers.json -o private/demo-web

# 为人工复核后的网页样例单独生成 HTML 报告
node dist/cli.js measure test/fixtures/search/web-reviewed.csv -f html -o reports/web-reviewed.html

# 为独立的 API 样例轮次单独生成第二份 HTML 报告
node dist/cli.js measure test/fixtures/field-notes/after.csv -f html -o reports/api-after.html
```

1. `import` 会把 [test/fixtures/search/web-plan.csv](../../test/fixtures/search/web-plan.csv) 与 [test/fixtures/search/web-answers.json](../../test/fixtures/search/web-answers.json) 配对，并在 `private/demo-web/answers/` 下按计划顺序写入编号证据文件（`answers/0001.json` 与 `answers/0002.json`）。在 `private/demo-web/runs.csv` 中，它会保留计划表原有字段（包括 `expected_fact_slots`），填入 `run_at`，将 `run_status` 设为 `valid`，写入 `search_or_ai_triggered`（缺省时为 `unknown`），将 `answer_evidence_path` 指向上述 JSON 文件，并把导入的 `citation_urls` 以 `|` 拼接写入（`A1` 为 `https://pineleaf.example/product`，`A2` 为空）。所有人工复核列保持空白（`brand_mentioned`、`explicitly_recommended`、`constraints_match`、`official_site_cited`、`third_party_cited`、`correct_fact_slots`、`correct_claims`、`incorrect_claims`、`unverifiable_claims` 与 `review_notes`）。GEO Evidence 不做自动打分，导入后的文件必须先对照 [test/fixtures/field-notes/brief.md](../../test/fixtures/field-notes/brief.md) 等可信事实表核验陈述与引用，才能交给 `measure` 统计。
2. [test/fixtures/search/web-reviewed.csv](../../test/fixtures/search/web-reviewed.csv) 是上述两条网页观察完成人工复核后的等价 CSV（`product_surface` 为 `web`，`search_mode` 为 `auto`，`A1` 的 `search_or_ai_triggered` 为 `yes` 而 `A2` 为 `unknown`，`answer_evidence_path` 分别指向 `web-answers.json#A1` 与 `web-answers.json#A2`）。打开 `reports/web-reviewed.html` 可查看 `2/2` 提及、`1/1` 有效推荐、`1/2` 官网引用、`2/2` 准确陈述以及 `1/2` 事实槽覆盖。
3. [test/fixtures/field-notes/after.csv](../../test/fixtures/field-notes/after.csv) 是一份独立的五条 API 样例（`product_surface` 为 `api`，`search_mode` 为 `off`）。打开 `reports/api-after.html` 可查看 `5/5` 提及、`2/3` 有效推荐、`1/1` 错误推荐（`B5`）、`3/5` 官网引用、`4/5` 准确陈述以及 `2/2` 事实槽覆盖。

## 保持不同界面分开统计

不要把 API 轮次与手动记录的网页或 App 观察混在同一份 CSV 中，也不要把网页观察作为 API 轮次的 `--baseline` 传入。不同入口的界面形态、模型路由、联网方式和题库范围并不一致，跨界面计算差值没有可比性。前后对比只适用于条件一致的同界面轮次，例如将 [test/fixtures/field-notes/after.csv](../../test/fixtures/field-notes/after.csv) 与 `--baseline test/fixtures/field-notes/before.csv` 对比，处理私有观察或准备复核计划时请继续参考 [v0.6](collection.md)。
