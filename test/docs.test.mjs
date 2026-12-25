import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";
import { measureRuns, parseConsumerPlan, parseRuns, renderRecorder } from "../dist/index.js";

const rootUrl = new URL("../", import.meta.url);

function readRootFile(relPath) {
  return readFileSync(new URL(relPath, rootUrl), "utf8");
}

test("each README links to all five languages, first-run guide, and real case files", () => {
  const languages = {
    "README.md": "English",
    "README.zh-CN.md": "简体中文",
    "README.zh-TW.md": "繁體中文",
    "README.ja.md": "日本語",
    "README.ko.md": "한국어",
  };
  const sitePrefixes = {
    "README.md": "https://geo-evidence-y1u.pages.dev",
    "README.zh-CN.md": "https://geo-evidence-y1u.pages.dev/zh-cn",
    "README.zh-TW.md": "https://geo-evidence-y1u.pages.dev/zh-tw",
    "README.ja.md": "https://geo-evidence-y1u.pages.dev/ja",
    "README.ko.md": "https://geo-evidence-y1u.pages.dev/ko",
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
        assert.ok(url.href.startsWith(rootUrl.href) && existsSync(url), `${file} missing ${link}`);
      }
    }

    const prefix = sitePrefixes[file];
    for (const route of [
      "/guides/visibility-baseline/",
      "/guides/page-audit/",
      "/guides/api-vs-manual/",
    ]) {
      assert.ok(content.includes(`${prefix}${route}`), `${file} missing ${prefix}${route}`);
    }

    const baselineDoc = file === "README.zh-CN.md" ? "docs/zh-CN/gemini-baseline.md" : "docs/gemini-baseline.md";
    for (const required of [
      "geo-evidence audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html",
      "node dist/cli.js record examples/first-run/plan.csv -o first-question.html",
      "geo-evidence demo -f html -o case.html",
      "node dashboard/cli.mjs build --config examples/self-test/dashboard.json --out dashboard.html --as-of 2026-12-20",
      "examples/first-run/plan.csv",
      "examples/first-run/README.md",
      "examples/self-test/round-a.csv",
      "examples/self-test/round-b.csv",
      baselineDoc,
    ]) {
      assert.ok(content.includes(required), `${file} missing ${required}`);
    }

    assert.ok(
      !content.includes("test/fixtures/field-notes/after.csv --baseline test/fixtures/field-notes/before.csv"),
      `${file} should not use fictional onboarding command`,
    );
    assert.ok(
      !content.includes("test/fixtures/zh-CN/field-notes/after.csv --baseline test/fixtures/zh-CN/field-notes/before.csv"),
      `${file} should not use fictional zh-CN onboarding command`,
    );
    assert.ok(
      !content.includes("examples/field-notes"),
      `${file} should not reference old examples/field-notes path`,
    );
    assert.ok(
      !content.includes("examples/zh-CN/field-notes"),
      `${file} should not reference old examples/zh-CN/field-notes path`,
    );
  }
});

test("first-run starter plan and guide are valid and blank", () => {
  const firstRunPlan = readRootFile("examples/first-run/plan.csv");
  const rows = parseConsumerPlan(firstRunPlan);
  assert.equal(rows.length, 1);

  const [row] = rows;
  assert.equal(row.prompt_id, "B1");
  assert.equal(row.prompt_type, "brand");
  assert.equal(row.platform, "gemini");
  assert.equal(row.model, "unknown");
  assert.equal(row.product_surface, "web");
  assert.equal(row.search_mode, "auto");
  assert.equal(row.new_session, "yes");
  assert.equal(row.run_status, "not_run");

  const selfTestRows = parseRuns(readRootFile("examples/self-test/plan.csv"), "plan");
  const selfTestB1 = selfTestRows.find(item => item.prompt_id === "B1");
  assert.ok(selfTestB1, "examples/self-test/plan.csv missing B1");
  assert.equal(row.prompt_text, selfTestB1.prompt_text);

  const recorderHtml = renderRecorder(rows);
  assert.match(recorderHtml, /Answer recorder/);
  assert.ok(recorderHtml.includes(row.run_id));

  const guide = readRootFile("examples/first-run/README.md");
  for (const required of [
    "https://geo-evidence-y1u.pages.dev/",
    "first-audit.html",
    "first-question.html",
    "examples/first-run/plan.csv",
    "LICENSE",
  ]) {
    assert.ok(guide.includes(required), `examples/first-run/README.md missing ${required}`);
  }
});

test("English and zh-CN field-notes examples produce identical metrics", () => {
  const enResult = measureRuns(
    readRootFile("test/fixtures/field-notes/after.csv"),
    readRootFile("test/fixtures/field-notes/before.csv"),
  );
  const zhResult = measureRuns(
    readRootFile("test/fixtures/zh-CN/field-notes/after.csv"),
    readRootFile("test/fixtures/zh-CN/field-notes/before.csv"),
  );

  assert.equal(enResult.comparable, true);
  assert.equal(zhResult.comparable, true);
  assert.deepEqual(zhResult.current.metrics, enResult.current.metrics);
  assert.deepEqual(zhResult.baseline.metrics, enResult.baseline.metrics);
});

test("task guides, changelog, first-run guide, and legacy document links resolve inside the checkout", async () => {
  const { readdir } = await import("node:fs/promises");
  const docs = await readdir(new URL("docs/", rootUrl), { recursive: true });
  const files = [
    "CHANGELOG.md",
    "examples/README.md",
    "examples/first-run/README.md",
    ...docs.filter(p => p.endsWith(".md")).map(p => "docs/" + p),
  ];
  for (const file of files) {
    const content = readRootFile(file);
    for (const [, link] of content.matchAll(/\]\(([^)]+)\)/g)) {
      const url = new URL(link, new URL(file, rootUrl));
      if (url.protocol === "file:") {
        assert.ok(url.href.startsWith(rootUrl.href) && existsSync(url), file + " missing " + link);
      }
    }
  }

  assert.ok(readRootFile("CHANGELOG.md").includes("## 0.16.1"), "CHANGELOG.md missing 0.16.1");

  for (const study of ["docs/gemini-baseline.md", "docs/zh-CN/gemini-baseline.md"]) {
    const content = readRootFile(study);
    for (const fact of ["v0.9.0", "v0.15.2", "30/30", "27/30", "8/12", "3/9", "11/27", "12/27", "6/15", "22/27", "124", "docs/v0.7.md"]) {
      assert.ok(content.includes(fact), `${study} missing ${fact}`);
    }
  }
});
