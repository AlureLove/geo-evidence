# Record web or app answers offline

[简体中文](zh-CN/manual-recording.md)

Start with a copy of the [two-question plan](../examples/search/web-plan.csv). Use a unique `run_id` for each attempt. Keep the original plan unchanged, with one surface per round. Mark the surface `web` or `app` and keep `run_status` blank or `not_run`. The commands below run from a built checkout.

```sh
mkdir -p private
node dist/cli.js record examples/search/web-plan.csv -o private/recorder.html
```

Open the HTML file locally. Copy the prompt into the intended product, then paste the reply and one citation URL per line into the recorder. Check the time and search setting. Choose **Unknown** when search was not observable. Save the result to advance.

| What happened | What to record |
|---|---|
| The service answered, including a genuine refusal or “I don't know” | Valid. Keep the actual text for review. |
| A timeout or outage prevented a usable answer | Error. Give a reason. |
| The service used different conditions | Incomparable. Record why and keep any answer you have. |
| You want to come back to this question | Skip for now. The row remains pending. |

## Pause and resume

The page saves drafts in this browser when storage is available. **Download backup** before moving the page, changing browsers or clearing storage. **Restore backup** checks the plan and replaces the current work after confirmation. Treat the page, browser storage, backups and exports as private. Work in one tab at a time.

**Download answers.json** includes every completed observation, including failures. Drafts and temporary skips stay in the backup. Save edits again before exporting. Move the download to `private/answers.json`, then create a snapshot.

```sh
node dist/cli.js import examples/search/web-plan.csv private/answers.json --partial -o private/round-01
```

The snapshot keeps all rows in plan order. Missing IDs become `not_run` with no invented time or evidence file. Duplicate and unknown IDs still fail. Continue in the same recorder or restore its backup, then download the cumulative set again. Each import writes a **new directory**. It does not merge earlier review labels. When finished, omit `--partial` to check completeness.

```sh
node dist/cli.js import examples/search/web-plan.csv private/answers.json -o private/round-02
```

## Import without the recorder

A JSON array can mix the original [answer format](../examples/search/web-answers.json) with explicit outcomes. Each observation needs a timestamp with a time zone. Omitting `run_status` means `valid`. Failures and incomparable observations require a nonempty `reason`, saved in the numbered evidence file.

```json
[
  {"run_id":"A1","run_at":"2026-11-01T10:00:00Z","answer":"It runs on macOS."},
  {"run_id":"A2","run_at":"2026-11-01T10:01:00Z","run_status":"error","reason":"Service unavailable"}
]
```

## Review before measuring

Copy `runs.csv` and [review the valid answers](measurement.md) against verified facts. Keep the excluded rows. Only valid answers enter response metrics. Incomplete rounds suppress comparisons. Run `measure` separately for each surface. Older CSVs that pooled surfaces must be split first. See the [reviewed example](../examples/search/web-reviewed.csv).
