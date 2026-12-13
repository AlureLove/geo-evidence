# 评审 GEO 主张

用下表区分证据能说明什么，以及还要验证什么。

## 可复用的判断

| 常见说法 | 如何处理 |
|---|---|
| curl 设置 GPTBot 就是 ChatGPT 搜索实测 | 只记录为模拟 UA 的响应测试。GPTBot 与 OAI-SearchBot 职责不同。真实结果另测 |
| AI 只读取首个字节，所有 AI 都不执行 JS | 改为检查初始 HTML 与渲染后内容，按目标平台能力判断 |
| robots.txt 404 就不能被抓取 | 检查平台状态码语义。Google 通常视为没有抓取限制 |
| 开放更多训练爬虫就更容易被推荐 | 没有这种保证。训练与检索控制分开，不改变客户偏好 |
| 图片里的内容绝对不可能被 AI 识别 | 结论过度。提供核实后的文本能改善可访问性和可维护性 |
| llms.txt 是所有 AI 都优先使用的标准 | 属提案及部分工具实践，采用与排名效果分别查证 |
| Schema 越多越好／FAQ 必然提分 | 只加适用且真实的标记。平台支持、用户价值、排名效果分开 |
| 没有中文 URL 就不可能被中文 AI 引用 | 独立译文有访问价值，但跨语言引用也可能发生 |
| 字符数或页面数增加就是 GEO 生效 | 只能辅助说明内容可读取／覆盖变化。需要独立推荐与业务证据 |
| 加权威来源能让所有网站可见性提升 115% | 原研究数字属于特定实验分组，不能外推为客户承诺 |

优先核实产品自己的文档。研究结论要看时间、样本、指标和对照。平台行为会变，不把文章或供应商宣传当作永久规范。

## 来源与核实入口

- [Google AI 搜索优化指导](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)｜传统搜索基础仍适用。不能把 llms.txt 当 Google 排名工具。
- [llms.txt 提案](https://llmstxt.org/)｜用于理解文档导航与文本版本用途，不证明平台必读。
- [OpenAI 爬虫](https://developers.openai.com/api/docs/bots)｜核对搜索、训练和用户触发访问职责。
- [Google JS 渲染](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) 与 [robots 状态码](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec)｜核对真实访问机制。
- [Google 更新记录](https://developers.google.com/search/updates)｜2026-06-15 记录移除 FAQ 富结果文档，原因是相关展示已停止。FAQPage 词汇存在、内容有用和 Google 展示能力应分别判断。未来使用前重查。
- [GEO 原始论文](https://arxiv.org/html/2311.09735v3)｜表中 115.1% 对应原排序第五的来源，非全站通用平均收益。
- [Ahrefs 引用研究](https://ahrefs.com/blog/why-chatgpt-cites-pages/)｜检索候选、打开正文和最终引用应区分。统计随采样渠道变化。
- [SE Ranking llms.txt 研究](https://seranking.com/blog/llms-txt/) 与 [Mintlify 文档访问日志研究](https://www.mintlify.com/blog/how-often-do-llms-visit-llms-txt)｜部署／访问与引用收益不是同一指标。
- [Tw93 GEO 文章](https://tw93.fun/2026-05-01/ai-visibility.html)｜启发是整理有价值的事实和入口，个别效果推断须独立核查。
