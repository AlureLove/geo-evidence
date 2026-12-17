# 手动记录

[English](../manual-recording.md) · [API 与手动观察](surfaces.md)

```sh
mkdir -p private
node dist/cli.js record examples/zh-CN/search/web-plan.csv -o private/recorder.html
```

打开本地 HTML 记录器，粘贴每条回答及其引用。下载备份，以便稍后继续。下载 `answers.json` 用于导入。每次记录后保存新的累计导出文件，并导入新目录。将下载的 `answers.json` 文件移至 `private/answers.json` 后再导入。

```sh
node dist/cli.js import examples/zh-CN/search/web-plan.csv private/answers.json --partial -o private/round-01
```

默认情况下，每个计划内的 `run_id` 在 JSON 数组中只出现一次。使用 `--partial` 时，缺失的 ID 会在 `runs.csv` 中保留为 `not_run`。每条观测记录都必须包含带时区的 `run_at`。有效观测记录需要提供原始回答。若为 `error` 或 `incomparable`，请提供 `run_status` 和原因（`reason`）。

[效果评估](measurement.md)
