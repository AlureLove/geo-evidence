import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AuditRequestError,
  SCHEMA_VERSION,
  TOOL_VERSION,
  auditUrl,
} from "../dist/index.js";
import { findCheck, startFixtureServer } from "./helpers.mjs";

function buildWellFormedHtml(baseUrl) {
  const pageUrl = `${baseUrl}/product`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Field Notes App — Offline Markdown Notebook</title>
  <meta name="description" content="Field Notes is an offline-first Markdown notebook for research teams with transparent pricing and local export.">
  <link rel="canonical" href="${pageUrl}">
  <link rel="alternate" hreflang="en" href="${pageUrl}">
  <link rel="alternate" hreflang="ja" href="${baseUrl}/ja/product">
  <link rel="alternate" hreflang="x-default" href="${pageUrl}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="Field Notes App">
  <meta property="og:description" content="Offline-first Markdown notebook for technical teams.">
  <meta property="og:url" content="${pageUrl}">
  <meta property="og:image" content="${baseUrl}/assets/preview.png">
  <style>
    .hidden-style-token { color: red; }
  </style>
  <script type="application/ld+json">
  [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      "name": "Field Notes Labs",
      "url": "${baseUrl}"
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      "name": "Field Notes",
      "url": "${baseUrl}"
    }
  ]
  </script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "name": "Field Notes Product Overview",
        "url": "${pageUrl}"
      },
      {
        "@type": ["SoftwareApplication", "Product"],
        "name": "Field Notes Desktop",
        "applicationCategory": "ProductivityApplication"
      }
    ]
  }
  </script>
</head>
<body>
  <main>
    <h1>Field Notes Desktop Overview</h1>
    <p>Field Notes is an offline-first Markdown notebook designed for engineering and product research teams. Every document is stored locally as plain text with full revision history, predictable annual licensing, and zero mandatory cloud sync.</p>
    <p>Teams can inspect verified product capabilities, export clean HTML or JSON snapshots, and compare specifications across macOS, Linux, and Windows without vendor lock-in.</p>
    <img src="/assets/editor.png" alt="Field Notes split-pane Markdown editor">
    <img src="/assets/divider.svg" alt="">
    <nav>
      <a href="/pricing">Pricing</a>
      <a href="https://example.org/docs">External Documentation</a>
      <a href="mailto:support@fieldnotes.example">Email Support</a>
      <a href="tel:+1-555-0100">Call Support</a>
    </nav>
  </main>
  <script>
    const SECRET_SCRIPT_MARKER = "THIS_SCRIPT_TEXT_MUST_NOT_BE_VISIBLE";
  </script>
</body>
</html>`;
}

describe("geo-evidence auditUrl", () => {
  it("audits a well-formed page and probes only origin root files without crawling links", async () => {
    let baseUrl = "";
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/product") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(buildWellFormedHtml(baseUrl));
        return;
      }
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        res.end(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
        return;
      }
      if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml; charset=utf-8" });
        res.end(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${baseUrl}/product</loc></url></urlset>`
        );
        return;
      }
      if (req.url === "/llms.txt") {
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        res.end(
          `# Field Notes\n\n> Documentation index\n\n- [Product](${baseUrl}/product)\n`
        );
        return;
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not Found");
    });
    baseUrl = server.baseUrl;

    try {
      const report = await auditUrl(`${baseUrl}/product`);

      assert.equal(report.schemaVersion, SCHEMA_VERSION);
      assert.equal(report.tool.version, TOOL_VERSION);
      assert.equal("score" in report, false);
      assert.equal(report.target.finalUrl, `${baseUrl}/product`);
      assert.equal(report.target.redirectChain.length, 0);
      assert.equal(report.counts.fail, 0);
      assert.equal(report.counts.warn, 0);
      assert.equal(report.counts.pass, report.checks.length);

      const textCheck = findCheck(report, "static-visible-text");
      assert.equal(textCheck.status, "pass");
      assert.equal(
        String(textCheck.evidence.excerpt).includes("THIS_SCRIPT_TEXT_MUST_NOT_BE_VISIBLE"),
        false
      );
      assert.equal(
        String(textCheck.evidence.excerpt).includes("hidden-style-token"),
        false
      );

      const jsonLd = findCheck(report, "json-ld");
      assert.equal(jsonLd.status, "pass");
      assert.equal(jsonLd.evidence.hasGraph, true);
      assert.equal(jsonLd.evidence.hasTopLevelArray, true);
      assert.deepEqual(jsonLd.evidence.types, [
        "Organization",
        "WebSite",
        "WebPage",
        "SoftwareApplication",
        "Product",
      ]);

      const imgAlt = findCheck(report, "image-alt");
      assert.equal(imgAlt.status, "pass");
      assert.equal(imgAlt.evidence.withDescriptiveAlt, 1);
      assert.equal(imgAlt.evidence.withEmptyAlt, 1);
      assert.equal(imgAlt.evidence.missingAlt, 0);

      const links = findCheck(report, "visible-links");
      assert.equal(links.status, "pass");
      assert.equal(links.evidence.internal, 1);
      assert.equal(links.evidence.external, 1);
      assert.equal(links.evidence.mailto, 1);
      assert.equal(links.evidence.tel, 1);

      const crawler = findCheck(report, "crawler-access");
      assert.equal(crawler.status, "pass");
      assert.equal(crawler.evidence.googlebot.allowed, true);
      assert.equal(crawler.evidence.oaiSearchBot.allowed, true);

      const sitemap = findCheck(report, "sitemap-xml");
      assert.equal(sitemap.status, "pass");
      assert.equal(sitemap.evidence.includesTargetUrl, true);

      const llms = findCheck(report, "llms-txt");
      assert.equal(llms.status, "pass");

      // Verify only the target URL and 3 origin probe paths are fetched, without fetching /pricing or other links
      const requestedPaths = server.requests.map((r) => r.url).sort();
      assert.deepEqual(requestedPaths, [
        "/llms.txt",
        "/product",
        "/robots.txt",
        "/sitemap.xml",
      ]);
    } finally {
      await server.close();
    }
  });

  it("follows cross-origin redirects and probes only the final origin", async () => {
    let destBaseUrl = "";
    const destServer = await startFixtureServer((req, res) => {
      if (req.url === "/final") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(`<!DOCTYPE html><html lang="en"><head>
          <title>Final Destination Page Title</title>
          <link rel="canonical" href="${destBaseUrl}/final">
        </head><body><h1>Final Page</h1><p>${"Verified static content for final landing page. ".repeat(8)}</p><a href="/contact">Contact</a></body></html>`);
        return;
      }
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("User-agent: *\nAllow: /\n");
        return;
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not Found");
    });
    destBaseUrl = destServer.baseUrl;

    const originServer = await startFixtureServer((req, res) => {
      if (req.url === "/old") {
        res.writeHead(301, { location: "/mid" });
        res.end();
        return;
      }
      if (req.url === "/mid") {
        res.writeHead(302, { location: `${destBaseUrl}/final` });
        res.end();
        return;
      }
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("User-agent: *\nDisallow: /\n");
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      const report = await auditUrl(`${originServer.baseUrl}/old`);

      assert.equal(report.target.inputUrl, `${originServer.baseUrl}/old`);
      assert.equal(report.target.finalUrl, `${destBaseUrl}/final`);
      assert.equal(report.target.finalOrigin, destBaseUrl);
      assert.equal(report.target.redirectChain.length, 2);
      assert.equal(report.target.redirectChain[0].status, 301);
      assert.equal(report.target.redirectChain[1].status, 302);

      // Initial origin must not receive robots/sitemap/llms probe requests
      assert.deepEqual(
        originServer.requests.map((r) => r.url),
        ["/old", "/mid"]
      );
      assert.deepEqual(
        destServer.requests.map((r) => r.url).sort(),
        ["/final", "/llms.txt", "/robots.txt", "/sitemap.xml"]
      );

      assert.equal(findCheck(report, "crawler-access").status, "pass");
      assert.equal(findCheck(report, "llms-txt").status, "info");
    } finally {
      await originServer.close();
      await destServer.close();
    }
  });

  it("detects JS shells, X-Robots-Tag noindex, invalid JSON-LD, missing vs empty alt, and bot-specific disallow", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/app/dashboard") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "x-robots-tag": "OAI-SearchBot: noindex",
        });
        res.end(`<!DOCTYPE html>
<html>
<head>
  <title>   </title>
  <meta name="robots" content="index, follow">
  <script type="application/ld+json">{ invalid json</script>
</head>
<body>
  <div id="root"></div>
  <noscript>Please enable JavaScript to use this application.</noscript>
  <script>window.__BOOTSTRAP__ = "${"x".repeat(500)}";</script>
  <img src="/logo.png">
  <img src="/decor.png" alt="">
  <img src="/chart.png" alt="Quarterly revenue chart">
</body>
</html>`);
        return;
      }
      if (req.url === "/robots.txt") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end(
          "User-agent: *\nAllow: /\n\nUser-agent: OAI-SearchBot\nDisallow: /app/\n"
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      const report = await auditUrl(`${server.baseUrl}/app/dashboard`);

      const textCheck = findCheck(report, "static-visible-text");
      assert.equal(textCheck.status, "fail");
      assert.equal(textCheck.evidence.charCount, 0);
      assert.deepEqual(textCheck.evidence.emptyAppShellContainers, ["#root"]);

      assert.equal(findCheck(report, "page-title").status, "fail");
      assert.equal(findCheck(report, "heading-h1").status, "fail");
      assert.equal(findCheck(report, "robots-noindex").status, "fail");
      assert.equal(findCheck(report, "json-ld").status, "fail");

      const imgCheck = findCheck(report, "image-alt");
      assert.equal(imgCheck.status, "warn");
      assert.equal(imgCheck.evidence.missingAlt, 1);
      assert.equal(imgCheck.evidence.withEmptyAlt, 1);
      assert.equal(imgCheck.evidence.withDescriptiveAlt, 1);

      const crawlerCheck = findCheck(report, "crawler-access");
      assert.equal(crawlerCheck.status, "fail");
      assert.equal(crawlerCheck.evidence.googlebot.allowed, true);
      assert.equal(crawlerCheck.evidence.oaiSearchBot.allowed, false);
    } finally {
      await server.close();
    }
  });

  it("treats 404 robots as non-blocking and distinguishes HTML 200 fallbacks from real probe files", async () => {
    const notFoundServer = await startFixtureServer((req, res) => {
      if (req.url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          `<!DOCTYPE html><html lang="en"><head><title>Clean Site Without Origin Files</title></head><body><h1>Home</h1><p>${"Clear static content describing the service. ".repeat(8)}</p><a href="/about">About</a></body></html>`
        );
        return;
      }
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not Found");
    });

    const fallbackServer = await startFixtureServer((req, res) => {
      if (req.url === "/robots.txt" || req.url === "/llms.txt") {
        // Detect full HTML documents as HTML fallback even when mislabeled as text/plain
        res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
        res.end("<!DOCTYPE html><html><head><title>SPA</title></head><body><div id='root'></div></body></html>");
        return;
      }
      if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end("<!DOCTYPE html><html><body>SPA Fallback</body></html>");
        return;
      }
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(
        `<!DOCTYPE html><html lang="en"><head><title>SPA Fallback Host Example</title></head><body><h1>Overview</h1><p>${"Static content on main page. ".repeat(10)}</p><a href="/docs">Docs</a></body></html>`
      );
    });

    try {
      const notFoundReport = await auditUrl(`${notFoundServer.baseUrl}/`);
      assert.equal(notFoundReport.probes.robots.classification, "not-found");
      assert.equal(findCheck(notFoundReport, "robots-txt").status, "info");
      const crawler404 = findCheck(notFoundReport, "crawler-access");
      assert.equal(crawler404.status, "pass");
      assert.equal(crawler404.evidence.googlebot.allowed, true);
      assert.equal(crawler404.evidence.oaiSearchBot.allowed, true);
      assert.equal(findCheck(notFoundReport, "llms-txt").status, "info");

      const fallbackReport = await auditUrl(`${fallbackServer.baseUrl}/`);
      assert.equal(fallbackReport.probes.robots.classification, "html-fallback");
      assert.equal(fallbackReport.probes.sitemap.classification, "html-fallback");
      assert.equal(fallbackReport.probes.llms.classification, "html-fallback");
      assert.equal(findCheck(fallbackReport, "robots-txt").status, "warn");
      assert.equal(findCheck(fallbackReport, "crawler-access").status, "warn");
      assert.equal(findCheck(fallbackReport, "sitemap-xml").status, "warn");
      assert.equal(findCheck(fallbackReport, "llms-txt").status, "warn");
    } finally {
      await notFoundServer.close();
      await fallbackServer.close();
    }
  });

  it("validates malformed XML sitemaps, supports sitemapindex, and tolerates optional probe failures", async () => {
    let baseUrl = "";
    const malformedAndErrorServer = await startFixtureServer((req, res) => {
      if (req.url === "/page") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          `<!DOCTYPE html><html lang="en"><head><title>Resilient Probe Handling Page</title></head><body><h1>Resilient</h1><p>${"Main page content remains auditable even when probes fail. ".repeat(6)}</p><a href="/help">Help</a></body></html>`
        );
        return;
      }
      if (req.url === "/robots.txt") {
        res.writeHead(503, { "content-type": "text/plain" });
        res.end("Service Unavailable");
        return;
      }
      if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end("<urlset><url><loc>https://example.com/</url></urlset>");
        return;
      }
      if (req.url === "/llms.txt") {
        req.socket.destroy();
        return;
      }
      res.writeHead(404);
      res.end();
    });

    const sitemapIndexServer = await startFixtureServer((req, res) => {
      if (req.url === "/") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        res.end(
          `<!DOCTYPE html><html lang="en"><head><title>Sitemap Index Example Page</title></head><body><h1>Index Host</h1><p>${"Static body content for sitemapindex validation. ".repeat(7)}</p><a href="/docs">Docs</a></body></html>`
        );
        return;
      }
      if (req.url === "/sitemap.xml") {
        res.writeHead(200, { "content-type": "application/xml" });
        res.end(
          `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><sitemap><loc>${baseUrl}/child-sitemap.xml</loc></sitemap></sitemapindex>`
        );
        return;
      }
      res.writeHead(404);
      res.end();
    });
    baseUrl = sitemapIndexServer.baseUrl;

    try {
      const report = await auditUrl(`${malformedAndErrorServer.baseUrl}/page`);
      assert.equal(report.probes.robots.classification, "http-error");
      assert.equal(findCheck(report, "robots-txt").status, "warn");
      assert.equal(findCheck(report, "crawler-access").status, "warn");
      assert.equal(report.probes.sitemap.classification, "invalid-format");
      assert.equal(findCheck(report, "sitemap-xml").status, "fail");
      assert.equal(report.probes.llms.classification, "fetch-error");
      assert.equal(findCheck(report, "llms-txt").status, "info");

      const indexReport = await auditUrl(`${sitemapIndexServer.baseUrl}/`);
      const sitemapCheck = findCheck(indexReport, "sitemap-xml");
      assert.equal(sitemapCheck.status, "pass");
      assert.equal(sitemapCheck.evidence.sitemapType, "sitemapindex");
      assert.equal(sitemapCheck.evidence.childSitemapCount, 1);
      assert.equal(sitemapCheck.evidence.childSitemapsFetched, false);
      assert.equal(
        sitemapIndexServer.requests.some((r) => r.url === "/child-sitemap.xml"),
        false
      );
    } finally {
      await malformedAndErrorServer.close();
      await sitemapIndexServer.close();
    }
  });

  it("rejects non-HTML, HTTP errors, redirect loops, timeouts, and oversized main responses", async () => {
    const server = await startFixtureServer((req, res) => {
      if (req.url === "/json") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true }));
        return;
      }
      if (req.url === "/error") {
        res.writeHead(500, { "content-type": "text/html" });
        res.end("<html><body>Internal Error</body></html>");
        return;
      }
      if (req.url === "/loop") {
        res.writeHead(302, { location: "/loop" });
        res.end();
        return;
      }
      if (req.url === "/slow") {
        const timer = setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "content-type": "text/html" });
            res.end("<html><body>Slow</body></html>");
          }
        }, 500);
        timer.unref();
        return;
      }
      if (req.url === "/huge") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(`<html><body>${"A".repeat(4096)}</body></html>`);
        return;
      }
      res.writeHead(404);
      res.end();
    });

    try {
      await assert.rejects(
        () => auditUrl(`${server.baseUrl}/json`),
        AuditRequestError
      );
      await assert.rejects(
        () => auditUrl(`${server.baseUrl}/error`),
        AuditRequestError
      );
      await assert.rejects(
        () => auditUrl(`${server.baseUrl}/loop`, { maxRedirects: 3 }),
        AuditRequestError
      );
      await assert.rejects(
        () => auditUrl(`${server.baseUrl}/slow`, { timeoutMs: 80 }),
        AuditRequestError
      );
      await assert.rejects(
        () => auditUrl(`${server.baseUrl}/huge`, { maxHtmlBytes: 512 }),
        AuditRequestError
      );
    } finally {
      await server.close();
    }
  });
});
