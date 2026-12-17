import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runCli } from "./helpers.mjs";
import { measureRuns } from "../dist/index.js";

test("demo labels the fictional example and uses the same reviewed rows as measure", async () => {
  const csv = name => readFile(new URL("../examples/field-notes/" + name + ".csv", import.meta.url), "utf8");
  const expected = measureRuns(await csv("after"), await csv("before"));
  const json = await runCli(["demo", "-f", "json"]);
  assert.equal(json.code, 0, json.stderr);
  assert.deepEqual(JSON.parse(json.stdout), { ...expected, demo: true });
  const text = await runCli(["demo"]);
  assert.match(text.stdout, /Fictional answers/);
  assert.match(text.stdout, /Before 1\/3 .*After 2\/3/);
  assert.match((await runCli(["demo", "-f", "html"])).stdout, /Fictional demo/);
  assert.equal((await runCli(["demo", "input.csv"])).code, 2);
  assert.equal((await runCli(["demo", "-o", "examples/field-notes/before.csv"])).code, 2);
});
