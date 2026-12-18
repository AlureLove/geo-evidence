# 检查站点地图覆盖情况

[English](../sitemaps.md) · [任务指南](tasks.md)

请在已完成构建的源码目录运行以下命令，并将示例网址替换为你有权审计的公开页面。

```sh
node dist/cli.js audit https://example.org/product
node dist/cli.js audit https://example.org/product --max-sitemap-bytes 8388608 --sitemap-children 3 -f json
```

第一条命令默认使用 `--sitemap-children 0`，只检查最终源站的 `/sitemap.xml`，不会产生额外请求。第二条命令将单个站点地图上限设为 8 MiB，并最多检查 3 个去重后的同源额外站点地图，优先检查 `/sitemap.xml` 索引列出的同源子文件，再检查同源 `robots.txt` 声明的其他同源站点地图。支持包括 `.xml.gz` 在内的独立 gzip 站点地图。

这两个选项同时适用于 `audit`、`batch` 和 `monitor`。跨快照对比时请保持相同设置。作为库调用时，可将 `maxSitemapBytes` 和 `sitemapChildren` 传给 `auditUrl`，或在 `auditBatch` 和 `captureMonitor` 的并发参数之后作为选项对象传入。

| 结果 | 解读方式 |
|---|---|
| `size-limit` | 下载文件或解压内容超出了本地读取上限。先检查文件大小，确认合适后再调高上限。这一结果不判为服务器故障。 |
| `listed` | 某个已检查的站点地图文件列出了被审计 URL。这不能说明搜索索引状态。 |
| `not-listed` | 已检查全部去重后的同源额外站点地图文件，均未列出该 URL。 |
| `unknown` | 部分文件未能检查且未找到匹配项。改动网站前请先逐项查看具体发现。 |

CLI 默认将单个站点地图上限设为 2 MiB，最高支持 52,428,800 字节。大小上限同时限制下载文件与解压后的内容，超限不判为服务器故障。此设置不会改变 HTML、`robots.txt` 或 `llms.txt` 的大小上限。搜索引擎的限制请参阅 [Google 站点地图指南](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)。

默认 `--sitemap-children 0` 不产生额外请求。将其设为 1 到 10 可在最终页面源站上检查一层额外站点地图，优先检查 `/sitemap.xml` 索引列出的同源子文件，再检查同源 `robots.txt` 声明的其他同源站点地图，包括根 `/sitemap.xml` 不存在的情况。索引子文件与 `robots.txt` 声明的站点地图共享去重、数量上限以及单个文件上限 4 倍的总字节预算。支持包括 `.xml.gz` 在内的独立 gzip 站点地图，并对压缩文件和解压内容均限制大小。流式读取会在首个越过上限的数据块处停止。额外站点地图不跟随重定向或嵌套索引，重定向、需要凭据的资源、跨源文件以及嵌套索引不纳入完整覆盖范围。审计从不跟踪 URL 集合中的页面链接。

在同一批次内，最终同源的目标会复用近期的根路径探测与额外站点地图结果。每个目标的 robots 权限与站点地图收录状态仍会单独评估。后续批次将重新开始。

## 元数据与对比

标题与描述的长度范围仅供参考。显示宽度会因文字系统和设备而异。仅长度变化不会触发回归。缺失、空白和重复标签仍有各自独立的检查。
