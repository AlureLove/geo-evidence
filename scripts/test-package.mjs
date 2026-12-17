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
  for (const file of ["docs/tasks.md", "CHANGELOG.md", "skills/geo-evidence/SKILL.md", "dist/index.d.ts"]) {
    assert.ok(existsSync(join(installed, file)), file);
  }
  const demo = JSON.parse(run(cli, ["demo", "-f", "json"]));
  assert.equal(demo.demo, true);
  assert.deepEqual(demo.current.metrics.wrongRecommendation.numeratorIds, ["B5"]);
  run(cli, ["record", join(installed, "examples/search/web-plan.csv"), "-o", "recorder.html"]);
  assert.match(readFileSync(join(temp, "recorder.html"), "utf8"), /Answer recorder/);
  run(dashboard, ["build", "--config", join(installed, "examples/dashboard/project.json"), "--out", "dashboard.html"]);
  assert.match(readFileSync(join(temp, "dashboard.html"), "utf8"), /Pineleaf Notes/);
  assert.equal(run(process.execPath, ["--input-type=module", "-e",
    'import { TOOL_VERSION } from "geo-evidence"; console.log(TOOL_VERSION)']).trim(), pkg.version);
  console.log(`Verified ${pkg.filename} (${pkg.files.length} files, ${pkg.size} bytes) in a clean install.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
