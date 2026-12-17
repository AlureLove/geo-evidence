# 改版复测与批量审计

[English](../retesting.md)

维护网站时，先选出对业务有影响的页面，记录改动前的证据。改动后对照同一批 URL，把真正的变化、采集失败和需要人工核实的情况分开。

## 交付顺序与验收

| 场景 | 交付内容 | 如何判断通过 |
|---|---|---|
| 单页复测 | `diff before.json after.json` 离线读取两份单页审计报告 | 按检查 ID 对齐，忽略报告耗时、时间戳和对象键顺序。保留相同状态下的证据变化。输入损坏时给出错误。 |
| 批量查漏 | `batch urls.txt --concurrency 3` 按清单执行单页审计 | 并发有上限，去重并保持输入顺序。无效地址、超时或某页失败不丢失其余结果。 |
| 渲染对照 | `render <url> --wait-ms 1000` 对照一次浏览器访问中的文档响应与 DOM | 脚本新增的标题和链接能定位到检查项。显示浏览器版本、等待条件和落地地址，标出地址变更。 |
| 跨版本与分发 | 保留 `audit` 命令、16 项检查和原有单页格式 | 验证 v0.2 文件可读，离线报告转义网页输入，安装包在独立目录可运行，普通审计无需安装浏览器。 |

## 用法

以下示例在已构建的仓库根目录运行。将示例网址换成你有权检查的地址，使用新的输出文件名保留基线。

```sh
mkdir -p reports
node dist/cli.js audit https://example.com/ -f json -o reports/before.json
# 发布网页改动后再采集第二份
node dist/cli.js audit https://example.com/ -f json -o reports/after.json
node dist/cli.js diff reports/before.json reports/after.json -f html -o reports/change.html
printf '%s\n' 'https://example.com/' 'https://example.org/' > reports/urls.txt
node dist/cli.js batch reports/urls.txt --concurrency 2 -f json -o reports/batch.json
node dist/cli.js render https://example.com/ --wait-ms 1500 -f html -o reports/render.html
```

### 如何看差异

- `diff` 只接收两份 `audit --format json` 结果。先看 `warnings` 和 `comparable`。最终网址、工具版本或报告格式版本不同，或前后时间颠倒时，保留变化但暂停改善与退化判断。
- 可比时才对 `fail → warn → pass` 的状态变化判断方向。涉及 `info`、新增或消失的检查项要看具体证据。比如移除了访问限制和抓取规则请求失败，都可能让一条原有的限制消失，含义不同。
- `batch` 每行一个 HTTP(S) URL。忽略空行和以 `#` 开头的注释，忽略片段标识并保留查询参数。并发参数控制同时处理的页面数，默认 3，范围 1 至 8。同一批次内，最终同源的页面可复用 `robots.txt`、`sitemap.xml` 和 `llms.txt` 的缓存响应。每个 URL 仍会单独评估。结果中的成功条目包含独立的 `report`，需要比较时按 URL 取出对应报告。
- `render` 使用本机安装的 Chrome，也可通过 `--browser-path` 指定兼容的 Chromium 可执行文件。页面会运行脚本并请求子资源，仅在可信页面使用。默认在 DOMContentLoaded 后等待 1000 毫秒，范围 0 至 10000。它对照 12 个页面检查项，不另做三个站点文件的探测。页面内容一直变化时，记录对照条件，再人工核查。

## 验收边界

四个命令都支持 `--format text|json|html` 与 `--output`。完成审计返回 0，即使报告中有失败项。参数有误返回 2，读取报告、请求页面、启动浏览器或写入失败返回 1。批量任务存在失败行时先输出完整结果再返回 1。

报告可能含路径、联系方式和网页摘录。对外分享前核查内容。保持网址、语言、版本和等待条件可比，先验证页面上的关键事实，再按[测量方法](../../skills/geo-evidence/references/zh-CN/measurement.md)检验推荐效果。本版不自动查询模型、不沿链接爬站，也不根据技术结果预测流量或销量。
