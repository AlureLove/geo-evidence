import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { parseRuns, previewMatrix, probeTargets } from "../dist/index.js";
import { providerRequest, providerEvidence } from "../dist/providers.js";
import { runCli } from "./helpers.mjs";

const sample = name => fileURLToPath(new URL("../examples/" + name, import.meta.url));
const fixture = name => fileURLToPath(new URL("./fixtures/" + name, import.meta.url));
const read = path => readFile(path, "utf8");

test("the ten-target template validates offline without any provider keys", async () => {
  const targets = await read(sample("search/targets.example.json"));
  const preview = previewMatrix(await read(fixture("field-notes/plan.csv")), targets);
  assert.equal(preview.total, 50);
  const checks = await probeTargets(targets, { env: {} });
  assert.equal(checks.length, 10);
  assert.ok(checks.every(item => item.keyStatus === "missing" && item.search));
});

test("Kimi requests source metadata and keeps uncited hits out of the citation list", () => {
  const { body } = providerRequest("kimi", "test-model", "Find it", true);
  assert.deepEqual(body.tools, [{ type: "web_search" }]);
  assert.deepEqual(body.include, ["web_search_call.action.sources"]);
  const evidence = providerEvidence("kimi", { output: [
    { type: "web_search_call", status: "completed", action: {
      type: "search", sources: [{ type: "url", url: "https://example.org/one" }]
    }},
    { type: "message", content: [{ type: "output_text", text: "One hit." }] }
  ]});
  assert.equal(evidence.searchTriggered, "yes");
  assert.deepEqual(evidence.sourceUrls, ["https://example.org/one"]);
  assert.deepEqual(evidence.citationUrls, []);
});

test("xAI all encountered URLs differ from inline citations", () => {
  const cited = "https://example.org/cited";
  const other = "https://example.org/other";
  const evidence = providerEvidence("xai", {
    citations: [cited, other],
    output: [
      { type: "web_search_call", status: "completed" },
      { type: "message", content: [{ type: "output_text", text: "See [1].",
        annotations: [{ type: "url_citation", url: cited }] }] }
    ]
  });
  assert.deepEqual(evidence.citationUrls, [cited]);
  assert.ok(evidence.sourceUrls.includes(other));
});

test("Perplexity markers must match retrieved IDs, independent of result order", () => {
  const evidence = providerEvidence("perplexity", { output: [
    { type: "search_results", results: [
      { id: 8, url: "https://example.org/eight" },
      { id: 1, url: "https://example.org/one" }
    ] },
    { type: "message", content: [{ type: "output_text", text: "Read [1][3]." }] }
  ] });
  assert.deepEqual(evidence.citationUrls, ["https://example.org/one"]);
  assert.equal(evidence.sourceUrls.length, 2);
});

test("a chat citation by itself does not establish a web search happened", () => {
  const evidence = providerEvidence("chat", {
    choices: [{ message: { content: "Source", citations: ["https://example.org/article"] } }]
  });
  assert.equal(evidence.citationUrls.length, 1);
  assert.equal(evidence.searchTriggered, "unknown");
});

test("consumer imports stay unreviewed and review proposals never overwrite original evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "geo-review-"));
  try {
    const capture = join(root, "observations");
    const args = ["import", fixture("search/web-plan.csv"), fixture("search/web-answers.json"), "-o", capture];
    const result = await runCli(args);
    assert.equal(result.code, 0, result.stderr);
    const runs = join(capture, "runs.csv");
    const original = await read(runs);
    assert.throws(() => parseRuns(original, "reviewed"));
    assert.equal((await runCli(args)).code, 1);
    const output = join(root, "review.csv");
    const prepare = ["review-plan", capture, fixture("field-notes/brief.md"), "-o"];
    const response = await runCli([...prepare, output]);
    assert.equal(response.code, 0, response.stderr);
    const rows = parseRuns(await read(output), "plan");
    assert.deepEqual(rows.map(row => row.run_id), ["A1", "A2"]);
    assert.ok(rows[0].prompt_text.includes("I am unsure about export formats"));
    assert.ok(rows[0].prompt_text.includes("https://pineleaf.example/product"));
    assert.notEqual((await runCli([...prepare, runs])).code, 0);
    assert.equal(await read(runs), original);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
