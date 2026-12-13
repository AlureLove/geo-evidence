import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { formatRender } from "../dist/formatters/render.js";
import { RENDER_SCHEMA_VERSION, renderUrl } from "../dist/render.js";
import { AuditRequestError, UsageError } from "../dist/types.js";
import { startFixtureServer } from "./helpers.mjs";

function resolveRealBrowserOption() {
  const raw = process.env.GEO_TEST_BROWSER_PATH?.trim() ?? "";
  if (!raw) {
    return {
      skip: "Opt-in real browser test skipped (set GEO_TEST_BROWSER_PATH to an absolute Chrome/Chromium executable path).",
      browserPath: null,
    };
  }
  if (!path.isAbsolute(raw)) {
    return {
      skip: `Opt-in real browser test skipped (GEO_TEST_BROWSER_PATH must be an absolute path, got "${raw}").`,
      browserPath: null,
    };
  }
  if (!existsSync(raw)) {
    return {
      skip: `Opt-in real browser test skipped (Chrome/Chromium executable not found at "${raw}").`,
      browserPath: null,
    };
  }
  return { skip: false, browserPath: raw };
}

function findChange(report, id) {
  const match = report.changes.find((item) => item.id === id);
  assert.ok(match, `Expected change entry "${id}" in render report.`);
  return match;
}

describe("geo-evidence renderUrl validation and error handling", () => {
  it("validates URL, waitMs, and browserPath before launching a browser", async () => {
    await assert.rejects(() => renderUrl(""), UsageError);
    await assert.rejects(() => renderUrl("not-a-url"), UsageError);
    await assert.rejects(() => renderUrl("ftp://example.com/page"), UsageError);

    await assert.rejects(
      () => renderUrl("http://127.0.0.1:8080/", { waitMs: -1 }),
      UsageError
    );
    await assert.rejects(
      () => renderUrl("http://127.0.0.1:8080/", { waitMs: 10001 }),
      UsageError
    );
    await assert.rejects(
      () => renderUrl("http://127.0.0.1:8080/", { waitMs: 12.5 }),
      UsageError
    );
    await assert.rejects(
      () => renderUrl("http://127.0.0.1:8080/", { waitMs: Number.NaN }),
      UsageError
    );
    await assert.rejects(
      () => renderUrl("http://127.0.0.1:8080/", { browserPath: "   " }),
      UsageError
    );
  });

  it("fails with AuditRequestError and --browser-path guidance when executable is missing", async () => {
    const missingExecutable = path.resolve(
      "/nonexistent-geo-evidence-dir",
      "missing-chromium-binary"
    );

    await assert.rejects(
      () =>
        renderUrl("http://127.0.0.1:1/", {
          waitMs: 0,
          browserPath: missingExecutable,
        }),
      (err) => {
        assert.ok(err instanceof AuditRequestError);
        assert.match(err.message, /--browser-path/);
        return true;
      }
    );
  });
});

describe("geo-evidence formatRender", () => {
  it("formats text, json, and standalone CSP HTML with escaped untrusted content and side-by-side evidence", () => {
    const maliciousTitle = '</title><script>alert("xss")</script><img src=x onerror=alert(1)>';
    const maliciousUrl = 'http://127.0.0.1:8080/app?q="><svg onload=alert(2)>';

    const report = {
      schemaVersion: RENDER_SCHEMA_VERSION,
      inputUrl: maliciousUrl,
      initialUrl: maliciousUrl,
      finalUrl: "http://127.0.0.1:8080/hydrated",
      waitMs: 1000,
      browserVersion: "131.0.0.0",
      auditedAt: "2026-01-02T03:04:05.000Z",
      warnings: [
        "Rendered DOM comparison is an observation, not real crawler evidence.",
        `Location changed from ${maliciousUrl} to http://127.0.0.1:8080/hydrated.`,
      ],
      changes: [
        {
          id: "page-title",
          kind: "changed",
          before: {
            id: "page-title",
            title: "Document <title>",
            category: "metadata",
            status: "fail",
            summary: "No <title> element found in initial HTML.",
            evidence: { count: 0, title: null, length: 0 },
            suggestion: "Add a <title> element.",
          },
          after: {
            id: "page-title",
            title: "Document <title>",
            category: "metadata",
            status: "pass",
            summary: `Document <title> is present: ${maliciousTitle}`,
            evidence: { count: 1, title: maliciousTitle, length: maliciousTitle.length },
            suggestion: "Keep <title> accurate.",
          },
        },
        {
          id: "html-lang",
          kind: "unchanged",
          before: {
            id: "html-lang",
            title: "Document language (<html lang>)",
            category: "metadata",
            status: "pass",
            summary: '<html lang="en"> is declared.',
            evidence: { htmlLang: "en", contentLanguageHeader: null },
            suggestion: "Confirm language matches content.",
          },
          after: {
            id: "html-lang",
            title: "Document language (<html lang>)",
            category: "metadata",
            status: "pass",
            summary: '<html lang="en"> is declared.',
            evidence: { htmlLang: "en", contentLanguageHeader: null },
            suggestion: "Confirm language matches content.",
          },
        },
      ],
    };

    const jsonOutput = formatRender(report, "json");
    const parsed = JSON.parse(jsonOutput);
    assert.equal(parsed.schemaVersion, "0.3.0");
    assert.equal(parsed.changes.length, 2);
    assert.equal(parsed.browserVersion, "131.0.0.0");

    const textOutput = formatRender(report, "text");
    assert.match(textOutput, /schema 0\.3\.0/);
    assert.match(textOutput, /\[CHANGED\] page-title/);
    assert.match(textOutput, /\[UNCHANGED\] html-lang/);
    assert.match(textOutput, /1000ms after DOMContentLoaded/);
    assert.match(textOutput, /Warnings:/);

    const htmlOutput = formatRender(report, "html");
    assert.match(htmlOutput, /^<!DOCTYPE html>/);
    assert.match(
      htmlOutput,
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">/
    );
    assert.equal(htmlOutput.includes("<script>"), false);
    assert.equal(htmlOutput.includes("</script>"), false);
    assert.equal(htmlOutput.includes("<img src=x onerror="), false);
    assert.equal(htmlOutput.includes("<svg onload="), false);
    assert.equal(htmlOutput.includes("</title><script>"), false);

    const $ = load(htmlOutput);
    assert.equal($("script, [onerror], [onload]").length, 0);
    assert.equal($(".compare-grid").length, 2);
    assert.equal($(".side-panel").length, 4);

    const evidenceRecords = $("pre code")
      .toArray()
      .map((el) => JSON.parse($(el).text()));
    assert.ok(evidenceRecords.some((record) => record.title === maliciousTitle));
    assert.ok(evidenceRecords.some((record) => record.title === null));
  });
});

describe("geo-evidence renderUrl real browser comparison (opt-in)", () => {
  const realBrowser = resolveRealBrowserOption();

  it(
    "compares initial HTML and JS-rendered DOM from the same navigation without crawling or probing origin files",
    { skip: realBrowser.skip },
    async () => {
      let baseUrl = "";
      const server = await startFixtureServer((req, res) => {
        if (req.url === "/spa") {
          res.writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "x-robots-tag": "all",
          });
          res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Shell</title>
</head>
<body>
  <div id="root"></div>
  <script>
    setTimeout(() => {
      document.title = "Hydrated Field Notes Product Overview";
      const root = document.getElementById("root");
      root.innerHTML = \`
        <main>
          <h1>Field Notes Hydrated Heading</h1>
          <p>${"Client-side rendered product facts and documentation summary. ".repeat(8)}</p>
          <a href="/docs">Documentation</a>
        </main>
      \`;
      const ld = document.createElement("script");
      ld.type = "application/ld+json";
      ld.textContent = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "WebPage",
        "name": "Field Notes Hydrated",
        "url": "${baseUrl}/spa"
      });
      document.head.appendChild(ld);
    }, 30);
  </script>
</body>
</html>`);
          return;
        }
        if (req.url === "/favicon.ico") {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(404, { "content-type": "text/plain" });
        res.end("Not Found");
      });
      baseUrl = server.baseUrl;

      try {
        const report = await renderUrl(`${baseUrl}/spa`, {
          waitMs: 300,
          browserPath: realBrowser.browserPath,
        });

        assert.equal(report.schemaVersion, "0.3.0");
        assert.equal(report.inputUrl, `${baseUrl}/spa`);
        assert.equal(report.initialUrl, `${baseUrl}/spa`);
        assert.equal(report.finalUrl, `${baseUrl}/spa`);
        assert.equal(report.waitMs, 300);
        assert.ok(report.browserVersion.length > 0);
        assert.equal(Number.isNaN(Date.parse(report.auditedAt)), false);
        assert.ok(report.warnings.some((w) => /observation/i.test(w)));

        // Call compareChecks with comparable=false so differences are marked as neutral changed
        const textChange = findChange(report, "static-visible-text");
        assert.equal(textChange.kind, "changed");
        assert.equal(textChange.before.status, "fail");
        assert.equal(textChange.after.status, "pass");

        const h1Change = findChange(report, "heading-h1");
        assert.equal(h1Change.kind, "changed");
        assert.equal(h1Change.before.status, "fail");
        assert.equal(h1Change.after.status, "pass");

        const titleChange = findChange(report, "page-title");
        assert.equal(titleChange.kind, "changed");
        assert.equal(titleChange.before.evidence.title, "Shell");
        assert.equal(
          titleChange.after.evidence.title,
          "Hydrated Field Notes Product Overview"
        );

        const ldChange = findChange(report, "json-ld");
        assert.equal(ldChange.kind, "changed");
        assert.equal(ldChange.before.status, "info");
        assert.equal(ldChange.after.status, "pass");

        const linksChange = findChange(report, "visible-links");
        assert.equal(linksChange.kind, "changed");
        assert.equal(linksChange.after.evidence.internal, 1);

        // Confirm in-page links are not crawled and robots/sitemap/llms are not requested
        const requestedPaths = server.requests.map((r) => r.url);
        assert.equal(requestedPaths.filter((p) => p === "/spa").length, 1);
        assert.equal(requestedPaths.includes("/robots.txt"), false);
        assert.equal(requestedPaths.includes("/sitemap.xml"), false);
        assert.equal(requestedPaths.includes("/llms.txt"), false);
        assert.equal(requestedPaths.includes("/docs"), false);

        const html = formatRender(report, "html");
        assert.match(html, /Content-Security-Policy/);
        assert.match(html, /Field Notes Hydrated Heading/);
      } finally {
        await server.close();
      }
    }
  );

  it(
    "warns on client-side location changes, reuses HTTP headers, and rejects non-2xx or non-HTML responses",
    { skip: realBrowser.skip },
    async () => {
      const server = await startFixtureServer((req, res) => {
        if (req.url === "/start") {
          res.writeHead(200, {
            "content-type": "text/html; charset=utf-8",
            "x-robots-tag": "noindex",
          });
          res.end(`<!DOCTYPE html>
<html lang="en">
<head><title>Location Shift Fixture Page</title></head>
<body>
  <h1>Initial</h1>
  <p>${"Static paragraph text for location change verification. ".repeat(6)}</p>
  <script>
    history.replaceState(null, "", "/after-render");
  </script>
</body>
</html>`);
          return;
        }
        if (req.url === "/error") {
          res.writeHead(500, { "content-type": "text/html; charset=utf-8" });
          res.end("<html><body>Server Error</body></html>");
          return;
        }
        if (req.url === "/json") {
          res.writeHead(200, { "content-type": "application/json" });
          res.end('{"ok":true}');
          return;
        }
        if (req.url === "/favicon.ico") {
          res.writeHead(204);
          res.end();
          return;
        }
        res.writeHead(404);
        res.end();
      });

      try {
        const report = await renderUrl(`${server.baseUrl}/start`, {
          waitMs: 100,
          browserPath: realBrowser.browserPath,
        });

        assert.equal(report.initialUrl, `${server.baseUrl}/start`);
        assert.equal(report.finalUrl, `${server.baseUrl}/after-render`);
        assert.ok(
          report.warnings.some((w) => w.includes("/after-render")),
          "Expected location-change warning referencing final URL."
        );

        // X-Robots-Tag: noindex on the same response should be analyzed in both initial and rendered checks
        const robotsChange = findChange(report, "robots-noindex");
        assert.equal(robotsChange.before.status, "fail");
        assert.equal(robotsChange.after.status, "fail");

        await assert.rejects(
          () =>
            renderUrl(`${server.baseUrl}/error`, {
              waitMs: 0,
              browserPath: realBrowser.browserPath,
            }),
          AuditRequestError
        );

        await assert.rejects(
          () =>
            renderUrl(`${server.baseUrl}/json`, {
              waitMs: 0,
              browserPath: realBrowser.browserPath,
            }),
          AuditRequestError
        );
      } finally {
        await server.close();
      }
    }
  );
});
