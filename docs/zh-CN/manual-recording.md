# 手动记录

[English](../manual-recording.md) · [API 与手动观察](surfaces.md)

从单题空白网页计划 [`examples/first-run/plan.csv`](../../examples/first-run/plan.csv) 开始（取自 [`examples/self-test/plan.csv`](../../examples/self-test/plan.csv) 的 `B1`，配置为 `gemini`/`unknown`、`web`/`auto`，不含预填结果）。用于自己项目时，先复制到私有目录，替换为自己的题目，并为每次尝试分配唯一的 `run_id`。保持原计划不变，每轮只测一种界面（`web` 或 `app`），`run_status` 留空或填 `not_run`。以下命令在完成构建的源码目录中运行。

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

在本地打开 `first-question.html`。把提示词复制到目标产品的新会话中，再将真实回答原文和每行一条的引用链接粘贴到记录器。核对时间与搜索设置，无法观察搜索是否触发时选择**未知**。保存当前结果后进入下一题。结合 `B1` 与 [`LICENSE`](../../LICENSE) 的完整上手步骤见[首次上手指南（英文）](../../examples/first-run/README.md)。

| 实际情况 | 记录方式 |
|---|---|
| 服务给出了回答，包括合理拒答或“不知道” | 有效（`valid`）。保留原始文本以便复核。 |
| 超时或服务故障导致无法得到可用回答 | 错误（`error`）。填写原因。 |
| 服务使用了不同条件 | 不可比（`incomparable`）。记录原因并保留已有回答。 |
| 想稍后再处理该题 | 暂时跳过。该行保持待处理状态。 |

`error` 和 `incomparable` 填写的原因会作为 `run_reason` 写入 `runs.csv`，并显示在 `measure` 报告中，请注意保密，不要写入敏感信息。

## 暂停与继续

当同一浏览器的存储可用时，页面会在本地保存草稿，并在重新打开时提示恢复同一活动的匹配草稿。移动页面、更换浏览器或清理存储前，请先**下载备份**。**恢复备份**会校验计划，确认后按行恢复新版备份中的匹配项。若要使用旧版备份，须先在由原计划生成的新记录页中恢复，再下载一份新备份。请将页面、浏览器存储、备份和导出文件视为私有数据，每次只在一个标签页中操作。

**下载 answers.json** 会包含所有已完成的观测记录（包括失败项），新版记录器会为每条答案写入 `run_hash`，用于校验题目和运行条件。草稿和暂时跳过的题目保留在备份中。已完成的记录如果再次编辑，必须重新保存后才能导出。将下载的文件移至 `private/answers.json` 后，再生成快照。

```sh
mkdir -p private
node dist/cli.js import examples/first-run/plan.csv private/answers.json --partial -o private/round-01
```

快照会按计划顺序保留全部行。缺失的 ID 会在 `runs.csv` 中保留为 `not_run`，不会凭空生成时间或证据文件。重复和未知 ID 仍会导入失败，且 `--partial` 不接受空数组。可在原记录器中继续，或恢复备份后重新下载新的累计导出文件。每次导入都会写入**新目录**，不会合并此前的人工复核标签。全部完成后去掉 `--partial` 运行导入，以校验完整性。

```sh
node dist/cli.js import examples/first-run/plan.csv private/answers.json -o private/round-02
```

## 不使用记录器直接导入

JSON 数组可以混用[合成测试样例的回答格式](../../test/fixtures/zh-CN/search/web-answers.json)（配套两题测试样例 [`test/fixtures/zh-CN/search/web-plan.csv`](../../test/fixtures/zh-CN/search/web-plan.csv)，仅作测试输入参考，并非真实案例证据）与显式结果状态。导入缺少 `run_hash` 的旧文件或手工编写的数组时会给出警告，须自行核对题目和运行条件。每条观测记录都必须包含带时区的 `run_at`。省略 `run_status` 默认视为 `valid`。`error` 和 `incomparable` 观测记录必须提供非空 `reason`，该原因会保存在对应编号的证据文件中，并作为 `run_reason` 写入 `runs.csv` 且显示在 `measure` 报告中，请注意保密。

```json
[
  {"run_id":"A1","run_at":"2026-11-01T10:00:00Z","answer":"It runs on macOS."},
  {"run_id":"A2","run_at":"2026-11-01T10:01:00Z","run_status":"error","reason":"Service unavailable"}
]
```

## 评估前复核

复制 `runs.csv`，对照核实过的事实（例如针对 `B1` 核对 [`LICENSE`](../../LICENSE)）[复核有效回答](measurement.md)。保留被排除的行。只有有效回答计入回答指标，未完成的轮次不会触发对比。不同界面请分别运行 `measure`。合并了多种界面的旧 CSV 须先拆分。多行人工复核字段格式可参考[已复核测试样例](../../test/fixtures/search/web-reviewed.csv)。
