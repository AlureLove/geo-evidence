# 技术抓取监测与离线历史回放

[English](../monitoring.md)

网站发布、模板改动或 CDN 规则调整，都可能在不声不响中屏蔽爬虫、丢掉规范链接、删掉结构化数据，或弄坏 `robots.txt`、`sitemap.xml` 与 `llms.txt`。单次 `batch` 只能留下一个时间点，而 `monitor` 与 `history` 会在本地按时间追加保存原始抓取快照，让你在不调用任何 AI 模型的前提下，及时发现相邻两轮之间的技术退化。

## 构建、采集与离线回放

在仓库根目录使用 Node.js 22.14 或更高版本和 npm 构建 TypeScript ESM 命令行工具，无需额外依赖。公开示例清单 [examples/monitor/urls.txt](../../examples/monitor/urls.txt) 包含 GEO Evidence 官网的五个公开页面（`/`、`/zh-cn/`、`/zh-tw/`、`/ja/` 与 `/ko/`）。监测自己的网站前，请先将清单复制到本地私有目录，并替换为你有权检查的地址。

```sh
npm ci
npm run build
mkdir -p reports private/monitor-history

# 采集第一轮基线快照
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2

# 站点更新后或稍后再次采集
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2 --fail-on-regression

# 完全离线回放已保存的历史快照，默认不写入任何文件
node dist/cli.js history private/monitor-history
```

每次运行 `monitor` 只执行一轮，底层复用 `auditBatch`，不调用模型，并在 `<dir>/runs/` 下独占写入一份带时间戳的 JSON 快照。快照保存完整的原始 `BatchReport`（包含抓取失败的条目），且永不覆盖历史快照。`history` 仅离线读取 `<dir>/runs/`，不发网络请求，默认也不产生任何文件写入。全局安装后可用 `geo-evidence` 替代 `node dist/cli.js`。

## 导出 JSON 与 HTML 报告

两个命令默认都将纯文本报告输出到标准输出。除非显式传入 `-f html` 与 `-o <path>`，程序不会自动生成 HTML 文件。

```sh
node dist/cli.js history private/monitor-history -f json -o reports/monitor-latest.json
node dist/cli.js history private/monitor-history -f html -o reports/monitor-latest.html
node dist/cli.js monitor examples/monitor/urls.txt --history private/monitor-history --concurrency 2 -f html -o reports/monitor-latest.html
```

允许重复使用显式指定的 `-o` 路径来刷新最新报告，但程序绝不会覆盖输入的 URL 清单或 `<dir>/runs/` 中的任何历史快照。JSON 输出的 `schemaVersion` 为 `"0.8.0"`，`rounds` 按 `capturedAt` 时间顺序排列。每个页面条目记录 `url`、`finalUrl`、`counts`、`error`、`comparable`、`warnings`、`regressed` 与 `improved`，其中后两项为具体的检查项 ID 列表。

## 可选的本地 cron 定时任务

定时监测完全由用户按需自选。安装或运行 GEO Evidence 绝不会自动注册 cron、后台守护进程或任何系统计划任务。如需定期执行，可自行添加一条 cron 规则，每次触发运行一次 `monitor`，并使用 `node` 可执行文件的绝对路径、绝对工作目录和明确的本地文件路径。启用前请将下方所有占位路径替换为本机真实路径。

```cron
# 示例 每天本地时间 0900 执行一次，请先替换全部占位路径
0 9 * * * cd /absolute/path/to/geo-evidence && /absolute/path/to/node /absolute/path/to/geo-evidence/dist/cli.js monitor /absolute/path/to/private/urls.txt --history /absolute/path/to/private/monitor-history --concurrency 2 --fail-on-regression -f html -o /absolute/path/to/private/monitor-latest.html
```

请将 `--concurrency` 控制在 `1` 至 `8`（默认 `3`），且仅监测自己拥有或已获授权检查的站点。

## 对比规则与可比条件

- **仅比较相邻两轮。** 程序按规范化后的输入 URL 匹配连续两轮中的页面，并只通过 `diffReports` 计算差异。某页面首次出现的轮次作为基线（`comparable` 为 `null`）。
- **绝不跨缺口桥接。** 遇到轮次缺口或抓取错误时不会推断变化方向，程序也绝不会跳过缺失轮次、抓取错误或不可比轮次去和更早的快照强行对比。当相邻两轮均抓取成功时，`diffReports` 会正常比较不同时间戳的快照，如果规范化后的 `finalUrl` 发生变化、工具或结构版本不一致，或 `before.auditedAt` 晚于 `after.auditedAt`，则会抑制方向判定并附上 `warnings`。
- **区分页面抓取失败与技术检查失败。** 页面抓取失败（超时、网络错误或无效 URL）会记录 `error`，并将 `counts` 置为 `null`。页面成功返回但存在技术检查未通过时，`error` 为 `null`，且 `counts.fail` 大于 `0`。排查告警时应将两类情况分开处理。
- **按时间排序且不设 GEO 数值总分。** 历史记录始终按采集时间排序。报告只展示通过、警告、失败、信息项计数以及具体的退化与改善检查项 ID，不输出综合的 GEO 数值打分。

## 命令格式与退出码

```sh
geo-evidence monitor <urls.txt> --history <dir> [--concurrency 1-8] [--fail-on-regression] [-f text|json|html] [-o path]
geo-evidence history <dir> [-f text|json|html] [-o path]
```

| 退出码 | 含义 |
|---|---|
| `0` | `monitor` 完成且无批量抓取失败，同时未开启 `--fail-on-regression` 或最新一轮可比退化数为 `0`。只要历史目录有效，即使部分已存快照包含抓取错误或技术检查失败，`history` 也返回 `0`。 |
| `1` | 批次中存在任意页面抓取失败，或开启 `--fail-on-regression` 且最新一轮存在至少一项可比退化时，`monitor` 会先输出报告再返回 `1`。读取历史、保存快照或写入报告失败时同样返回 `1`。 |
| `2` | 命令用法错误、缺少必需参数或 `--history`、`--concurrency` 超出 `1` 至 `8` 范围，或指定了不支持的 `--format`。 |

## 本地隐私与边界说明

`<dir>/runs/` 中的快照保存了原始 `BatchReport` JSON，内含目标 URL、跳转落点、抓取检查结果与页面摘录。请将私有 URL 清单、历史目录和导出的报告保存在 `private/` 或 `reports/` 等本地忽略目录中，对外分享前先逐项核查。默认情况下，`monitor` 仅请求清单中的页面及对应域名的 `/robots.txt`、`/sitemap.xml` 与 `/llms.txt`（过程中也可能跟随 HTTP 重定向），不需要 API 密钥，也不连接任何模型接口。要检查同源子站点地图，请使用 `--sitemap-children`（范围 0 到 10，默认 0）。`history` 全程离线，未指定 `-o` 时不写入磁盘。

技术抓取监测只验证页面初始 HTML 和抓取控制文件向抓取端公开了什么，与 [v0.3](retesting.md) 的批量审计和差异对比保持一致。它不执行浏览器脚本，不调用 AI 模型，也不能证明技术改动影响了 AI 回答。请将技术信号与真实 AI 提及分开评估。如需跟踪多轮 AI 提及、有效推荐、错误推荐与官网引用变化，请先采集并人工复核回答，再按 [v0.5](trends.md) 与 [v0.6](collection.md) 的流程使用 `trend`。
