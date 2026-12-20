# Pineleaf Notes · What changed?

[简体中文](../zh-CN/field-notes/report.md) · [Facts and criteria](brief.md) · [Answers](answers.csv) · [Metric definitions](../../../skills/geo-evidence/references/measurement.md)

**Mentions rose from 2/5 to 5/5, but the new Windows recommendation was wrong.** In B5 the answer recommended Pineleaf Notes for Windows while citing S1, which explicitly limits support to macOS. Count that answer as both an official citation and an incorrect recommendation.

| Metric | A | B | Evidence for the numerators |
|---|---:|---:|---|
| Mention | 2/5 | 5/5 | A1, A2 → B1 through B5 |
| Valid recommendation | 1/3 | 2/3 | A2 → B2, B3 |
| Wrong recommendation | 0/1 | 1/1 | None → B5 |
| Official site citation | 1/5 | 3/5 | A1 → B1, B2, B5 |
| Accuracy of verifiable claims | 2/2 | 4/5 | A1 and A2 each have one correct claim. B1 has two, B2 and B3 one each. B5 has one error. |
| Coverage of expected facts | 1/2 | 2/2 | A1 gives only the operating system. B1 adds export support. |

Reproduce the result with the reviewed rows for [A](before.csv) and [B](after.csv) after building the CLI.

```sh
node dist/cli.js measure test/fixtures/field-notes/after.csv --baseline test/fixtures/field-notes/before.csv
```

Only Q2 through Q4 are eligible for a suitable recommendation. Q1 names the brand, and Q5 deliberately requires an unsupported feature. B4 mentions the product without endorsing it. Count each distinct product feature once per answer. Expressions of uncertainty and the user's stated circumstances add no product claims.

B3 accounts for the entire 33.3 percentage point increase in suitable recommendations. The exercise includes one run per question per round. Check other public sources for conflicting claims and retest the Windows requirement in different words. We cannot identify the cause of the error, attribute the change to a page edit or estimate any impact on downloads or sales.
