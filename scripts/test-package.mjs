import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const temp = mkdtempSync(join(tmpdir(), "geo-package-"));
const run = (command, args, cwd = temp) => execFileSync(command, args, { cwd, encoding: "utf8" });
const root = process.cwd();
try {
  const [pkg] = JSON.parse(run("npm", ["pack", "--silent", "--json", "--pack-destination", temp], root));
  const tracked = new Set(run("git", ["ls-files", "-z"], root).split("\0"));
  for (const { path } of pkg.files) {
    assert.doesNotMatch(path, /(^|\/)(private|out|reports|\.env[^/]*|\.git)(\/|$)/);
    if (path.startsWith("dist/")) {
      assert.match(path, /\.(js|d\.ts)$/);
      assert.ok(tracked.has(path.replace(/^dist\//, "src/").replace(/\.(js|d\.ts)$/, ".ts")), path);
    } else {
      assert.ok(tracked.has(path), "Unexpected untracked package file " + path);
    }
  }
  writeFileSync(join(temp, "package.json"), '{"private":true}');
  run("npm", ["install", "--ignore-scripts", "--no-fund", "--no-audit", "--package-lock", "./" + pkg.filename]);
  // A consumer installation does not inherit this repository's overrides.
  run("npm", ["audit", "--omit=dev", "--audit-level=moderate"]);
  const bin = name => join(temp, "node_modules", ".bin", name);
  const cli = bin("geo-evidence");
  const dashboard = bin("geo-dashboard");
  const installed = join(temp, "node_modules", "geo-evidence");
  for (const tool of [cli, dashboard]) assert.equal(run(tool, ["--version"]).trim(), pkg.version);
  for (const file of [
    "docs/tasks.md",
    "CHANGELOG.md",
    "skills/geo-evidence/SKILL.md",
    "dist/index.d.ts",
    "examples/first-run/plan.csv",
    "examples/self-test/round-a.csv",
    "examples/self-test/round-b.csv",
    "examples/self-test/dashboard.json",
  ]) {
    assert.ok(existsSync(join(installed, file)), file);
  }
  const demo = JSON.parse(run(cli, ["demo", "-f", "json"]));
  assert.equal(demo.demo, true);
  assert.equal(demo.comparable, false);
  assert.equal(demo.deltaPp, null);
  assert.equal(demo.baseline.statuses.valid, 30);
  assert.equal(demo.current.statuses.valid, 27);
  assert.equal(demo.current.statuses.error, 3);
  assert.equal(demo.baseline.metrics.mention.numerator, 0);
  assert.equal(demo.baseline.metrics.mention.denominator, 30);
  assert.equal(demo.current.metrics.mention.numerator, 11);
  assert.equal(demo.current.metrics.mention.denominator, 27);
  assert.equal(demo.baseline.metrics.recommendation.numerator, 0);
  assert.equal(demo.baseline.metrics.recommendation.denominator, 15);
  assert.equal(demo.current.metrics.recommendation.numerator, 8);
  assert.equal(demo.current.metrics.recommendation.denominator, 12);
  assert.equal(demo.baseline.metrics.wrongRecommendation.numerator, 0);
  assert.equal(demo.baseline.metrics.wrongRecommendation.denominator, 6);
  assert.equal(demo.current.metrics.wrongRecommendation.numerator, 0);
  assert.equal(demo.current.metrics.wrongRecommendation.denominator, 6);
  assert.equal(demo.baseline.metrics.officialCitation.numerator, 0);
  assert.equal(demo.baseline.metrics.officialCitation.denominator, 30);
  assert.equal(demo.current.metrics.officialCitation.numerator, 12);
  assert.equal(demo.current.metrics.officialCitation.denominator, 27);
  assert.equal(demo.baseline.metrics.coverage.numerator, 0);
  assert.equal(demo.baseline.metrics.coverage.denominator, 15);
  assert.equal(demo.current.metrics.coverage.numerator, 6);
  assert.equal(demo.current.metrics.coverage.denominator, 15);
  assert.doesNotMatch(run(cli, ["demo"]), /Pineleaf|Fictional/i);
  assert.doesNotMatch(run(cli, ["demo", "-f", "html"]), /Pineleaf|Fictional/i);
  run(cli, ["record", join(installed, "examples/first-run/plan.csv"), "-o", "recorder.html"]);
  assert.match(readFileSync(join(temp, "recorder.html"), "utf8"), /Answer recorder/);
  run(dashboard, ["build", "--config", join(installed, "examples/self-test/dashboard.json"), "--out", "dashboard.html"]);
  const dashboardHtml = readFileSync(join(temp, "dashboard.html"), "utf8");
  assert.match(dashboardHtml, /GEO Evidence/);
  assert.match(dashboardHtml, /A · v0\.9\.0/);
  assert.match(dashboardHtml, /B · v0\.15\.2/);
  assert.doesNotMatch(dashboardHtml, /Pineleaf/i);
  assert.equal(run(process.execPath, ["--input-type=module", "-e",
    'import { TOOL_VERSION } from "geo-evidence"; console.log(TOOL_VERSION)']).trim(), pkg.version);
  console.log(`Verified ${pkg.filename} (${pkg.files.length} files, ${pkg.size} bytes) in a clean install.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
