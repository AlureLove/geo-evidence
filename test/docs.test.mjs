import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { measureRuns } from "../dist/index.js";

const rootUrl = new URL("../", import.meta.url);

function readRootFile(relPath) {
  return readFileSync(new URL(relPath, rootUrl), "utf8");
}

test("each README links to the other languages and its example files", () => {
  const languages = {
    "README.md": "English",
    "README.zh-CN.md": "简体中文",
    "README.zh-TW.md": "繁體中文",
    "README.ja.md": "日本語",
    "README.ko.md": "한국어",
  };
  for (const file of Object.keys(languages)) {
    const content = readRootFile(file);
    for (const [target, label] of Object.entries(languages)) {
      const marker = target === file ? `**${label}**` : `[${label}](${target})`;
      assert.ok(content.includes(marker), `${file} missing ${marker}`);
    }
    for (const [, link] of content.matchAll(/\]\(([^)]+)\)/g)) {
      const url = new URL(link, rootUrl);
      if (url.protocol === "file:") {
        assert.ok(existsSync(url), `${file} missing ${link}`);
      }
    }
    const base = file === "README.zh-CN.md" ? "examples/zh-CN/field-notes" : "examples/field-notes";
    const command = `node dist/cli.js measure ${base}/after.csv --baseline ${base}/before.csv -f html -o reports/comparison.html`;
    assert.ok(content.includes(command), `${file} missing example command`);
  }
});

test("English and zh-CN field-notes examples produce identical metrics", () => {
  const enResult = measureRuns(
    readRootFile("examples/field-notes/after.csv"),
    readRootFile("examples/field-notes/before.csv"),
  );
  const zhResult = measureRuns(
    readRootFile("examples/zh-CN/field-notes/after.csv"),
    readRootFile("examples/zh-CN/field-notes/before.csv"),
  );

  assert.equal(enResult.comparable, true);
  assert.equal(zhResult.comparable, true);
  assert.deepEqual(zhResult.current.metrics, enResult.current.metrics);
  assert.deepEqual(zhResult.baseline.metrics, enResult.baseline.metrics);
});

test("task guides, changelog and legacy document links resolve inside the checkout", async () => {
  const { readdir } = await import("node:fs/promises");
  const docs = await readdir(new URL("docs/", rootUrl), { recursive: true });
  for (const file of ["CHANGELOG.md", ...docs.filter(p => p.endsWith(".md")).map(p => "docs/" + p)]) {
    const content = readRootFile(file);
    for (const [, link] of content.matchAll(/\]\(([^)]+)\)/g)) {
      const url = new URL(link, new URL(file, rootUrl));
      if (url.protocol === "file:") {
        assert.ok(url.href.startsWith(rootUrl.href) && existsSync(url), file + " missing " + link);
      }
    }
  }
});
