# First Run Guide (No API Key)

This starter kit walks you through a real, hands-on first run of GEO Evidence starting from nothing, using Node.js 22.14+ and no API key. It is separate from the offline Round A / Round B case demo ([`geo-evidence demo`](../../README.md)).

## 1. Set up once from a source checkout

Clone the repository and build the CLI once before running the commands below:

```sh
git clone https://github.com/AlureLove/geo-evidence.git
cd geo-evidence
npm ci
npm run build
```

## 2. Run an online static page audit

Audit the public GEO Evidence site and save an offline HTML report:

```sh
node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html
```

*(Optional installed CLI alternative: run `npm install -g https://github.com/AlureLove/geo-evidence/releases/download/v0.16.0/geo-evidence-0.16.0.tgz`, then `geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html`.)*

Open `first-audit.html` in a browser. Inspect the initial static HTML, `robots.txt`, `sitemap.xml`, and `llms.txt` checks. This shows what the page exposes to static fetchers; it is **not** proof of search indexing or ranking.

## 3. Capture one manual web answer (`B1`)

[`plan.csv`](plan.csv) is a valid single-question blank web plan using prompt `B1` from [`examples/self-test/plan.csv`](../self-test/plan.csv):

> What open-source license does GEO Evidence use, and can teams modify and redistribute it?

It sets `platform=gemini`, `model=unknown`, `product_surface=web`, `search_mode=auto`, and `new_session=yes`, with `run_status=not_run` and no prefilled answers, timestamps, citations, or review outcomes.

From the same built source checkout, generate the offline HTML recorder:

```sh
node dist/cli.js record examples/first-run/plan.csv -o first-question.html
```

1. Open `first-question.html` locally in your browser (it makes no network requests).
2. Copy prompt `B1`, open a fresh Gemini web chat, and ask the question.
3. Paste the actual answer and any displayed citation URLs (one per line) into the recorder, record whether search was observable (`Yes`, `No`, or `Unknown`), save the row, and click **Download answers.json**.
4. Keep raw answers private inside a fresh folder and move the download with `mv -n` (no-clobber) so an existing export is never overwritten accidentally, then import into a new directory:

```sh
mkdir -p private/first-run-01
mv -n ~/Downloads/answers.json private/first-run-01/answers.json
node dist/cli.js import examples/first-run/plan.csv private/first-run-01/answers.json -o private/first-run-01/imported
```

If you repeat the exercise later, use a new folder (such as `private/first-run-02/`) so prior raw answers and imports stay untouched.

## 4. Verify the answer against repository facts

GEO Evidence never grades answers automatically. Open `private/first-run-01/imported/runs.csv` and the saved answer under `private/first-run-01/imported/answers/`, then verify claims by hand against [`LICENSE`](../../LICENSE):

- **License:** MIT License.
- **Modify and redistribute:** Permitted, provided the copyright notice and permission notice are included in copies or substantial portions of the software.
- **Project identity vs. name echo:** Confirm whether the answer actually identifies `AlureLove/geo-evidence` rather than merely echoing the phrase "GEO Evidence."
- **Citations:** Check whether any cited URL points to the official repository or `geo-evidence-y1u.pages.dev` and actually supports the claim.

Fill in the review columns on a copy of `runs.csv` before running `measure`. Keep web observations (`product_surface=web`) separate from API rounds (`product_surface=api`).

## 5. Repeat on your own public URL and question

1. Run an audit on your own public page:

```sh
node dist/cli.js audit https://your-site.example/ -f html -o my-audit.html
```

2. Copy [`plan.csv`](plan.csv) to `private/my-plan.csv`. Keep all 30 column headers, replace `campaign_id`, `prompt_set_version`, `prompt_id`, `prompt_text`, `locale`, `location_setting`, `platform`, `model`, `personalization_condition`, and `run_id` with your own question and conditions, and leave all execution and review columns blank (`run_status=not_run`).
3. Generate your own recorder (`node dist/cli.js record private/my-plan.csv -o private/my-recorder.html`), record the actual answer in a fresh chat, import it into a new directory, and verify every claim against your own published facts.

See [Manual recording](../../docs/manual-recording.md), [Task guides](../../docs/tasks.md), and the [Gemini Round A & B study](../../docs/gemini-baseline.md).
