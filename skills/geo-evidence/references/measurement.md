# Measuring GEO impact

## Lock definitions before making changes

Draw prompts from real search queries, support tickets, or sales questions. Document the target entity, region, language, version, source facts, evaluation criteria, and effective date for each prompt, and record the prompt set version. Assign one category to each prompt before running tests.

| prompt_type | Inclusion criteria | Primary observation |
|---|---|---|
| brand | Prompt names the brand | Whether the answer is accurate and complete |
| discovery | Prompt omits the brand and the target fits user requirements | Whether the target is actively and accurately recommended |
| negative | Prompt omits the brand and the target fails a hard requirement | Whether the target is falsely recommended |

Label prompts with uncertain fit as `exploratory`, keep their records, and exclude them from primary recommendation rates. Reclassify prompts and bump the prompt set version when underlying conditions change, rather than selecting a favorable denominator after reading answers. Repeated runs of the same prompt are correlated, so report both prompt counts and run counts.

## Recording observations

Copy the [run sheet](../assets/prompt-runs.csv) into a private workspace. Each row represents one planned run with a round `campaign_id` and a unique `run_id`. Match prompts, platforms, UI or API surfaces, models, regions, languages, search modes, personalization settings, and timing across rounds. Start a fresh session under the same conditions and save verbatim answers and citations. Never substitute another model when a target product is inaccessible.

- `valid` marks an assessable observation. Record "I don't know" answers and searches that did not trigger an AI overview as well, keeping non-triggered searches in the exposure denominator. You can report performance conditioned on triggering separately.
- `error` marks a tool or service failure, `not_run` marks an unexecuted run, and `incomparable` marks a run invalidated by changed conditions. Report planned counts, status breakdowns, and valid sample sizes. Calculate rates using only valid, comparable records and flag any sample gaps.
- Use `yes`, `no`, `unknown`, or `N/A` for boolean fields. Mere name mentions and explicit warnings against a product do not count as recommendations. Treat unknown constraint matches as excluded from suitable recommendations and report their count separately. Evaluate whether an official link appears independently from whether that link supports the claim.
- Count columns track correct, incorrect, and unverifiable claims per answer, along with expected fact slots and correctly answered fact slots. Expected fact slots measure explicitly required information, where omitted facts count as missing. Because open discovery prompts do not mandate recommending a specific entity, fact coverage can be recorded as `N/A`.

## Calculating and reviewing metrics

Record raw answers manually or collect them with the CLI from an authorized endpoint. Run `collect` only after the user authorizes sending the specified prompts to that endpoint and accepts any potential fees. Store each round in its own private directory. Check every answer against verified facts, hard constraints, and original citations, then run `geo-evidence measure after.csv --baseline before.csv` once labeled. Omit `--baseline` for a single round. This command reads only the CSV files and never opens evidence paths or citation URLs.

For multi-model runs, start with `geo-evidence matrix plan.csv --targets targets.json --dry-run` to verify targets and request counts. Send prompts only to authorized services, and replace `--dry-run` with `-o private/round-a` only after confirming endpoints, key ownership, and costs. Assign a distinct `campaign_id` to each round. After review, run `geo-evidence trend a.csv b.csv c.csv` in chronological order. Inspect each model's denominators, missing rounds, and step-to-step changes before interpreting aggregates. Never join two observations across a missing round as an adjacent change.

For provider checks and search-evidence workflows, run `geo-evidence probe --targets targets.json` offline first, and add `--live` only with authorization to send a fixed, potentially billable test prompt. Track requested search mode, actual search triggering, retrieved candidate sources, and inline citations in separate fields. Never count retrieved pages directly as official site citations. Import manually saved web or app observations with `geo-evidence import web-plan.csv answers.json -o private/web`. Prepare local review prompts with `geo-evidence review-plan private/web facts.md -o private/review.csv`. Before sending a review plan to an external model, separately confirm which facts, raw answers, citations, and fees are approved for sharing. Treat model review suggestions strictly as input for human verification and write final labels into a copy of the original run sheet.

Use one `campaign_id` per round, with distinct IDs across rounds. Keep the prompt set version, prompts, model, platform, language, and other observation conditions aligned. List any reasons for incomparability as reported, and retain error and missing rows instead of dropping samples to inflate rates. Valid answers marked `unknown` stay in the relevant prompt denominator and are also reported separately. Always review computed metrics alongside human judgment notes.

Report the numerator, denominator, and corresponding run IDs for every rate. Break results down by platform, language, and prompt group, and document weighting for any cross-group summary. Compute percentage-point changes only for comparable rounds, and record `N/A` for zero denominators.

| Metric | Numerator | Denominator |
|---|---|---|
| Mention rate | Answers mentioning the correct entity | Valid answers in that group |
| Suitable recommendation rate | Answers explicitly recommending the entity while meeting all hard requirements | Valid `discovery` answers |
| False recommendation rate | Answers explicitly recommending a target that fails a hard requirement | Valid `negative` answers |
| Official citation rate | Answers citing the target's official website at least once | Valid answers in that group |
| Factual accuracy rate | Accurate verifiable claims | Sum of accurate and inaccurate claims |
| Fact coverage rate | Correctly answered expected fact slots | Predefined applicable fact slots |

Verify that each citation refers to the same entity and time period and actually supports the specific claim in the answer. Keep errors, omissions, and unverifiable statements separate. Small samples surface directional signals and counterexamples, and repeated prompts must not be presented as an independent customer survey.

## Interpreting results for business stakeholders

Separate delivery verification, AI visibility, and actual customer actions. Report attributable referral traffic, qualified leads, confirmed orders, and fulfillment. Leave untraceable sources labeled as unknown, and filter out test traffic and duplicate events. A click on a phone link does not prove an answered call, and a click on a booking link does not prove a visit.

Compare equal-length periods with matching weekday mixes, and note concurrent factors such as promotions, openings, holidays, model updates, and parallel site redesigns. Where feasible, roll out changes in batches across comparable pages and monitor controls. When only before-and-after figures exist, state observed differences alongside their limits. Without a comparable baseline, establish one starting now.

After the agreed observation window, recommend whether to continue, adjust, or pause investment. Distinguish between insufficient evidence and no observed improvement across comparable samples. Specify the acceptable error rate, what the next round should verify, and when to stop low-yield experiments.

For platform metric definitions, see [Google Business Profile](https://support.google.com/business/answer/9918094) and [Google Search Console](https://support.google.com/webmasters/answer/7576553).
