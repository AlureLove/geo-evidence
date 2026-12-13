import assert from "node:assert/strict";
import {
  link,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { auditBatch } from "../dist/batch.js";
import { parseCliArgs } from "../dist/cli-args.js";
import { formatBatch } from "../dist/formatters/batch.js";
import { UsageError } from "../dist/types.js";
import { runCli, startFixtureServer } from "./helpers.mjs";

function buildValidHtml(title, bodyText = "Verified static page content.") {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>${title}</title>
  <meta name="description" content="Static HTML page description for batch auditing tests.">
</head>
<body>
  <main>
    <h1>${title}</h1>
    <p>${bodyText.repeat(12)}</p>
    <a href="/unlisted-link">Unlisted Link</a>
  </main>
</body>
</html>`;
}

describe("geo-evidence batch & v0.3 CLI", () => {
  it("parses BOM/CRLF/comments, canonicalizes URLs, strips fragments, preserves query and order, and deduplicates without auto-discovery", async () => {
    const server = await startFixtureServer((req, res) => {
      if (
        req.url === "/page-a" ||
        req.url === "/items?sort=asc" ||
        req.url === "/items?sort=desc"
      ) {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(buildValidHtml(`Page ${req.url}`));
        return;
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not Found");
    });

    try {
      const input =
        "\uFEFF# Leading comment\r\n" +
        "   # Indented comment\r\n" +
        "\r\n" +
        `  HTTP://127.0.0.1:${server.port}/page-a#section-1  \r\n` +
        `http://127.0.0.1:${server.port}/page-a#section-2\r\n` +
        `http://127.0.0.1:${server.port}/items?sort=asc#top\r\n` +
        `http://127.0.0.1:${server.port}/items?sort=desc#top\r\n` +
        `http://127.0.0.1:${server.port}/items?sort=asc\r\n`;

      const report = await auditBatch(input);

      assert.equal(report.schemaVersion, "0.3.0");
      assert.equal(report.total, 3);
      assert.equal(report.succeeded, 3);
      assert.equal(report.failed, 0);
      assert.deepEqual(
        report.results.map((item) => ({ line: item.line, url: item.url })),
        [
          { line: 4, url: `${server.baseUrl}/page-a` },
          { line: 6, url: `${server.baseUrl}/items?sort=asc` },
          { line: 7, url: `${server.baseUrl}/items?sort=desc` },
        ]
      );

      for (const item of report.results) {
        assert.equal(item.error, null);
        assert.ok(item.report !== null);
        assert.equal(item.report.target.status, 200);
      }

      // Verify only manifest URLs and origin probe paths are fetched, without auto-discovering in-page links
      assert.equal(
        server.requests.some((r) => r.url === "/unlisted-link"),
        false
      );

      // Empty manifest and invalid concurrency parameters must throw UsageError
      await assert.rejects(() => auditBatch(""), UsageError);
      await assert.rejects(
        () => auditBatch("\uFEFF# only comments\r\n   \n"),
        UsageError
      );
      await assert.rejects(
        () => auditBatch(`${server.baseUrl}/page-a`, 0),
        UsageError
      );
      await assert.rejects(
        () => auditBatch(`${server.baseUrl}/page-a`, 9),
        UsageError
      );
      await assert.rejects(
        () => auditBatch(`${server.baseUrl}/page-a`, 1.5),
        UsageError
      );
    } finally {
      await server.close();
    }
  });

  it("enforces bounded concurrency while preserving input order", async () => {
    const delays = new Map([
      ["/p/1", 120],
      ["/p/2", 30],
      ["/p/3", 90],
      ["/p/4", 30],
      ["/p/5", 60],
      ["/p/6", 20],
    ]);

    let inFlight = 0;
    let maxInFlight = 0;

    const server = await startFixtureServer((req, res) => {
      const reqUrl = req.url ?? "/";
      const delayMs = delays.get(reqUrl);
      if (delayMs !== undefined) {
        inFlight++;
        if (inFlight > maxInFlight) {
          maxInFlight = inFlight;
        }
        const timer = setTimeout(() => {
          inFlight--;
          if (!res.writableEnded) {
            res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
            res.end(buildValidHtml(`Slow Page ${reqUrl}`));
          }
        }, delayMs);
        timer.unref();
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-batch-"));
    const urlsFile = path.join(tmpDir, "urls.txt");

    try {
      const urls = ["/p/1", "/p/2", "/p/3", "/p/4", "/p/5", "/p/6"].map(
        (p) => `${server.baseUrl}${p}`
      );
      const listContent = `${urls.join("\n")}\n`;

      const report = await auditBatch(listContent, 2);
      assert.equal(report.total, 6);
      assert.equal(report.succeeded, 6);
      assert.equal(report.failed, 0);
      assert.equal(maxInFlight, 2);
      assert.deepEqual(
        report.results.map((item) => item.url),
        urls
      );

      // Re-verify the --concurrency upper limit via CLI
      maxInFlight = 0;
      await writeFile(urlsFile, listContent, "utf8");
      const cliRes = await runCli([
        "batch",
        urlsFile,
        "--concurrency",
        "2",
        "--format",
        "json",
      ]);
      assert.equal(cliRes.code, 0);
      assert.ok(maxInFlight >= 1 && maxInFlight <= 2);
      const parsed = JSON.parse(cliRes.stdout);
      assert.equal(parsed.total, 6);
      assert.equal(parsed.failed, 0);
      assert.deepEqual(
        parsed.results.map((item) => item.url),
        urls
      );
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("isolates bad URLs and runtime failures, outputs on partial failure with exit 1, and exits 0 on findings alone", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/ok") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(buildValidHtml("Healthy Page"));
        return;
      }
      if (req.url === "/findings") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "noindex",
        });
        res.end(
          "<!DOCTYPE html><html><head><title>Short</title></head><body><div id='root'></div></body></html>"
        );
        return;
      }
      if (req.url === "/err500") {
        res.writeHead(500, { "content-type": "text/html" });
        res.end("<html><body>Internal Error</body></html>");
        return;
      }
      if (req.url === "/json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"ok":true}');
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-batch-"));
    const findingsFile = path.join(tmpDir, "findings.txt");
    const mixedFile = path.join(tmpDir, "mixed.txt");
    const partialOutHtml = path.join(tmpDir, "partial.html");

    try {
      // Still return exit code 0 when only check findings are present
      await writeFile(findingsFile, `${server.baseUrl}/findings\n`, "utf8");
      const findingsRes = await runCli(["batch", findingsFile]);
      assert.equal(findingsRes.code, 0);
      assert.match(findingsRes.stdout, /\[OK\] Line 1:/);
      assert.match(findingsRes.stdout, /\[FAIL\] robots-noindex/);

      // Mix valid URLs, malformed URLs, non-HTTP schemes, HTTP 500, and non-HTML responses
      await writeFile(
        mixedFile,
        [
          "# mixed batch list",
          `${server.baseUrl}/ok`,
          "not-a-url",
          "ftp://example.com/resource",
          `${server.baseUrl}/err500`,
          `${server.baseUrl}/json`,
          `${server.baseUrl}/findings`,
        ].join("\n") + "\n",
        "utf8"
      );

      const jsonRes = await runCli([
        "batch",
        mixedFile,
        "--format",
        "json",
      ]);
      assert.equal(jsonRes.code, 1);
      const parsed = JSON.parse(jsonRes.stdout);
      assert.equal(parsed.schemaVersion, "0.3.0");
      assert.equal(parsed.total, 6);
      assert.equal(parsed.succeeded, 2);
      assert.equal(parsed.failed, 4);
      assert.deepEqual(
        parsed.results.map((item) => item.line),
        [2, 3, 4, 5, 6, 7]
      );
      assert.ok(parsed.results[0].report !== null);
      assert.equal(parsed.results[0].error, null);
      assert.equal(parsed.results[1].report, null);
      assert.match(parsed.results[1].error, /Invalid URL/);
      assert.equal(parsed.results[2].report, null);
      assert.match(parsed.results[2].error, /Unsupported URL protocol/);
      assert.equal(parsed.results[3].report, null);
      assert.match(parsed.results[3].error, /HTTP 500/);
      assert.equal(parsed.results[4].report, null);
      assert.match(parsed.results[4].error, /not HTML/i);
      assert.ok(parsed.results[5].report !== null);
      assert.equal(parsed.results[5].error, null);

      const textRes = await runCli(["batch", mixedFile, "--format", "text"]);
      assert.equal(textRes.code, 1);
      assert.match(textRes.stdout, /Summary: 6 URLs \| 2 succeeded \| 4 failed/);
      assert.match(textRes.stdout, /\[ERROR\] Line 3: not-a-url/);
      assert.match(textRes.stdout, /\[OK\] Line 7:/);
      assert.match(textRes.stdout, /\[FAIL\] robots-noindex/);

      // On partial failure, --output must still flush completely with clean stdout and exit code 1
      const htmlFileRes = await runCli([
        "batch",
        mixedFile,
        "--format",
        "html",
        "--output",
        partialOutHtml,
      ]);
      assert.equal(htmlFileRes.code, 1);
      assert.equal(htmlFileRes.stdout, "");
      const htmlContent = await readFile(partialOutHtml, "utf8");
      assert.match(htmlContent, /^<!DOCTYPE html>/);
      assert.match(htmlContent, /Content-Security-Policy/);
      assert.match(htmlContent, /robots-noindex/);
      assert.match(htmlContent, /not-a-url/);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });

  it("escapes untrusted content and includes CSP in standalone batch HTML reports", async () => {
    const maliciousTitle = '</title><script>alert("xss")</script><img src=x onerror=alert(1)>';
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/xss") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <title>${maliciousTitle.replaceAll("<", "&lt;").replaceAll(">", "&gt;")}</title>
  <meta name="description" content='"><svg onload=alert(2)>'>
</head>
<body>
  <h1><script>alert("h1")</script>Heading</h1>
  <p>Static content for escaping verification across batch HTML output.</p>
</body>
</html>`);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      const report = await auditBatch(
        `${server.baseUrl}/xss\njavascript:"><script>alert(3)</script>\n`
      );
      const html = formatBatch(report, "html");

      assert.match(html, /^<!DOCTYPE html>/);
      assert.match(html, /Content-Security-Policy/);
      assert.equal(html.includes("<script>"), false);
      assert.equal(html.includes("</script>"), false);
      assert.equal(html.includes("<img src=x onerror="), false);
      assert.equal(html.includes("<svg onload="), false);

      const $ = load(html);
      assert.equal($("script, [onerror], [onload]").length, 0);
    } finally {
      await server.close();
    }
  });

  it("validates CLI flags across audit, batch, diff, and render and rejects wrong-subcommand flags", async () => {
    const helpRes = await runCli(["--help"]);
    assert.equal(helpRes.code, 0);
    assert.match(helpRes.stdout, /geo-evidence audit <url>/);
    assert.match(helpRes.stdout, /geo-evidence batch <urls\.txt>/);
    assert.match(helpRes.stdout, /geo-evidence diff <before\.json> <after\.json>/);
    assert.match(helpRes.stdout, /geo-evidence render <url>/);

    // Verify default and explicit argument parsing for each subcommand
    assert.deepEqual(parseCliArgs(["batch", "urls.txt"]), {
      kind: "batch",
      inputPath: "urls.txt",
      concurrency: 3,
      format: "text",
      outputPath: null,
    });
    assert.deepEqual(
      parseCliArgs([
        "batch",
        "urls.txt",
        "--concurrency=8",
        "--format",
        "json",
        "-o",
        "out.json",
      ]),
      {
        kind: "batch",
        inputPath: "urls.txt",
        concurrency: 8,
        format: "json",
        outputPath: "out.json",
      }
    );
    assert.deepEqual(parseCliArgs(["diff", "a.json", "b.json", "-f", "html"]), {
      kind: "diff",
      beforePath: "a.json",
      afterPath: "b.json",
      format: "html",
      outputPath: null,
    });
    assert.deepEqual(parseCliArgs(["render", "https://example.com"]), {
      kind: "render",
      url: "https://example.com/",
      waitMs: 1000,
      browserPath: null,
      format: "text",
      outputPath: null,
    });
    assert.deepEqual(
      parseCliArgs([
        "render",
        "https://example.com/app",
        "--wait-ms",
        "0",
        "--browser-path=/usr/bin/chromium",
        "--format=json",
      ]),
      {
        kind: "render",
        url: "https://example.com/app",
        waitMs: 0,
        browserPath: "/usr/bin/chromium",
        format: "json",
        outputPath: null,
      }
    );
    assert.equal(
      parseCliArgs(["render", "https://example.com", "--wait-ms=10000"]).waitMs,
      10000
    );

    const invalidCases = [
      ["batch"],
      ["batch", "a.txt", "b.txt"],
      ["batch", "a.txt", "--concurrency", "0"],
      ["batch", "a.txt", "--concurrency", "9"],
      ["batch", "a.txt", "--concurrency", "-1"],
      ["batch", "a.txt", "--concurrency", "1.5"],
      ["batch", "a.txt", "--concurrency", "abc"],
      ["batch", "a.txt", "--concurrency"],
      ["batch", "a.txt", "--concurrency=0"],
      ["batch", "a.txt", "--concurrency=9"],
      ["batch", "a.txt", "--wait-ms", "500"],
      ["batch", "a.txt", "--browser-path", "/usr/bin/chromium"],
      ["audit", "http://127.0.0.1:8080/", "--concurrency", "2"],
      ["audit", "http://127.0.0.1:8080/", "--concurrency=2"],
      ["audit", "http://127.0.0.1:8080/", "--wait-ms", "500"],
      ["audit", "http://127.0.0.1:8080/", "--browser-path", "/usr/bin/chromium"],
      ["diff"],
      ["diff", "a.json"],
      ["diff", "a.json", "b.json", "c.json"],
      ["diff", "a.json", "b.json", "--concurrency", "2"],
      ["diff", "a.json", "b.json", "--wait-ms", "500"],
      ["diff", "a.json", "b.json", "--browser-path", "/usr/bin/chromium"],
      ["render"],
      ["render", "not-a-url"],
      ["render", "http://127.0.0.1:8080/", "extra"],
      ["render", "http://127.0.0.1:8080/", "--concurrency", "2"],
      ["render", "http://127.0.0.1:8080/", "--wait-ms", "-1"],
      ["render", "http://127.0.0.1:8080/", "--wait-ms", "10001"],
      ["render", "http://127.0.0.1:8080/", "--wait-ms", "1.5"],
      ["render", "http://127.0.0.1:8080/", "--wait-ms", "abc"],
      ["render", "http://127.0.0.1:8080/", "--wait-ms"],
      ["render", "http://127.0.0.1:8080/", "--browser-path="],
      ["render", "http://127.0.0.1:8080/", "--browser-path"],
    ];

    for (const args of invalidCases) {
      const res = await runCli(args);
      assert.equal(
        res.code,
        2,
        `Expected exit code 2 for ${JSON.stringify(args)}, got ${res.code} (stderr: ${res.stderr})`
      );
      assert.match(res.stderr, /Usage error:/);
    }
  });

  it("handles empty/missing inputs, output write errors, malformed diff JSON, and prevents overwriting batch/diff input files", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/ok") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(buildValidHtml("Output Guard Test Page"));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const tmpDir = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-guard-"));
    const subDir = path.join(tmpDir, "sub");
    const emptyFile = path.join(tmpDir, "empty.txt");
    const urlsFile = path.join(tmpDir, "urls.txt");
    const urlsSymlink = path.join(tmpDir, "urls-symlink.txt");
    const urlsHardlink = path.join(tmpDir, "urls-hardlink.txt");
    const beforeFile = path.join(tmpDir, "before.json");
    const afterFile = path.join(tmpDir, "after.json");
    const afterSymlink = path.join(tmpDir, "after-symlink.json");
    const beforeHardlink = path.join(tmpDir, "before-hardlink.json");
    const malformedFile = path.join(tmpDir, "malformed.json");

    try {
      await mkdir(subDir);
      await writeFile(emptyFile, "\uFEFF# comment only\r\n   \n", "utf8");

      const originalUrls = `${server.baseUrl}/ok\n`;
      await writeFile(urlsFile, originalUrls, "utf8");
      await symlink(urlsFile, urlsSymlink);
      await link(urlsFile, urlsHardlink);

      const originalBefore = '{"before":true}\n';
      const originalAfter = '{"after":true}\n';
      await writeFile(beforeFile, originalBefore, "utf8");
      await writeFile(afterFile, originalAfter, "utf8");
      await symlink(afterFile, afterSymlink);
      await link(beforeFile, beforeHardlink);
      await writeFile(malformedFile, "{ not valid json", "utf8");

      // Empty URL list -> exit 2
      const emptyRes = await runCli(["batch", emptyFile]);
      assert.equal(emptyRes.code, 2);
      assert.match(emptyRes.stderr, /Usage error:/);

      // Missing URL file -> exit 1
      const missingRes = await runCli([
        "batch",
        path.join(tmpDir, "does-not-exist.txt"),
      ]);
      assert.equal(missingRes.code, 1);
      assert.match(missingRes.stderr, /Failed to read URL list/);

      // batch must refuse to overwrite input files (direct path, relative path, .. path, symlink, hardlink)
      const batchOverwriteTargets = [
        urlsFile,
        path.relative(process.cwd(), urlsFile),
        `${subDir}${path.sep}..${path.sep}urls.txt`,
        urlsSymlink,
        urlsHardlink,
      ];
      for (const target of batchOverwriteTargets) {
        const res = await runCli(["batch", urlsFile, "--output", target]);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 when batch --output targets ${target}, got ${res.code} (stderr: ${res.stderr})`
        );
        assert.match(res.stderr, /Usage error:/);
        assert.equal(await readFile(urlsFile, "utf8"), originalUrls);
      }

      // diff must refuse to overwrite any input file (direct path, relative path, .. path, symlink, hardlink)
      const diffOverwriteTargets = [
        beforeFile,
        path.relative(process.cwd(), afterFile),
        `${subDir}${path.sep}..${path.sep}after.json`,
        afterSymlink,
        beforeHardlink,
      ];
      for (const target of diffOverwriteTargets) {
        const res = await runCli([
          "diff",
          beforeFile,
          afterFile,
          "--output",
          target,
        ]);
        assert.equal(
          res.code,
          2,
          `Expected exit 2 when diff --output targets ${target}, got ${res.code} (stderr: ${res.stderr})`
        );
        assert.match(res.stderr, /Usage error:/);
        assert.equal(await readFile(beforeFile, "utf8"), originalBefore);
        assert.equal(await readFile(afterFile, "utf8"), originalAfter);
      }

      // diff with malformed JSON or missing file -> exit 1
      const malformedRes = await runCli(["diff", malformedFile, afterFile]);
      assert.equal(malformedRes.code, 1);
      assert.match(malformedRes.stderr, /Malformed JSON file/);

      const missingDiffRes = await runCli([
        "diff",
        path.join(tmpDir, "missing.json"),
        afterFile,
      ]);
      assert.equal(missingDiffRes.code, 1);
      assert.match(missingDiffRes.stderr, /Failed to read JSON file/);

      // Unwritable batch output path -> exit 1
      const badOutPath = path.join(tmpDir, "no-such-dir", "out.json");
      const badOutRes = await runCli([
        "batch",
        urlsFile,
        "--format",
        "json",
        "--output",
        badOutPath,
      ]);
      assert.equal(badOutRes.code, 1);
      assert.match(badOutRes.stderr, /Failed to write output file/);
    } finally {
      await server.close();
      await rm(tmpDir, { recursive: true, force: true });
    }
  });
});
