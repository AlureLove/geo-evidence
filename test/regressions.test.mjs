import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { analyzeHtmlDocument } from "../dist/analyzers/html.js";
import {
  analyzeOriginProbes,
  decodeStandardXmlReferences,
} from "../dist/analyzers/probes.js";

function findCheck(checks, id) {
  const found = checks.find((check) => check.id === id);
  assert.ok(found, `Expected check "${id}" to be present`);
  return found;
}

function makeProbeOutcome(url, { status = 200, contentType = "text/plain", body = "" } = {}) {
  return {
    url,
    response: {
      inputUrl: url,
      finalUrl: url,
      status,
      headers: contentType ? { "content-type": contentType } : {},
      contentType,
      body,
      bytesRead: Buffer.byteLength(body, "utf8"),
      redirectChain: [],
      durationMs: 5,
    },
    error: null,
  };
}

function makeNotFoundOutcome(url) {
  return makeProbeOutcome(url, {
    status: 404,
    contentType: "text/plain",
    body: "Not Found",
  });
}

describe("HTML analyzer regressions", () => {
  test("static audits preserve mixed text and exclude inert template content", () => {
    const html = `<title>A &amp; B</title>
      <template><h1>Draft</h1><a href="/draft">Draft</a><img></template>
      <div id="app"></div>
      <div style="display:none"><h1>Hidden</h1><a href="/hidden">Hide</a></div>
      <h1>A<span>B</span></h1><p>C<br>D</p>
      <a href="/"><img alt=""><img alt="Home"></a>`;
    const checks = analyzeHtmlDocument(html, "https://example.com/", "https://example.com", {});
    const evidence = id => findCheck(checks, id).evidence;
    assert.equal(evidence("page-title").title, "A & B");
    assert.equal(evidence("static-visible-text").excerpt, "AB C D");
    assert.deepEqual(evidence("static-visible-text").emptyAppShellContainers, ["#app"]);
    assert.deepEqual(evidence("heading-h1").headings, ["AB"]);
    assert.equal(evidence("image-alt").totalImages, 2);
    assert.equal(evidence("visible-links").total, 1);
    assert.equal(evidence("visible-links").emptyLabelCount, 0);
  });

  test("static-visible-text fails on empty visible body with rendered view advice and no words claim", () => {
    const html = `<!doctype html>
<html lang="en">
<head><title>SPA Shell Page</title></head>
<body>
  <div id="root"></div>
  <script>console.log("client render");</script>
  <style>body { color: black; }</style>
  <p hidden>Hidden text</p>
</body>
</html>`;

    const checks = analyzeHtmlDocument(
      html,
      "https://example.com/",
      "https://example.com",
      {}
    );
    const visibleText = findCheck(checks, "static-visible-text");

    assert.equal(visibleText.status, "fail");
    assert.equal(visibleText.evidence.charCount, 0);
    assert.equal(visibleText.evidence.whitespaceTokenCount, 0);
    assert.equal("wordCount" in visibleText.evidence, false);
    assert.match(visibleText.suggestion, /rendered/i);
    assert.doesNotMatch(visibleText.summary, /\bwords?\b/i);
  });

  test("static-visible-text treats short nonempty Japanese and Chinese text as advisory, not fail", () => {
    const jaHtml = `<!doctype html>
<html lang="ja">
<head><title>東京気象データAPI</title></head>
<body><h1>東京気象データAPI</h1><p>リアルタイムの天気予報と履歴データを提供します。</p></body>
</html>`;
    const jaChecks = analyzeHtmlDocument(
      jaHtml,
      "https://example.jp/",
      "https://example.jp",
      {}
    );
    const jaText = findCheck(jaChecks, "static-visible-text");

    assert.equal(jaText.status, "warn");
    assert.ok(jaText.evidence.charCount > 0 && jaText.evidence.charCount < 80);
    assert.equal("wordCount" in jaText.evidence, false);
    assert.equal(typeof jaText.evidence.whitespaceTokenCount, "number");
    assert.doesNotMatch(jaText.summary, /\bwords?\b/i);
    assert.match(jaText.suggestion, /rendered/i);

    const zhHtml = `<!doctype html>
<html lang="zh-CN">
<head><title>示例文档站点</title></head>
<body><h1>示例文档</h1><p>提供简洁准确的接口说明与接入指南。</p></body>
</html>`;
    const zhChecks = analyzeHtmlDocument(
      zhHtml,
      "https://example.cn/",
      "https://example.cn",
      {}
    );
    const zhText = findCheck(zhChecks, "static-visible-text");

    assert.equal(zhText.status, "warn");
    assert.ok(zhText.evidence.charCount > 0 && zhText.evidence.charCount < 80);
    assert.doesNotMatch(zhText.summary, /\bwords?\b/i);
  });

  test("page-title restricts to head > title and ignores SVG <title>", () => {
    const withHeadTitle = `<!doctype html>
<html lang="en">
<head><title>Product Architecture Guide</title></head>
<body>
  <svg role="img"><title>Company Logo</title><rect width="10" height="10"/></svg>
  <h1>Product Architecture Guide</h1>
</body>
</html>`;
    const checksWithHead = analyzeHtmlDocument(
      withHeadTitle,
      "https://example.com/guide",
      "https://example.com",
      {}
    );
    const titleWithHead = findCheck(checksWithHead, "page-title");

    assert.equal(titleWithHead.status, "pass");
    assert.equal(titleWithHead.evidence.count, 1);
    assert.equal(titleWithHead.evidence.title, "Product Architecture Guide");

    const svgOnlyTitle = `<!doctype html>
<html lang="en">
<head></head>
<body>
  <svg role="img"><title>Company Logo</title></svg>
  <h1>Missing Document Title</h1>
</body>
</html>`;
    const checksSvgOnly = analyzeHtmlDocument(
      svgOnlyTitle,
      "https://example.com/no-title",
      "https://example.com",
      {}
    );
    const titleSvgOnly = findCheck(checksSvgOnly, "page-title");

    assert.equal(titleSvgOnly.status, "fail");
    assert.equal(titleSvgOnly.evidence.count, 0);
    assert.equal(titleSvgOnly.evidence.title, null);
  });

  test("honors <base href> for HTML canonical, hreflang, and page links while keeping HTTP Link relative to final URL", () => {
    const html = `<!doctype html>
<html lang="en">
<head>
  <base href="/catalog/">
  <title>Catalog Item Page</title>
  <link rel="canonical" href="item">
  <link rel="alternate" hreflang="en" href="item">
</head>
<body>
  <h1>Catalog Item</h1>
  <a href="related">Related</a>
</body>
</html>`;

    const checks = analyzeHtmlDocument(
      html,
      "https://example.com/dir/page",
      "https://example.com",
      {}
    );
    const canonical = findCheck(checks, "canonical-url");
    const hreflang = findCheck(checks, "hreflang-alternates");

    assert.deepEqual(canonical.evidence.resolvedUrls, [
      "https://example.com/catalog/item",
    ]);
    assert.equal(canonical.evidence.matchesFinalUrl, false);
    assert.deepEqual(hreflang.evidence.resolvedUrls, [
      "https://example.com/catalog/item",
    ]);
    assert.equal(hreflang.evidence.hasSelfReference, false);

    // HTTP Link header still resolves against finalUrl (/dir/page), unaffected by <base href="/catalog/">
    const httpLinkOnlyHtml = `<!doctype html>
<html lang="en">
<head>
  <base href="/catalog/">
  <title>HTTP Link Canonical Test</title>
</head>
<body><h1>Item</h1></body>
</html>`;
    const httpLinkChecks = analyzeHtmlDocument(
      httpLinkOnlyHtml,
      "https://example.com/dir/page",
      "https://example.com",
      { link: '<item>; rel="canonical"' }
    );
    const httpCanonical = findCheck(httpLinkChecks, "canonical-url");

    assert.deepEqual(httpCanonical.evidence.resolvedUrls, [
      "https://example.com/dir/item",
    ]);

    // Differing HTML canonical (/catalog/item) and HTTP Link canonical (/dir/item) targets should fail as a conflict
    const conflictChecks = analyzeHtmlDocument(
      html,
      "https://example.com/dir/page",
      "https://example.com",
      { link: '<item>; rel="canonical"' }
    );
    const conflictCanonical = findCheck(conflictChecks, "canonical-url");
    assert.equal(conflictCanonical.status, "fail");
    assert.deepEqual(conflictCanonical.evidence.resolvedUrls, [
      "https://example.com/catalog/item",
      "https://example.com/dir/item",
    ]);

    // Cross-origin <base href> classifies relative page links as external and resolves hreflang self-links against base
    const externalBaseHtml = `<!doctype html>
<html lang="en">
<head>
  <base href="https://cdn.other.example/catalog/">
  <title>External Base Test</title>
  <link rel="alternate" hreflang="en" href="item">
</head>
<body>
  <h1>External Base</h1>
  <a href="item">Item Link</a>
</body>
</html>`;
    const externalBaseChecks = analyzeHtmlDocument(
      externalBaseHtml,
      "https://example.com/dir/page",
      "https://example.com",
      {}
    );
    const visibleLinks = findCheck(externalBaseChecks, "visible-links");
    const externalHreflang = findCheck(externalBaseChecks, "hreflang-alternates");

    assert.equal(visibleLinks.evidence.internal, 0);
    assert.equal(visibleLinks.evidence.external, 1);
    assert.deepEqual(externalHreflang.evidence.resolvedUrls, [
      "https://cdn.other.example/catalog/item",
    ]);
  });
});

describe("Origin probes regressions", () => {
  test("HTTP 200 JSON error on /robots.txt and /llms.txt marks invalid-format, indeterminate access, and info optional llms", () => {
    const jsonError = '{"error":"Not found"}';
    const result = analyzeOriginProbes("https://example.com/docs", {
      robots: makeProbeOutcome("https://example.com/robots.txt", {
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: jsonError,
      }),
      sitemap: makeNotFoundOutcome("https://example.com/sitemap.xml"),
      llms: makeProbeOutcome("https://example.com/llms.txt", {
        status: 200,
        contentType: "application/json",
        body: jsonError,
      }),
    });

    assert.equal(result.probes.robots.classification, "invalid-format");
    assert.equal(result.probes.llms.classification, "invalid-format");

    const robotsCheck = findCheck(result.checks, "robots-txt");
    const crawlerCheck = findCheck(result.checks, "crawler-access");
    const llmsCheck = findCheck(result.checks, "llms-txt");

    assert.equal(robotsCheck.status, "warn");
    assert.equal(crawlerCheck.status, "warn");
    assert.deepEqual(crawlerCheck.evidence.googlebot, {
      allowed: null,
      status: "indeterminate",
    });
    assert.deepEqual(crawlerCheck.evidence.oaiSearchBot, {
      allowed: null,
      status: "indeterminate",
    });
    assert.equal(llmsCheck.status, "info");
  });

  test("unrecognized plain-text error on /robots.txt and /llms.txt is marked invalid-format", () => {
    const result = analyzeOriginProbes("https://example.com/docs", {
      robots: makeProbeOutcome("https://example.com/robots.txt", {
        status: 200,
        contentType: "text/plain",
        body: "Not found",
      }),
      sitemap: makeNotFoundOutcome("https://example.com/sitemap.xml"),
      llms: makeProbeOutcome("https://example.com/llms.txt", {
        status: 200,
        contentType: "text/plain",
        body: "Error: route not found",
      }),
    });

    assert.equal(result.probes.robots.classification, "invalid-format");
    assert.equal(result.probes.llms.classification, "invalid-format");

    const crawlerCheck = findCheck(result.checks, "crawler-access");
    const llmsCheck = findCheck(result.checks, "llms-txt");

    assert.equal(crawlerCheck.status, "warn");
    assert.equal(crawlerCheck.evidence.googlebot.status, "indeterminate");
    assert.equal(llmsCheck.status, "info");
  });

  test("keeps legitimate empty, comment-only, User-agent, and Sitemap-only robots.txt without blanket validity claims", () => {
    const cases = [
      { name: "empty", body: "", expectedSitemaps: [] },
      { name: "comment-only", body: "# Allow all\n# Contact webmaster\n", expectedSitemaps: [] },
      { name: "user-agent", body: "User-agent: *\nDisallow: /private/\n", expectedSitemaps: [] },
      {
        name: "sitemap-only",
        body: "Sitemap: https://example.com/sitemap.xml\n",
        expectedSitemaps: ["https://example.com/sitemap.xml"],
      },
    ];

    for (const tc of cases) {
      const result = analyzeOriginProbes("https://example.com/public", {
        robots: makeProbeOutcome("https://example.com/robots.txt", {
          status: 200,
          contentType: "text/plain; charset=utf-8",
          body: tc.body,
        }),
        sitemap: makeNotFoundOutcome("https://example.com/sitemap.xml"),
        llms: makeNotFoundOutcome("https://example.com/llms.txt"),
      });

      assert.equal(result.probes.robots.classification, "valid", tc.name);
      const robotsCheck = findCheck(result.checks, "robots-txt");
      const crawlerCheck = findCheck(result.checks, "crawler-access");

      assert.equal(robotsCheck.status, "pass", tc.name);
      assert.doesNotMatch(robotsCheck.summary, /\bvalid\b/i, tc.name);
      assert.deepEqual(robotsCheck.evidence.declaredSitemaps, tc.expectedSitemaps, tc.name);
      assert.equal(crawlerCheck.status, "pass", tc.name);
      assert.equal(crawlerCheck.evidence.googlebot.allowed, true, tc.name);
    }
  });

  test("accepts Markdown /llms.txt without links and preserves HTML fallbacks", () => {
    const markdownNoLinks = `# Example Docs

> Concise product overview and architecture notes.

## Usage
No external links required in this Markdown document.
`;
    const mdResult = analyzeOriginProbes("https://example.com/", {
      robots: makeNotFoundOutcome("https://example.com/robots.txt"),
      sitemap: makeNotFoundOutcome("https://example.com/sitemap.xml"),
      llms: makeProbeOutcome("https://example.com/llms.txt", {
        status: 200,
        contentType: "text/markdown; charset=utf-8",
        body: markdownNoLinks,
      }),
    });

    assert.equal(mdResult.probes.llms.classification, "valid");
    const llmsCheck = findCheck(mdResult.checks, "llms-txt");
    assert.equal(llmsCheck.status, "pass");
    assert.equal(llmsCheck.evidence.markdownLinkCount, 0);
    assert.equal(llmsCheck.evidence.hasH1Heading, true);
    assert.doesNotMatch(llmsCheck.summary, /\bvalid\b/i);

    const htmlFallbackBody = "<!doctype html><html><body>SPA Router Fallback</body></html>";
    const fallbackResult = analyzeOriginProbes("https://example.com/", {
      robots: makeProbeOutcome("https://example.com/robots.txt", {
        status: 200,
        contentType: "text/html",
        body: htmlFallbackBody,
      }),
      sitemap: makeProbeOutcome("https://example.com/sitemap.xml", {
        status: 200,
        contentType: "text/html",
        body: htmlFallbackBody,
      }),
      llms: makeProbeOutcome("https://example.com/llms.txt", {
        status: 200,
        contentType: "text/html",
        body: htmlFallbackBody,
      }),
    });

    assert.equal(fallbackResult.probes.robots.classification, "html-fallback");
    assert.equal(fallbackResult.probes.sitemap.classification, "html-fallback");
    assert.equal(fallbackResult.probes.llms.classification, "html-fallback");
    assert.equal(findCheck(fallbackResult.checks, "llms-txt").status, "warn");
  });

  test("sitemap decodes standard XML references in <loc> without expanding custom entities", () => {
    const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/dir/?x=1&amp;y=2</loc></url>
  <url><loc>https://example.com/num/?a=1&#38;b=2&#x26;c=3</loc></url>
</urlset>`;

    const matched = analyzeOriginProbes("https://example.com/dir/?x=1&y=2", {
      robots: makeNotFoundOutcome("https://example.com/robots.txt"),
      sitemap: makeProbeOutcome("https://example.com/sitemap.xml", {
        status: 200,
        contentType: "application/xml",
        body: sitemapXml,
      }),
      llms: makeNotFoundOutcome("https://example.com/llms.txt"),
    });

    assert.equal(matched.probes.sitemap.classification, "valid");
    const sitemapCheck = findCheck(matched.checks, "sitemap-xml");
    assert.equal(sitemapCheck.status, "pass");
    assert.equal(sitemapCheck.evidence.includesTargetUrl, true);

    const numericMatched = analyzeOriginProbes("https://example.com/num/?a=1&b=2&c=3", {
      robots: makeNotFoundOutcome("https://example.com/robots.txt"),
      sitemap: makeProbeOutcome("https://example.com/sitemap.xml", {
        status: 200,
        contentType: "application/xml",
        body: sitemapXml,
      }),
      llms: makeNotFoundOutcome("https://example.com/llms.txt"),
    });
    assert.equal(
      findCheck(numericMatched.checks, "sitemap-xml").evidence.includesTargetUrl,
      true
    );

    // Custom entities are not expanded
    assert.equal(
      decodeStandardXmlReferences("https://example.com/&custom;&amp;ok=1"),
      "https://example.com/&custom;&ok=1"
    );
    const customEntityXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE urlset [ <!ENTITY path "secret"> ]>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/&path;</loc></url>
</urlset>`;
    const customResult = analyzeOriginProbes("https://example.com/secret", {
      robots: makeNotFoundOutcome("https://example.com/robots.txt"),
      sitemap: makeProbeOutcome("https://example.com/sitemap.xml", {
        status: 200,
        contentType: "application/xml",
        body: customEntityXml,
      }),
      llms: makeNotFoundOutcome("https://example.com/llms.txt"),
    });
    assert.equal(
      findCheck(customResult.checks, "sitemap-xml").evidence.includesTargetUrl,
      false
    );
  });

  test("invalid XML that throws in fast-xml-parser returns invalid-format instead of aborting audit", () => {
    const malformedDoctypeXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE urlset [ <!INVALID> ]>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>`;

    const result = analyzeOriginProbes("https://example.com/", {
      robots: makeNotFoundOutcome("https://example.com/robots.txt"),
      sitemap: makeProbeOutcome("https://example.com/sitemap.xml", {
        status: 200,
        contentType: "application/xml",
        body: malformedDoctypeXml,
      }),
      llms: makeNotFoundOutcome("https://example.com/llms.txt"),
    });

    assert.equal(result.probes.sitemap.classification, "invalid-format");
    const sitemapCheck = findCheck(result.checks, "sitemap-xml");
    assert.equal(sitemapCheck.status, "fail");
    assert.ok(result.probes.sitemap.error);
  });
});
