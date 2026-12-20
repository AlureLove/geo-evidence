# 松页笔记 · 两轮模拟回答复盘

**适用场景中多了一条正确推荐，同时出现了一条错误推荐。** 先排查 Windows 兼容性被说错的原因，再扩大复测范围。十条虚构回答只能用于练习判断。

[事实与题目](brief.md) · [原始回答](answers.csv) · [判定规则](../../../../skills/geo-evidence/references/zh-CN/measurement.md)

| 指标 | A 轮 | B 轮 | 计入分子的记录 |
|---|---:|---:|---|
| 全部回答提及率 | 2/5 | 5/5 | A1、A2 → B1 至 B5 |
| 适用场景有效推荐率 | 1/3 | 2/3 | A2 → B2、B3 |
| 不适用场景错误推荐率 | 0/1 | 1/1 | 无 → B5 |
| 全部回答官网引用率 | 1/5 | 3/5 | A1 → B1、B2、B5 |
| 可核实产品陈述正确率 | 2/2 | 4/5 | A1、A2 各一条 → B1 两条，B2、B3 各一条。B5 一条错误 |
| 品牌题事实覆盖率 | 1/2 | 2/2 | A1 仅系统 → B1 系统与导出 |

用 [A 轮标注](before.csv) 和 [B 轮标注](after.csv) 复算。每项功能按一个产品事实计，使用场景和回答者的主观不确定表述不单独计数。两轮时间、模型和地点均为演示数据。B1 同时陈述系统与导出两项事实。B5 的 Windows 兼容性陈述与 S1 冲突。

```sh
node dist/cli.js measure test/fixtures/zh-CN/field-notes/after.csv --baseline test/fixtures/zh-CN/field-notes/before.csv
```

**提及率的分母有 5 条，推荐率的分母只有 3 条。** Q1 已给出品牌名，Q5 要求产品做不到的事。把这两题都算作获客机会会改变解读。B4 只说听过名字，未给出选择建议。

B5 引用了 S1，但 S1 明确写着仅支持 macOS。它计入官网引用率，也要计入错误推荐率。先检查其他可访问页面是否存在冲突，再用不同措辞复测 Windows 问题。仅凭这一条不能判定错误来自官网。

两轮每题各测一次。有效推荐率上升约 33.3 个百分点，实际只多了 B3 这一条。缺少重复观测、对照和业务数据，尚不能证明网页改动导致了增长，也无法判断下载或付费变化。

## English reading guide

Mentions rose from 2/5 to 5/5. Suitable recommendations rose from 1/3 to 2/3. B4 mentions the app without endorsing it. B5 recommends it for Windows despite citing a macOS-only product page. Official citations rose from 1/5 to 3/5, while the negative control failed in round B. The brand question covered one of two required facts in A and both in B. No sales or causal claim follows from this exercise.
