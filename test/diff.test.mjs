import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { load } from "cheerio";
import { compareChecks, diffReports } from "../dist/diff.js";
import { formatDiff } from "../dist/formatters/diff.js";
import { UsageError, auditUrl } from "../dist/index.js";
import { startFixtureServer } from "./helpers.mjs";

function makeCheck(overrides = {}) {
  return {
    id: "page-title",
    title: "Document <title>",
    category: "metadata",
    status: "pass",
    summary: "Document <title> is present (24 characters).",
    evidence: {
      count: 1,
      title: "Example Product Overview",
      length: 24,
    },
    suggestion: "Keep <title> accurate and aligned with the page heading.",
    ...overrides,
  };
}

function makeReport(overrides = {}) {
  const checks = overrides.checks ?? [makeCheck()];
  const { tool, target, ...rest } = overrides;
  return {
    schemaVersion: "0.2.0",
    auditedAt: "2026-06-01T10:00:00.000Z",
    scopeNote: "Static single-page audit.",
    probes: {
      robots: {
        kind: "robots",
        url: "https://example.com/robots.txt",
        finalUrl: "https://example.com/robots.txt",
        status: 200,
        contentType: "text/plain",
        classification: "valid",
        bytesRead: 32,
        error: null,
      },
      sitemap: {
        kind: "sitemap",
        url: "https://example.com/sitemap.xml",
        finalUrl: "https://example.com/sitemap.xml",
        status: 404,
        contentType: "text/plain",
        classification: "not-found",
        bytesRead: 9,
        error: null,
      },
      llms: {
        kind: "llms",
        url: "https://example.com/llms.txt",
        finalUrl: "https://example.com/llms.txt",
        status: 404,
        contentType: "text/plain",
        classification: "not-found",
        bytesRead: 9,
        error: null,
      },
    },
    counts: {
      total: checks.length,
      pass: checks.filter((c) => c.status === "pass").length,
      warn: checks.filter((c) => c.status === "warn").length,
      fail: checks.filter((c) => c.status === "fail").length,
      info: checks.filter((c) => c.status === "info").length,
    },
    ...rest,
    tool: {
      name: "geo-evidence",
      version: "0.2.0",
      ...(tool ?? {}),
    },
    target: {
      inputUrl: "https://example.com/product",
      finalUrl: "https://example.com/product",
      finalOrigin: "https://example.com",
      status: 200,
      contentType: "text/html; charset=utf-8",
      redirectChain: [],
      bytesRead: 2048,
      fetchDurationMs: 120,
      ...(target ?? {}),
    },
    checks,
  };
}

function findChange(diff, id) {
  const match = diff.changes.find((change) => change.id === id);
  if (!match) {
    throw new Error(`Expected diff change "${id}" not found.`);
  }
  return match;
}

describe("compareChecks", () => {
  it("classifies directional transitions on fail < warn < pass only when comparable", () => {
    const before = [
      makeCheck({ id: "c1", status: "fail", evidence: { v: 1 } }),
      makeCheck({ id: "c2", status: "fail", evidence: { v: 1 } }),
      makeCheck({ id: "c3", status: "warn", evidence: { v: 1 } }),
      makeCheck({ id: "c4", status: "pass", evidence: { v: 1 } }),
      makeCheck({ id: "c5", status: "pass", evidence: { v: 1 } }),
      makeCheck({ id: "c6", status: "warn", evidence: { v: 1 } }),
    ];
    const after = [
      makeCheck({ id: "c1", status: "warn", evidence: { v: 2 } }),
      makeCheck({ id: "c2", status: "pass", evidence: { v: 2 } }),
      makeCheck({ id: "c3", status: "pass", evidence: { v: 2 } }),
      makeCheck({ id: "c4", status: "warn", evidence: { v: 2 } }),
      makeCheck({ id: "c5", status: "fail", evidence: { v: 2 } }),
      makeCheck({ id: "c6", status: "fail", evidence: { v: 2 } }),
    ];

    const comparableChanges = compareChecks(before, after, true);
    assert.deepEqual(
      comparableChanges.map((c) => [c.id, c.kind]),
      [
        ["c1", "improved"],
        ["c2", "improved"],
        ["c3", "improved"],
        ["c4", "regressed"],
        ["c5", "regressed"],
        ["c6", "regressed"],
      ]
    );

    const suppressedChanges = compareChecks(before, after, false);
    assert.deepEqual(
      suppressedChanges.map((c) => [c.id, c.kind]),
      [
        ["c1", "changed"],
        ["c2", "changed"],
        ["c3", "changed"],
        ["c4", "changed"],
        ["c5", "changed"],
        ["c6", "changed"],
      ]
    );
  });

  it("keeps info transitions, added, and removed checks neutral", () => {
    const before = [
      makeCheck({ id: "info-to-pass", status: "info", evidence: { count: 0 } }),
      makeCheck({ id: "pass-to-info", status: "pass", evidence: { count: 1 } }),
      makeCheck({ id: "info-to-fail", status: "info", evidence: { count: 0 } }),
      makeCheck({ id: "warn-to-info", status: "warn", evidence: { count: 1 } }),
      makeCheck({ id: "removed-check", status: "fail", evidence: { count: 0 } }),
    ];
    const after = [
      makeCheck({ id: "info-to-pass", status: "pass", evidence: { count: 1 } }),
      makeCheck({ id: "pass-to-info", status: "info", evidence: { count: 0 } }),
      makeCheck({ id: "info-to-fail", status: "fail", evidence: { count: 2 } }),
      makeCheck({ id: "warn-to-info", status: "info", evidence: { count: 0 } }),
      makeCheck({ id: "added-check", status: "pass", evidence: { count: 3 } }),
    ];

    const changes = compareChecks(before, after, true);
    assert.deepEqual(
      changes.map((c) => [c.id, c.kind]),
      [
        ["info-to-pass", "changed"],
        ["pass-to-info", "changed"],
        ["info-to-fail", "changed"],
        ["warn-to-info", "changed"],
        ["removed-check", "removed"],
        ["added-check", "added"],
      ]
    );

    const removed = changes.find((c) => c.id === "removed-check");
    assert.equal(removed.after, null);
    assert.equal(removed.before.status, "fail");

    const added = changes.find((c) => c.id === "added-check");
    assert.equal(added.before, null);
    assert.equal(added.after.status, "pass");
  });

  it("ignores object key order recursively and prose differences, preserves array order, and detects same-status evidence deltas", () => {
    const before = [
      makeCheck({
        id: "reordered-keys",
        title: "Old Title",
        summary: "Old prose summary.",
        suggestion: "Old suggestion.",
        status: "pass",
        evidence: {
          a: 1,
          nested: { x: true, y: [{ first: 1, second: 2 }] },
          list: ["one", "two"],
        },
      }),
      makeCheck({
        id: "reordered-array",
        status: "pass",
        evidence: {
          types: ["Organization", "WebSite"],
        },
      }),
      makeCheck({
        id: "evidence-delta",
        status: "warn",
        evidence: {
          missingAlt: 1,
        },
      }),
    ];

    const after = [
      makeCheck({
        id: "reordered-keys",
        title: "New Title Copy",
        summary: "Updated wording without factual evidence changes.",
        suggestion: "Revised suggestion wording.",
        status: "pass",
        evidence: {
          list: ["one", "two"],
          nested: { y: [{ second: 2, first: 1 }], x: true },
          a: 1,
        },
      }),
      makeCheck({
        id: "reordered-array",
        status: "pass",
        evidence: {
          types: ["WebSite", "Organization"],
        },
      }),
      makeCheck({
        id: "evidence-delta",
        status: "warn",
        evidence: {
          missingAlt: 3,
        },
      }),
    ];

    const changes = compareChecks(before, after, true);
    assert.deepEqual(
      changes.map((c) => [c.id, c.kind]),
      [
        ["reordered-keys", "unchanged"],
        ["reordered-array", "changed"],
        ["evidence-delta", "changed"],
      ]
    );
  });

  it("treats probe failures and indeterminate crawler access as unknown rather than improved or regressed", () => {
    const before = [
      makeCheck({
        id: "crawler-access",
        category: "crawlability",
        status: "fail",
        evidence: {
          targetUrl: "https://example.com/",
          robotsUrl: "https://example.com/robots.txt",
          googlebot: { allowed: false, matchingLine: 2 },
          oaiSearchBot: { allowed: true, matchingLine: null },
        },
      }),
      makeCheck({
        id: "sitemap-xml",
        category: "discovery",
        status: "fail",
        evidence: {
          url: "https://example.com/sitemap.xml",
          classification: "invalid-format",
          parseError: "Unclosed tag",
        },
      }),
      makeCheck({
        id: "robots-txt",
        category: "crawlability",
        status: "warn",
        evidence: {
          url: "https://example.com/robots.txt",
          classification: "fetch-error",
          error: "Request timed out",
        },
      }),
    ];

    const after = [
      makeCheck({
        id: "crawler-access",
        category: "crawlability",
        status: "warn",
        evidence: {
          targetUrl: "https://example.com/",
          robotsUrl: "https://example.com/robots.txt",
          classification: "html-fallback",
          googlebot: { allowed: null, status: "indeterminate" },
          oaiSearchBot: { allowed: null, status: "indeterminate" },
        },
      }),
      makeCheck({
        id: "sitemap-xml",
        category: "discovery",
        status: "warn",
        evidence: {
          url: "https://example.com/sitemap.xml",
          status: 503,
          classification: "http-error",
        },
      }),
      makeCheck({
        id: "robots-txt",
        category: "crawlability",
        status: "pass",
        evidence: {
          url: "https://example.com/robots.txt",
          status: 200,
          classification: "valid",
        },
      }),
    ];

    const changes = compareChecks(before, after, true);
    assert.deepEqual(
      changes.map((c) => [c.id, c.kind]),
      [
        ["crawler-access", "changed"],
        ["sitemap-xml", "changed"],
        ["robots-txt", "changed"],
      ]
    );

    // Reverse transitions (from unknown/error to definite fail or pass) must also not be marked as improved or regressed
    const reverseChanges = compareChecks(after, before, true);
    assert.deepEqual(
      reverseChanges.map((c) => [c.id, c.kind]),
      [
        ["crawler-access", "changed"],
        ["sitemap-xml", "changed"],
        ["robots-txt", "changed"],
      ]
    );
  });

  it("handles prototype-sensitive IDs and evidence keys safely and rejects duplicate IDs", () => {
    const protoEvidenceA = JSON.parse('{"__proto__":{"a":1},"ok":true}');
    const protoEvidenceB = JSON.parse('{"ok":true,"__proto__":{"a":1}}');

    const changes = compareChecks(
      [
        makeCheck({ id: "__proto__", status: "pass", evidence: protoEvidenceA }),
        makeCheck({ id: "toString", status: "warn", evidence: { x: 1 } }),
      ],
      [
        makeCheck({ id: "__proto__", status: "pass", evidence: protoEvidenceB }),
        makeCheck({ id: "toString", status: "pass", evidence: { x: 2 } }),
      ],
      true
    );

    assert.deepEqual(
      changes.map((c) => [c.id, c.kind]),
      [
        ["__proto__", "unchanged"],
        ["toString", "improved"],
      ]
    );

    assert.throws(
      () =>
        compareChecks(
          [makeCheck({ id: "dup" }), makeCheck({ id: "dup" })],
          [makeCheck({ id: "dup" })],
          true
        ),
      UsageError
    );
  });
});

describe("diffReports", () => {
  it("ignores volatile timestamps, fetchDurationMs, prose, and URL fragments on comparable reports", () => {
    const before = makeReport({
      auditedAt: "2026-06-01T10:00:00.000Z",
      scopeNote: "Old scope wording.",
      target: {
        finalUrl: "https://example.com/product#overview",
        fetchDurationMs: 85,
      },
      checks: [
        makeCheck({ id: "page-title", status: "pass", summary: "Old summary." }),
      ],
    });

    const after = makeReport({
      auditedAt: "2026-06-02T12:30:00.000Z",
      scopeNote: "Updated scope wording.",
      target: {
        finalUrl: "https://example.com/product#pricing",
        fetchDurationMs: 412,
      },
      checks: [
        makeCheck({ id: "page-title", status: "pass", summary: "New summary." }),
      ],
    });

    const diff = diffReports(before, after);
    assert.equal(diff.schemaVersion, "0.3.0");
    assert.equal(diff.comparable, true);
    assert.deepEqual(diff.warnings, []);
    assert.equal("score" in diff, false);
    assert.equal(diff.before.finalUrl, "https://example.com/product#overview");
    assert.equal(diff.after.finalUrl, "https://example.com/product#pricing");
    assert.equal(diff.before.auditedAt, "2026-06-01T10:00:00.000Z");
    assert.equal(diff.after.auditedAt, "2026-06-02T12:30:00.000Z");
    assert.equal(diff.before.version, "0.2.0");
    assert.equal(diff.after.version, "0.2.0");
    assert.deepEqual(diff.counts, {
      improved: 0,
      regressed: 0,
      changed: 0,
      added: 0,
      removed: 0,
      unchanged: 1,
    });
  });

  it("warns and suppresses direction when final URL, tool version, schema version, or chronology differs", () => {
    const baseBefore = makeReport({
      schemaVersion: "0.2.0",
      tool: { name: "geo-evidence", version: "0.2.0" },
      auditedAt: "2026-06-01T10:00:00.000Z",
      target: { finalUrl: "https://example.com/a" },
      checks: [makeCheck({ id: "page-title", status: "fail", evidence: { count: 0 } })],
    });

    // 1. Final URL differs (query string)
    const urlDiff = diffReports(
      baseBefore,
      makeReport({
        auditedAt: "2026-06-02T10:00:00.000Z",
        target: { finalUrl: "https://example.com/a?lang=ja" },
        checks: [makeCheck({ id: "page-title", status: "pass", evidence: { count: 1 } })],
      })
    );
    assert.equal(urlDiff.comparable, false);
    assert.equal(urlDiff.warnings.length, 1);
    assert.match(urlDiff.warnings[0], /Final URL differs/);
    assert.equal(findChange(urlDiff, "page-title").kind, "changed");

    // 2. Tool version differs
    const versionDiff = diffReports(
      baseBefore,
      makeReport({
        tool: { name: "geo-evidence", version: "0.3.0" },
        auditedAt: "2026-06-02T10:00:00.000Z",
        target: { finalUrl: "https://example.com/a" },
        checks: [makeCheck({ id: "page-title", status: "pass", evidence: { count: 1 } })],
      })
    );
    assert.equal(versionDiff.comparable, false);
    assert.equal(versionDiff.warnings.length, 1);
    assert.match(versionDiff.warnings[0], /Tool version differs/);
    assert.equal(findChange(versionDiff, "page-title").kind, "changed");

    // 3. Schema version differs (v0.2.0 vs v0.3.0 both accepted)
    const schemaDiff = diffReports(
      baseBefore,
      makeReport({
        schemaVersion: "0.3.0",
        auditedAt: "2026-06-02T10:00:00.000Z",
        target: { finalUrl: "https://example.com/a" },
        checks: [makeCheck({ id: "page-title", status: "pass", evidence: { count: 1 } })],
      })
    );
    assert.equal(schemaDiff.comparable, false);
    assert.equal(schemaDiff.warnings.length, 1);
    assert.match(schemaDiff.warnings[0], /Schema version differs/);
    assert.equal(findChange(schemaDiff, "page-title").kind, "changed");

    // 4. Inputs chronologically reversed (including timezone offsets)
    const reversedDiff = diffReports(
      makeReport({
        auditedAt: "2026-06-02T12:00:00+00:00",
        target: { finalUrl: "https://example.com/a" },
        checks: [makeCheck({ id: "page-title", status: "fail", evidence: { count: 0 } })],
      }),
      makeReport({
        auditedAt: "2026-06-02T19:00:00+09:00", // = 10:00Z, earlier than before
        target: { finalUrl: "https://example.com/a" },
        checks: [makeCheck({ id: "page-title", status: "pass", evidence: { count: 1 } })],
      })
    );
    assert.equal(reversedDiff.comparable, false);
    assert.equal(reversedDiff.warnings.length, 1);
    assert.match(reversedDiff.warnings[0], /chronologically reversed/);
    assert.equal(findChange(reversedDiff, "page-title").kind, "changed");

    // 5. Multiple mismatches accumulate all warnings
    const multiDiff = diffReports(
      makeReport({
        schemaVersion: "0.2.0",
        tool: { name: "geo-evidence", version: "0.2.0" },
        auditedAt: "2026-06-05T10:00:00Z",
        target: { finalUrl: "https://example.com/one" },
      }),
      makeReport({
        schemaVersion: "0.3.0",
        tool: { name: "geo-evidence", version: "0.3.1" },
        auditedAt: "2026-06-01T10:00:00Z",
        target: { finalUrl: "https://example.com/two" },
      })
    );
    assert.equal(multiDiff.comparable, false);
    assert.equal(multiDiff.warnings.length, 4);
  });

  it("rejects malformed, unrelated, or non-single-page inputs clearly", () => {
    const valid = makeReport();
    const diffOutput = diffReports(valid, valid);

    const invalidInputs = [
      null,
      undefined,
      "not-an-object",
      [],
      {},
      diffOutput,
      { ...valid, pages: [valid] },
      { ...valid, schemaVersion: "0.1.0" },
      { ...valid, schemaVersion: "1.0.0" },
      { ...valid, tool: { name: "other-tool", version: "0.2.0" } },
      { ...valid, tool: { name: "geo-evidence", version: "" } },
      { ...valid, auditedAt: "not-a-timestamp" },
      { ...valid, auditedAt: "2026-06-01" },
      { ...valid, auditedAt: "2026-02-30T00:00:00Z" },
      { ...valid, target: { ...valid.target, finalUrl: "ftp://example.com/file" } },
      { ...valid, target: { ...valid.target, finalUrl: "javascript:alert(1)" } },
      { ...valid, target: { ...valid.target, finalUrl: "/relative/path" } },
      { ...valid, target: { ...valid.target, inputUrl: "file:///etc/passwd" } },
      { ...valid, checks: "not-an-array" },
      { ...valid, checks: [makeCheck({ id: "" })] },
      { ...valid, checks: [makeCheck({ id: "dup" }), makeCheck({ id: "dup" })] },
      { ...valid, checks: [makeCheck({ status: "error" })] },
      { ...valid, checks: [makeCheck({ evidence: {} })] },
      { ...valid, checks: [makeCheck({ evidence: [] })] },
      { ...valid, checks: [makeCheck({ evidence: null })] },
      { ...valid, checks: [makeCheck({ title: "" })] },
      { ...valid, checks: [makeCheck({ category: "" })] },
    ];

    for (const bad of invalidInputs) {
      assert.throws(() => diffReports(bad, valid), UsageError);
      assert.throws(() => diffReports(valid, bad), UsageError);
    }
  });

  it("never performs network requests when diffing or formatting untrusted reports", () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("Network access is forbidden during offline diff");
    };

    try {
      const before = makeReport({
        target: {
          inputUrl: "https://nonexistent.invalid/page",
          finalUrl: "https://nonexistent.invalid/page",
          finalOrigin: "https://nonexistent.invalid",
        },
        checks: [makeCheck({ status: "fail", evidence: { count: 0 } })],
      });
      const after = makeReport({
        auditedAt: "2026-06-02T10:00:00.000Z",
        target: {
          inputUrl: "https://nonexistent.invalid/page",
          finalUrl: "https://nonexistent.invalid/page",
          finalOrigin: "https://nonexistent.invalid",
        },
        checks: [makeCheck({ status: "pass", evidence: { count: 1 } })],
      });

      const diff = diffReports(before, after);
      assert.equal(diff.counts.improved, 1);
      assert.ok(formatDiff(diff, "text").includes("page-title"));
      assert.ok(formatDiff(diff, "json").includes('"improved": 1'));
      assert.ok(formatDiff(diff, "html").includes("page-title"));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("diffs real auditUrl reports offline including improvements, regressions, and probe failure neutrality", async () => {
    let phase = 1;
    let baseUrl = "";

    const server = await startFixtureServer((req, res) => {
      if (req.url === "/page") {
        res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
        if (phase === 1) {
          res.end(`<!DOCTYPE html><html lang="en"><head>
            <title>   </title>
            <meta name="description" content="Complete initial meta description with clear factual copy for testing regression.">
          </head><body>
            <p>${"Initial visible static text for offline diff testing. ".repeat(7)}</p>
            <a href="/docs">Docs</a>
          </body></html>`);
        } else {
          res.end(`<!DOCTYPE html><html lang="en"><head>
            <title>Updated Descriptive Page Title</title>
          </head><body>
            <h1>Updated Main Heading</h1>
            <p>${"Initial visible static text for offline diff testing. ".repeat(7)}</p>
            <a href="/docs">Docs</a>
          </body></html>`);
        }
        return;
      }

      if (req.url === "/robots.txt") {
        if (phase === 1) {
          res.writeHead(200, { "content-type": "text/plain" });
          res.end("User-agent: Googlebot\nDisallow: /page\n");
        } else {
          // Probe failure: returns 503, crawler-access becomes unknown warn, must never count as improved
          res.writeHead(503, { "content-type": "text/plain" });
          res.end("Service Unavailable");
        }
        return;
      }

      if (req.url === "/sitemap.xml") {
        if (phase === 1) {
          res.writeHead(200, { "content-type": "application/xml" });
          res.end("<urlset><url><loc>https://example.com/</url></urlset>");
        } else {
          // On disconnect, sitemap result is unknown, preserving the change without judging direction.
          req.socket.destroy();
        }
        return;
      }

      res.writeHead(404, { "content-type": "text/plain" });
      res.end("Not Found");
    });

    baseUrl = server.baseUrl;
    let beforeReport;
    let afterReport;
    try {
      beforeReport = await auditUrl(`${baseUrl}/page`);
      phase = 2;
      afterReport = await auditUrl(`${baseUrl}/page`);
    } finally {
      await server.close();
    }

    // Server is shut down, run diff completely offline
    const diff = diffReports(beforeReport, afterReport);
    assert.equal(diff.comparable, true);
    assert.deepEqual(diff.warnings, []);
    assert.equal(findChange(diff, "page-title").kind, "improved");
    assert.equal(findChange(diff, "heading-h1").kind, "improved");
    assert.equal(findChange(diff, "meta-description").kind, "regressed");
    assert.equal(findChange(diff, "crawler-access").kind, "changed");
    assert.equal(findChange(diff, "robots-txt").kind, "changed");
    assert.equal(findChange(diff, "sitemap-xml").kind, "changed");
    const text = findChange(diff, "static-visible-text");
    assert.equal(text.before.status, "pass");
    assert.equal(text.after.status, "pass");
    assert.doesNotMatch(text.before.evidence.excerpt, /Updated Main Heading/);
    assert.match(text.after.evidence.excerpt, /Updated Main Heading/);
    assert.equal(text.kind, "changed");
    assert.equal(findChange(diff, "html-lang").kind, "unchanged");
    assert.equal(findChange(diff, "visible-links").kind, "unchanged");
  });
});

describe("formatDiff", () => {
  it("formats text, json, and offline HTML with warnings first, counts, side-by-side evidence, and no score", () => {
    const before = makeReport({
      tool: { name: "geo-evidence", version: "0.2.0" },
      auditedAt: "2026-06-01T10:00:00.000Z",
      checks: [
        makeCheck({
          id: "page-title",
          status: "fail",
          evidence: { count: 0, title: null, length: 0 },
        }),
        makeCheck({
          id: "html-lang",
          title: "Document language",
          status: "pass",
          evidence: { htmlLang: "en", contentLanguageHeader: null },
        }),
      ],
    });

    const after = makeReport({
      tool: { name: "geo-evidence", version: "0.3.0" },
      auditedAt: "2026-06-02T10:00:00.000Z",
      checks: [
        makeCheck({
          id: "page-title",
          status: "pass",
          evidence: { length: 22, count: 1, title: "Clean Page Title Here!" },
        }),
        makeCheck({
          id: "html-lang",
          title: "Document language",
          status: "pass",
          evidence: { contentLanguageHeader: null, htmlLang: "en" },
        }),
        makeCheck({
          id: "new-v03-check",
          title: "New v0.3 Check",
          category: "discovery",
          status: "info",
          evidence: { detected: true },
        }),
      ],
    });

    const report = diffReports(before, after);

    // JSON
    const jsonOut = formatDiff(report, "json");
    const parsed = JSON.parse(jsonOut);
    assert.equal(parsed.schemaVersion, "0.3.0");
    assert.equal(parsed.comparable, false);
    assert.equal("score" in parsed, false);
    assert.equal(parsed.counts.changed, 1);
    assert.equal(parsed.counts.added, 1);
    assert.equal(parsed.counts.unchanged, 1);

    // Text: warnings first, then counts, then changes
    const textOut = formatDiff(report, "text");
    const warnIdx = textOut.indexOf("Warnings (1):");
    const countsIdx = textOut.indexOf("Counts:");
    const changesIdx = textOut.indexOf("Changes (2):");
    assert.ok(warnIdx > 0);
    assert.ok(countsIdx > warnIdx);
    assert.ok(changesIdx > countsIdx);
    assert.match(textOut, /Tool version differs/);
    assert.match(textOut, /\[CHANGED\] page-title \(fail -> pass\)/);
    assert.match(textOut, /\[ADDED\] new-v03-check \(none -> info\)/);
    assert.match(textOut, /\[UNCHANGED\] html-lang \(pass -> pass\)/);
    assert.match(textOut, /Before \[fail\]:/);
    assert.match(textOut, /After\s+\[pass\]:/);

    // HTML: offline CSP, warnings before counts and changes, side-by-side panes
    const htmlOut = formatDiff(report, "html");
    assert.match(htmlOut, /^<!DOCTYPE html>/);
    assert.match(
      htmlOut,
      /<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">/
    );
    const bodyHtml = htmlOut.slice(htmlOut.indexOf("<body>"));
    assert.ok(bodyHtml.indexOf('class="warnings-panel"') > 0);
    assert.ok(
      bodyHtml.indexOf('class="warnings-panel"') < bodyHtml.indexOf('class="counts-grid"')
    );
    assert.ok(
      bodyHtml.indexOf('class="counts-grid"') < bodyHtml.indexOf('class="change-card')
    );

    const $ = load(htmlOut);
    assert.equal($(".warnings-panel li").length, 1);
    assert.equal($(".counts-grid .count-box").length, 6);
    assert.equal($(".change-card").length, 3);
    // Each change card contains side-by-side Before / After evidence panes
    assert.equal($(".change-card").first().find(".evidence-grid .evidence-pane").length, 2);

    assert.throws(() => formatDiff(report, "xml"), UsageError);
  });

  it("safely escapes all untrusted strings in offline HTML diff output", () => {
    const xssPayload = '</title><script>alert("xss")</script><img src=x onerror=alert(1)>';
    const svgPayload = '"><svg onload=alert(2)>';

    const before = makeReport({
      tool: { name: "geo-evidence", version: `0.2.0-${svgPayload}` },
      target: {
        finalUrl: `https://example.com/a?q=${encodeURIComponent(xssPayload)}`,
      },
      checks: [
        makeCheck({
          id: `check-${svgPayload}`,
          title: xssPayload,
          category: `cat-${svgPayload}`,
          status: "fail",
          evidence: {
            malicious: xssPayload,
            attrBreak: svgPayload,
          },
        }),
      ],
    });

    const after = makeReport({
      tool: { name: "geo-evidence", version: "0.3.0" },
      auditedAt: "2026-06-02T10:00:00.000Z",
      target: {
        finalUrl: "https://example.com/b",
      },
      checks: [
        makeCheck({
          id: `check-${svgPayload}`,
          title: svgPayload,
          category: `cat-${svgPayload}`,
          status: "pass",
          evidence: {
            malicious: svgPayload,
          },
        }),
      ],
    });

    const report = diffReports(before, after);
    const html = formatDiff(report, "html");

    assert.equal(html.includes("<script>"), false);
    assert.equal(html.includes("</script>"), false);
    assert.equal(html.includes("<img src=x onerror="), false);
    assert.equal(html.includes("<svg onload="), false);
    assert.equal(html.includes("</title><script>"), false);

    const $ = load(html);
    assert.equal($("script, [onerror], [onload], a[href]").length, 0);

    const evidenceBlocks = $("pre code")
      .toArray()
      .map((el) => JSON.parse($(el).text()));
    assert.ok(evidenceBlocks.some((obj) => obj.malicious === xssPayload));
    assert.ok(evidenceBlocks.some((obj) => obj.malicious === svgPayload));
  });
});
