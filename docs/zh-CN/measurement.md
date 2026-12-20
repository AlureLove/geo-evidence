# 从原始回答到可复查的指标

[English](../measurement.md)

引用官网不等于推荐产品。在本项目的 Gemini B 轮自测中，`D1-r3` 引用了我们的英文页面审计指南（[`https://geo-evidence-y1u.pages.dev/guides/page-audit/`](https://geo-evidence-y1u.pages.dev/guides/page-audit/)），但推荐的是另一款工具——因此它计入官方引用（`12/27`），而**不计入**对 GEO Evidence 的推荐（`8/12`）。评分前应先将准确提及、有效推荐、错误推荐、官方引用与具体事实分开核查，再确认各轮观测条件与样本完整度是否一致。

## 先运行真实案例离线演示

在仓库根目录执行 `npm ci` 和 `npm run build` 后（或直接使用已安装的 `geo-evidence` 命令），可离线查看脱敏后的 A 轮（`v0.9.0`，2026-12-14 JST）与 B 轮（`v0.15.2`，2026-12-20 JST）自测结果（[`examples/self-test/round-a.csv`](../../examples/self-test/round-a.csv) 与 [`examples/self-test/round-b.csv`](../../examples/self-test/round-b.csv)），不含原始回答，也无需 API 密钥：

```sh
geo-evidence demo -f html -o case.html
# 或从已构建的源码目录运行：
node dist/cli.js demo -f html -o case.html
```

B 轮包含 3 次发现题超时（`27/30` 有效对 `30/30`），残缺样本不可直接对比，不提供差值或因果结论。完整记录见 [Gemini A/B 轮研究](gemini-baseline.md)。

## 合成测试样例复算（松页笔记）

如需使用一组完整的**合成测试样例**（区别于真实案例证据）复算指标分子分母、陈述级事实准确率及 `B5` 错误推荐边界情况，可运行[虚构产品事实](../../test/fixtures/zh-CN/field-notes/brief.md)与[十条模拟回答](../../test/fixtures/zh-CN/field-notes/answers.csv)对应的测试输入：

```sh
mkdir -p reports
node dist/cli.js measure test/fixtures/zh-CN/field-notes/after.csv --baseline test/fixtures/zh-CN/field-notes/before.csv
node dist/cli.js measure test/fixtures/zh-CN/field-notes/after.csv --baseline test/fixtures/zh-CN/field-notes/before.csv -f html -o reports/answers.html
```

| 指标 | A 轮 | B 轮 | 分母 |
|---|---|---|---|
| 品牌提及率 | 2/5 | 5/5 | 全部有效回答 |
| 有效推荐率 | 1/3 | 2/3 | 适用的非品牌题 `discovery` 有效回答 |
| 错误推荐率 | 0/1 | 1/1 | 明确不适用的 `negative` 有效回答 |
| 官网引用率 | 1/5 | 3/5 | 全部有效回答 |
| 事实正确率 | 2/2 | 4/5 | 正确与错误的可核实陈述总数 |
| 事实覆盖率 | 1/2 | 2/2 | 预先约定、适用的事实总数 |

推荐率提高约 33.3 个百分点，只多了 B3 这一条。B4 仅提及品牌。B5 引用了官网却声称应用支持 Windows，计入官网引用、错误推荐和错误陈述三个位置。一个回答可以有多条陈述，事实正确率按陈述数汇总。样本量很小，无法证明网站改动带来了销售增长。

## 建立自己的题库

复制[空白模板](../../skills/geo-evidence/assets/prompt-runs.csv)或[采集示例](../../test/fixtures/zh-CN/field-notes/plan.csv)，保留 30 列标题，使用 UTF-8 CSV。每行对应一次计划运行，重复问题使用不同的 `run_id`。在采集前写下业务事实、必需条件和每题预期事实，防止看到答案才挑选有利样本。

| 字段 | 填写方式 |
|---|---|
| `campaign_id`、`prompt_set_version`、`run_id` | 每轮一个轮次号，跨轮保持题库版本一致。运行号在文件内唯一。 |
| `prompt_id`、`prompt_text`、`prompt_type` | 保持题号和原文。品牌题用 brand，符合约束的非品牌题用 discovery，明确不符合用 negative，未确定用 exploratory。 |
| `locale`、`location_setting`、`platform`、`model` | 记录语言、地区、平台和模型。区分不同市场的题目。 |
| `product_surface`、`search_mode`、`personalization_condition`、`new_session` | 标明界面或 API、联网与个性化条件。自动采集使用独立消息，填 yes。 |
| `run_at`、`run_status`、`search_or_ai_triggered` | 留存带时区的时间、运行状态和实际触发情况。未执行用 not_run，采集失败用 error，条件不可比用 incomparable。 |
| `answer_evidence_path`、`citation_urls`、`review_notes` | 保留证据位置、原始引用及判定理由。手工记录可引用私有存档。 |

## 选择采集方式

**手工记录**适合搜索界面和多平台观察。保存每条回答和引用，按同一份表记录。拒答或“不知道”若是平台真实返回的可判断结果，保留为 valid。超时或服务故障记为 error。

**接口采集**适合支持以下请求和响应结构的服务。替换示例中的问题、平台和模型，将 `CHAT_ENDPOINT` 设成完整的受信任地址。目录须为新路径。需要鉴权时从安全的本地配置注入 `GEO_API_KEY`，它将作为 Bearer 令牌发往所选接口。勿把密钥写入网址或表格。

```sh
mkdir -p private
cp test/fixtures/zh-CN/field-notes/plan.csv private/plan.csv
# 用自己的题目与模型替换示例值，确认请求费用及数据授权后运行
node dist/cli.js collect private/plan.csv --endpoint "$CHAT_ENDPOINT" -o private/round-a
```

每行发送一次独立 POST。请求只含 `model` 和 `messages`，消息数组中只有一条 `role=user` 的原始问题。接口应在 `choices[0].message.content` 返回非空文本。使用 HTTPS，本机回环地址可用 HTTP。关闭自动重试，避免重复计费。界面、搜索、位置和个性化列用于记录条件，不会替你配置提供方。使用 API 结果时明确标注来源。

采集目录包含 `runs.csv` 和 `answers/`。不要直接把采集结果当成已评审数据。核对实际返回模型和设置，保存原始文件，复制一份 CSV 做标注。若有失败行，保留原记录，后续另建补测计划。输出含原始回答和网址，分享前核查隐私。打开外来 CSV 时将字段按纯文本导入。

## 人工判定和对照

- 对有效行标注 `brand_mentioned`、`explicitly_recommended`、`official_site_cited`。取值为 yes、no、unknown。把同名实体、列举、明确推荐和劝退区分开。第三方引用另记 `third_party_cited`。
- 明确推荐后，按所有硬要求填写 `constraints_match`。不适用时填 N/A。适用场景同时满足明确推荐与约束匹配才计入有效推荐。反例题同时满足明确推荐与约束不匹配才算错误推荐。
- `expected_fact_slots` 与 `correct_fact_slots` 成对填写。逐项统计 `correct_claims`、`incorrect_claims` 和 `unverifiable_claims`。无法核实单列。未评估的计数留空，不把缺失记成正确。
- 仅 valid 行计入相应分母，未知判断保留在分母中并单列。零分母显示 N/A。汇总按有效运行或事实加权，结合平台、语言、题型分组检查样本构成。

```sh
node dist/cli.js measure private/round-a/reviewed.csv -f json -o reports/baseline.json
node dist/cli.js measure private/round-b/reviewed.csv --baseline private/round-a/reviewed.csv -f html -o reports/comparison.html
```

`measure` 只解析本地 CSV。前后条件、题目或重复次数不一致，存在采集缺口或时间颠倒时，检查警告并暂停方向判断。先看分母和回答编号，再看百分点变化。详见[测量方法](../../skills/geo-evidence/references/zh-CN/measurement.md)。

## 开发验收

1. 使用固定两轮回答复算上表，回溯 B4 和 B5，验证缺失分母及条件变化。
2. 使用本地模拟接口核对逐条请求、原文保留、错误隔离、密钥处理和输出目录保护。未标注的有效回答不能产生正式指标。
3. 验证 JSON、终端和离线 HTML，确认输入不会执行脚本，报告不覆盖源数据。保留 v0.3 的四个命令及旧报告兼容性。
