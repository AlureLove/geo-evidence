# 同一套问题，多个模型，多轮观察

[English](../trends.md)

假设你在看一个产品的周报。连续两周，六条符合条件的回答中都有三条正确推荐了产品。如果就此判断“没有变化”，就会漏掉两个模型走向相反的事实。

## 使用合成测试样例离线验证命令

以下命令使用 `test/fixtures/zh-CN/field-notes/` 下的**合成测试样例**（仅用于验证 `matrix --dry-run` 与多轮 `trend` 计算逻辑的测试输入，区别于 [Gemini A/B 轮研究](gemini-baseline.md)与 `examples/self-test/` 中的真实案例证据）。在仓库根目录用 Node.js 22.14 或更高版本执行 `npm ci` 和 `npm run build`。下面的命令都可以离线运行。

```sh
node dist/cli.js matrix test/fixtures/zh-CN/field-notes/plan.csv --targets test/fixtures/zh-CN/field-notes/history/targets.json --dry-run
mkdir -p reports
node dist/cli.js trend test/fixtures/zh-CN/field-notes/history/2026-11-01.csv \
  test/fixtures/zh-CN/field-notes/history/2026-11-08.csv \
  test/fixtures/zh-CN/field-notes/history/2026-11-15.csv -f html -o reports/trend.html
```

预览应有 2 个模型，每个 5 次，共 10 次计划请求。打开 `reports/trend.html`，核对有效推荐与错误推荐的分母。

| 轮次 | cedar 有效推荐 | birch 有效推荐 | 总体有效推荐 | 总体错误推荐 |
|---|---:|---:|---:|---:|
| [11 月 1 日](../../test/fixtures/zh-CN/field-notes/history/2026-11-01.csv) | 1/3 | 2/3 | 3/6 | 0/2 |
| [11 月 8 日](../../test/fixtures/zh-CN/field-notes/history/2026-11-08.csv) | 2/3 | 1/3 | 3/6 | 1/2 |
| [11 月 15 日](../../test/fixtures/zh-CN/field-notes/history/2026-11-15.csv) | 2/3 | 2/3 | 4/6 | 0/2 |

样例用两组虚构的模型名重组了[既有的十条回答](../../test/fixtures/zh-CN/field-notes/answers.csv)。每一行的 `answer_evidence_path` 指向原文和编号。11 月 8 日的 `t1-A5` 对应 B5，推荐了不支持 Windows 的应用。检查表格里的反例题，可以发现这个错误在下一轮消失了。样例仅用于复算，不能据此评价真实服务。

## 准备自己的采集

1. 把[计划表](../../test/fixtures/zh-CN/field-notes/plan.csv)和[目标清单](../../test/fixtures/zh-CN/field-notes/history/targets.json)复制到私有目录，替换示例值。先固定题目、业务事实、限制与评判规则。
2. 保留 30 列表头。每行是一道题的一次计划运行。使用同一个轮次编号、题库版本和一组占位平台及模型，填写 `product_surface=api` 和 `new_session=yes`。每次重复都分配唯一的 `run_id`。下一轮更换 `campaign_id`，如题库不变就保留 `prompt_set_version`。
3. 每个目标填写平台、模型和完整的受信任接口地址。同一平台可有多个不同模型。接口沿用 [v0.4 请求及响应格式](measurement.md)。搜索、位置和个性化条件仍由采集者核对。
4. 先预览目标和请求数。只有确认题目可以发送、清单内每个地址可信、密钥归属正确且费用可接受后，才执行实采。

```json
[
  {
    "platform": "example",
    "model": "replace-with-model-id",
    "endpoint": "https://provider.example/v1/chat/completions",
    "keyEnv": "GEO_EXAMPLE_API_KEY"
  }
]
```

`keyEnv` 填本机环境变量名，格式为 `GEO_<名称>_API_KEY`，名称仅用大写英文字母、数字和下划线。密钥通过本地环境注入。不要把密钥写入清单或 URL。指定的接口会收到对应的 Bearer 令牌，执行前请逐项检查清单来源及目标域名。无需鉴权时省略该项，不会继承单接口采集的 `GEO_API_KEY`。预览无需密钥，不请求接口，也不会检查服务是否可用。

```sh
node dist/cli.js matrix private/plan.csv --targets private/targets.json --dry-run
# 核对请求总数和接口地址后执行，使用新目录
node dist/cli.js matrix private/plan.csv --targets private/targets.json -o private/week-1
```

每个目标按计划行顺序各请求一次，原运行号加 `t1-`、`t2-` 等前缀。程序逐条保存 `runs.csv` 和 `answers/`。服务失败时保留失败状态并继续其他行，结束码为 1，不自动重试。原始回答需单独留档。复制记录表为 `reviewed.csv`，核对每行实际返回的模型、引用与事实，按[判定方法](../../skills/geo-evidence/references/zh-CN/measurement.md)完成标注。若模型或条件不符合计划，标为 `incomparable`。

## 读懂历史报告

```sh
node dist/cli.js trend private/week-1/reviewed.csv private/week-2/reviewed.csv private/week-3/reviewed.csv
```

- 至少提供两份已复核的 CSV。每份一个轮次，编号各不相同，按时间从早到晚列出。程序按输入顺序比较。文件名不决定顺序。
- 报告先按全部有效回答或事实汇总，再按平台和模型分别计算。分母见[六项指标说明](measurement.md)。相同运行号可跨轮重复，追溯时同时核对轮次。
- 百分点变化只对相邻轮计算。模型新增、退出或缺测时，总体样本构成已变，仍然可以查看连续参测且条件一致的模型。中间缺一轮时，重新出现的模型要等下一轮才能比较。
- 题目、条件、重复数、预期事实不一致，样本不完整或时间倒置时，相关对比会附警告。未知判断影响对应指标。无分母或无法比较时，变化留空或显示 N/A，不能当成零。
- 使用 `-f json` 导出结构化结果，使用 `-f html -o reports/trend.html` 保存离线报告。历史由你保存的 CSV 构成，不需要数据库或后台任务。采集者仍需记录发布时间、活动与其他干扰因素，不能从前后差值推断因果。
