# Record web or app answers offline

[简体中文](zh-CN/manual-recording.md)

Start with the single-question blank web plan [`examples/first-run/plan.csv`](../examples/first-run/plan.csv) (question `B1` from [`examples/self-test/plan.csv`](../examples/self-test/plan.csv), configured for `gemini`/`unknown` and `web`/`auto` with no prefilled outcomes). For your own round, copy it into a private directory, add your questions, and assign a unique `run_id` to each attempt. Keep the original plan unchanged, with one surface (`web` or `app`) per round and `run_status` blank or `not_run`. The commands below run from a built checkout.

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

Open `first-question.html` locally. Copy the prompt into a fresh chat in the intended product, then paste the actual reply and one citation URL per line into the recorder. Check the time and search setting. Choose **Unknown** when search was not observable. Save the result to advance. See the [first run guide](../examples/first-run/README.md) for a step-by-step walkthrough using `B1` and [`LICENSE`](../LICENSE).

| What happened | What to record |
|---|---|
| The service answered, including a genuine refusal or “I don't know” | Valid. Keep the actual text for review. |
| A timeout or outage prevented a usable answer | Error. Give a reason. |
| The service used different conditions | Incomparable. Record why and keep any answer you have. |
| You want to come back to this question | Skip for now. The row remains pending. |

Reasons for `error` and `incomparable` rows are written to `runs.csv` as `run_reason` and shown in `measure` reports. Keep confidential details out of those notes.

## Pause and resume

When browser storage is available, the page saves drafts in the same browser and prompts to recover matching drafts for the same campaign. **Download backup** before moving the page, changing browsers, or clearing storage. **Restore backup** checks the plan and, after confirmation, restores matching rows from a current backup row by row. For an older backup, restore it first in a new recorder generated from the original plan, then download a new backup. Treat the page, browser storage, backups, and exports as private. Work in one tab at a time.

**Download answers.json** includes every completed observation, including failures, and writes a `run_hash` on each answer to verify the prompt and run conditions. Drafts and temporary skips stay in the backup. If you edit a completed row, save it again before exporting. Move the download to `private/answers.json`, then create a snapshot.

```sh
mkdir -p private
node dist/cli.js import examples/first-run/plan.csv private/answers.json --partial -o private/round-01
```

The snapshot keeps all rows in plan order. Missing IDs become `not_run` with no invented time or evidence file. Duplicate and unknown IDs still fail, and `--partial` does not accept an empty array. Continue in the same recorder or restore its backup, then download the cumulative set again. Each import writes a **new directory**. It does not merge earlier review labels. When finished, omit `--partial` to check completeness.

```sh
node dist/cli.js import examples/first-run/plan.csv private/answers.json -o private/round-02
```

## Import without the recorder

A JSON array can mix the [synthetic test fixture answer format](../test/fixtures/search/web-answers.json) (paired with the two-row test fixture [`test/fixtures/search/web-plan.csv`](../test/fixtures/search/web-plan.csv), which is a synthetic test input rather than real case evidence) with explicit outcomes. Importing an older file or a hand-written JSON array without `run_hash` prints a warning, so verify the prompt and run conditions yourself. Each observation needs a timestamp with a time zone. Omitting `run_status` means `valid`. Failures (`error`) and `incomparable` observations require a nonempty `reason`, which is saved in the numbered evidence file, written to `runs.csv` as `run_reason`, and shown in `measure` reports, so treat it as confidential.

```json
[
  {"run_id":"A1","run_at":"2026-11-01T10:00:00Z","answer":"It runs on macOS."},
  {"run_id":"A2","run_at":"2026-11-01T10:01:00Z","run_status":"error","reason":"Service unavailable"}
]
```

## Review before measuring

Copy `runs.csv` and [review the valid answers](measurement.md) against verified facts (such as [`LICENSE`](../LICENSE) for `B1`). Keep the excluded rows. Only valid answers enter response metrics. Incomplete rounds suppress comparisons. Run `measure` separately for each surface. Older CSVs that pooled surfaces must be split first. For a synthetic multi-row schema reference, see the [reviewed test fixture](../test/fixtures/search/web-reviewed.csv).
