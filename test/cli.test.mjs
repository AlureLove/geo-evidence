import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { SCHEMA_VERSION, TOOL_VERSION } from "../dist/index.js";
import { runCli, startFixtureServer } from "./helpers.mjs";

describe("geo-evidence CLI", () => {
  it("supports --help and --version with exit code 0", async () => {
    const helpRes = await runCli(["--help"]);
    assert.equal(helpRes.code, 0);
    assert.match(helpRes.stdout, /geo-evidence audit <url>/);
    assert.match(helpRes.stdout, /--format/);

    const verRes = await runCli(["--version"]);
    assert.equal(verRes.code, 0);
    assert.equal(verRes.stdout.trim(), TOOL_VERSION);
  });

  it("exits with code 2 on CLI usage and URL validation errors", async () => {
    const cases = [
      [],
      ["unknown-cmd"],
      ["audit"],
      ["audit", "not-a-url"],
      ["audit", "ftp://example.com/file"],
      ["audit", "http://127.0.0.1:8080/", "--format", "xml"],
      ["audit", "http://127.0.0.1:8080/", "--unknown-flag"],
      ["audit", "http://127.0.0.1:8080/", "extra-arg"],
    ];

    for (const args of cases) {
      const res = await runCli(args);
      assert.equal(
        res.code,
        2,
        `Expected exit code 2 for args ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
      );
      assert.match(res.stderr, /Usage error:/);
    }
  });

  it("exits 0 even with findings, outputs clean versioned JSON, and supports --output", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/findings") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "noindex",
        });
        res.end("<!DOCTYPE html><html><head><title>Short</title></head><body><div id='root'></div></body></html>");
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-test-"));
    const outFile = path.join(tmpDir, "report.html");

    try {
      // Default text format returns exit code 0 even when fail items exist
      const textRes = await runCli(["audit", `${server.baseUrl}/findings`]);
      assert.equal(textRes.code, 0);
      assert.match(textRes.stdout, /\[FAIL\] robots-noindex/);
      assert.match(textRes.stdout, /\[FAIL\] static-visible-text/);

      // JSON format must output clean, parseable JSON
      const jsonRes = await runCli([
        "audit",
        `${server.baseUrl}/findings`,
        "--format",
        "json",
      ]);
      assert.equal(jsonRes.code, 0);
      const parsed = JSON.parse(jsonRes.stdout);
      assert.equal(parsed.schemaVersion, SCHEMA_VERSION);
      assert.equal(parsed.tool.version, TOOL_VERSION);
      assert.equal("score" in parsed, false);
      assert.ok(parsed.counts.fail >= 2);

      // Write HTML to file while keeping stdout clean
      const fileRes = await runCli([
        "audit",
        `${server.baseUrl}/findings`,
        "--format",
        "html",
        "--output",
        outFile,
      ]);
      assert.equal(fileRes.code, 0);
      assert.equal(fileRes.stdout, "");
      const htmlContent = await readFile(outFile, "utf8");
      assert.match(htmlContent, /^<!DOCTYPE html>/);
      assert.match(htmlContent, /robots-noindex/);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("exits with code 1 on main request error, non-HTML main response, or output write failure", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/fail") {
        res.writeHead(500, { "content-type": "text/html" });
        res.end("<html><body>Error</body></html>");
        return;
      }
      if (req.url === "/plain") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"hello":"world"}');
        return;
      }
      if (req.url === "/ok") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          `<!DOCTYPE html><html lang="en"><head><title>Valid Page For Output Error Test</title></head><body><h1>Hello</h1><p>${"Body text ".repeat(30)}</p><a href="/x">X</a></body></html>`
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      const errRes = await runCli(["audit", `${server.baseUrl}/fail`]);
      assert.equal(errRes.code, 1);
      assert.match(errRes.stderr, /HTTP 500/);

      const nonHtmlRes = await runCli(["audit", `${server.baseUrl}/plain`]);
      assert.equal(nonHtmlRes.code, 1);
      assert.match(nonHtmlRes.stderr, /not HTML/i);

      const badOutputPath = path.join(
        os.tmpdir(),
        `geo-evidence-missing-${Date.now()}`,
        "nested",
        "report.html"
      );
      const outErrRes = await runCli([
        "audit",
        `${server.baseUrl}/ok`,
        "--format",
        "html",
        "--output",
        badOutputPath,
      ]);
      assert.equal(outErrRes.code, 1);
      assert.match(outErrRes.stderr, /Failed to write output file/);
    } finally {
      await server.close();
    }
  });

  it("safely escapes malicious titles and untrusted HTML inputs in offline HTML output", async () => {
    const maliciousTitle =
      '</title><script>alert("xss-title")</script><img src=x onerror=alert(1)>';
    const maliciousH1 = '<script>alert("xss-h1")</script><b>Heading</b>';
    const maliciousDesc = '"><svg onload=alert(2)>';

    const server = await startFixtureServer((req, res) => {
      if (req.url?.startsWith("/xss")) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <title>${maliciousTitle.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</title>
  <meta name="description" content='${maliciousDesc}'>
  <meta property="og:title" content='${maliciousDesc}'>
</head>
<body>
  <h1>${maliciousH1}</h1>
  <p>Visible static text mentioning &lt;script&gt; tags safely for testing report HTML escaping across all sections of the offline document.</p>
  <a href="/safe">Safe link</a>
</body>
</html>`);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      const res = await runCli([
        "audit",
        `${server.baseUrl}/xss?q=%22%3E%3Cscript%3Ealert(9)%3C/script%3E`,
        "--format",
        "html",
      ]);

      assert.equal(res.code, 0);
      const html = res.stdout;

      // Offline self-contained report must include CSP with no unescaped script or event handler tags
      assert.match(html, /Content-Security-Policy/);
      assert.equal(html.includes("<script>"), false);
      assert.equal(html.includes("</script>"), false);
      assert.equal(html.includes("<img src=x onerror="), false);
      assert.equal(html.includes("<svg onload="), false);
      assert.equal(html.includes('</title><script>'), false);

      // Verify the original title is restored after HTML decoding and JSON parsing.
      const $ = load(html);
      assert.equal($("script, [onerror], [onload]").length, 0);
      const evidence = $("pre code").toArray().map(el => JSON.parse($(el).text()));
      assert.ok(evidence.some(record => record.title === maliciousTitle));
      assert.equal(html.includes("&lt;svg onload=alert(2)&gt;"), true);
    } finally {
      await server.close();
    }
  });
});
