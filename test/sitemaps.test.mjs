import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { auditUrl, auditBatch, diffReports, parseCliArgs } from "../dist/index.js";
import { startFixtureServer, runCli } from "./helpers.mjs";

const check = (report, id = "sitemap-xml") => report.checks.find(c => c.id === id);
const change = (before, after, id = "sitemap-xml") => diffReports(before, after).changes.find(c => c.id === id).kind;
const urlset = url => "<urlset><url><loc>" + url + "</loc></url></urlset>";
const index = urls => "<sitemapindex>" + urls.map(url => "<sitemap><loc>" + url + "</loc></sitemap>").join("") + "</sitemapindex>";

async function site(t, serve) {
  const server = await startFixtureServer((req, res) => {
    const path = req.url;
    if (path === "/robots.txt") return res.end("User-agent: *\nDisallow: /b");
    if (path === "/llms.txt") return res.end("# Example");
    if (path.endsWith(".xml")) {
      res.setHeader("content-type", "application/xml");
      return serve(path, res, server.baseUrl);
    }
    res.setHeader("content-type", "text/html");
    res.end("<html><head>" + server.meta + "</head><body>Example</body></html>");
  });
  t.after(() => server.close());
  server.meta = "<title>Example product page</title>";
  return server;
}

test("oversize by header and stream gives a local limit and supports a sitemap-only override", async t => {
  let streaming = false;
  const server = await site(t, (_, res, origin) => {
    const data = urlset(origin + "/a") + " ".repeat(2 * 1024 * 1024);
    if (streaming) res.write(data);
    else res.setHeader("content-length", Buffer.byteLength(data));
    res.end(streaming ? "" : data);
  });
  const url = server.baseUrl + "/a";
  const first = await auditUrl(url);
  assert.equal(first.probes.sitemap.classification, "size-limit");
  assert.equal(check(first).status, "info");
  assert.equal(check(first).evidence.detectedBy, "content-length");
  assert.match(check(first).suggestion, /--max-sitemap-bytes/);
  assert.doesNotMatch(check(first).suggestion, /server availability/);
  streaming = true;
  const second = await auditUrl(url);
  assert.equal(check(second).evidence.detectedBy, "stream");
  const cli = await runCli(["audit", url, "--max-sitemap-bytes", "3145728", "-f", "json"]);
  assert.equal(cli.code, 0, cli.stderr);
  const third = JSON.parse(cli.stdout);
  assert.equal(check(third).evidence.includesTargetUrl, true);
  assert.equal(change(second, third), "changed");
});

test("a concurrent batch shares probes but checks each page separately and starts fresh next time", async t => {
  const server = await site(t, (path, res, base) => res.end(path === "/sitemap.xml" ?
    index([base + "/one.xml", base + "/one.xml#fragment"]) : urlset(base + "/a")));
  const list = ["/a", "/b", "/c", "/d"].map(p => server.baseUrl + p).join("\n");
  const batch = await auditBatch(list, 2, { sitemapChildren: 2 });
  assert.equal(batch.succeeded, 4);
  for (const path of ["/sitemap.xml", "/robots.txt", "/llms.txt", "/one.xml"]) {
    assert.equal(server.requests.filter(r => r.url === path).length, 1, path);
  }
  const [a, b] = batch.results.map(r => r.report);
  assert.equal(check(a, "crawler-access").status, "pass");
  assert.equal(check(b, "crawler-access").status, "fail");
  assert.equal(a.sitemapChildren.targetUrlCoverage, "listed");
  assert.equal(b.sitemapChildren.targetUrlCoverage, "not-listed");
  await auditBatch(list, 1);
  assert.equal(server.requests.filter(r => r.url === "/sitemap.xml").length, 2);
  assert.equal(server.requests.filter(r => r.url === "/one.xml").length, 1);
});

test("bounded same-origin children reject credentials and redirects, redact secrets and preserve unknown coverage", async t => {
  const server = await site(t, (path, res, base) => {
    if (path === "/sitemap.xml") return res.end(index([
      "https://example.invalid/remote.xml", base.replace("://", "://private:secret@") + "/auth.xml",
      base + "/redirect.xml", base + "/nested.xml", base + "/broken.xml", base + "/last.xml"
    ]));
    if (path === "/redirect.xml") return res.writeHead(302, { location: "/unexpected.xml" }).end();
    if (path === "/nested.xml") return res.end(index([base + "/unexpected.xml"]));
    if (path === "/broken.xml") return res.end("<urlset>");
    res.end(urlset(base + "/a"));
  });
  const url = server.baseUrl + "/a";
  const first = await auditUrl(url);
  const report = await auditUrl(url, { sitemapChildren: 3 });
  assert.equal(change(first, report), "changed");
  assert.doesNotMatch(JSON.stringify(report), /private:secret/);
  assert.deepEqual(report.sitemapChildren.children.map(c => c.classification),
    ["cross-origin-rejected","credentials-rejected","redirect-rejected","nested-index","invalid-format"]);
  assert.equal(report.sitemapChildren.targetUrlCoverage, "unknown");
  assert.equal(check(report).evidence.includesTargetUrl, null);
  assert.equal(server.requests.some(req => ["/auth.xml", "/unexpected.xml", "/last.xml"].includes(req.url)), false);
  assert.equal((await auditUrl(url, { sitemapChildren: 4 })).sitemapChildren.targetUrlCoverage, "listed");
});

test("the combined child budget stops further requests", async t => {
  const server = await site(t, (path, res, base) => res.end(path === "/sitemap.xml" ?
    index([1,2,3,4,5].map(i => base + "/" + i + ".xml")) : urlset(base + "/other").padEnd(1024)));
  const report = await auditUrl(server.baseUrl, { sitemapChildren: 5, maxSitemapBytes: 1024 });
  assert.equal(report.sitemapChildren.combinedBytesRead, 4096);
  assert.equal(report.sitemapChildren.targetUrlCoverage, "unknown");
  assert.equal(server.requests.some(r => r.url === "/5.xml"), false);
});

test("short CJK metadata is informational while losing the tags still regresses", async t => {
  const server = await site(t, (_, res) => res.end("<urlset/>"));
  server.meta += '<meta name="description" content="A descriptive summary long enough to pass the heuristic.">';
  const before = await auditUrl(server.baseUrl);
  server.meta = '<title>中古車を探す</title><meta name="description" content="查找二手车及报价">';
  const short = await auditUrl(server.baseUrl);
  server.meta = "";
  const missing = await auditUrl(server.baseUrl);
  for (const id of ["page-title", "meta-description"]) {
    assert.equal(check(short, id).status, "info");
    assert.equal(change(before, short, id), "changed");
    assert.equal(change(short, missing, id), "regressed");
  }
});

test("robots.txt maps share the opt-in budget, even without /sitemap.xml", async t => {
  let rootIndex;
  const server = await startFixtureServer((req, res) => {
    const base = server.baseUrl;
    if (req.url === "/sitemap.xml" && rootIndex) return res.end(rootIndex);
    if (req.url === "/robots.txt") {
      res.setHeader("content-type", "text/plain");
      return res.end([
        "User-agent: *", "Allow: /", "Sitemap: " + base + "/sitemap.xml",
        "Sitemap: " + base + "/cars.xml.gz", "Sitemap: " + base + "/cars.xml.gz#duplicate",
        "Sitemap: " + base.replace("://", "://private:secret@") + "/auth.xml",
        "Sitemap: https://example.invalid/external.xml", "Sitemap: " + base + "/later.xml"
      ].join("\n"));
    }
    if (req.url === "/cars.xml.gz") {
      res.setHeader("content-type", "application/gzip");
      return res.end(gzipSync(urlset(base + "/car")));
    }
    if (req.url === "/car") return res.writeHead(200, {"content-type":"text/html"}).end("<html>Car</html>");
    res.writeHead(404).end();
  });
  t.after(() => server.close());
  const target = server.baseUrl + "/car";
  const ordinary = await auditUrl(target);
  assert.equal(ordinary.sitemapChildren, undefined);
  assert.doesNotMatch(JSON.stringify(ordinary), /private:secret/);
  const report = await auditUrl(target, { sitemapChildren: 1 });
  assert.equal(report.probes.sitemap.status, 404);
  assert.equal(report.sitemapChildren.targetUrlCoverage, "listed");
  assert.equal(report.sitemapChildren.rejectedCount, 2);
  assert.equal(report.sitemapChildren.notInspectedCount, 1);
  assert.doesNotMatch(JSON.stringify(report), /private:secret/);
  assert.equal(server.requests.filter(r => r.url === "/cars.xml.gz").length, 1);
  assert.equal(server.requests.filter(r => r.url === "/sitemap.xml").length, 2);
  assert.equal(server.requests.some(r => ["/auth.xml", "/later.xml"].includes(r.url)), false);
  rootIndex = index([]);
  const empty = await auditUrl(target, { sitemapChildren: 1 });
  assert.equal(check(empty).status, "warn");
  assert.equal(empty.sitemapChildren.targetUrlCoverage, "listed");
  rootIndex = index([server.baseUrl + "/first.xml"]);
  const limited = await auditUrl(target, { sitemapChildren: 1 });
  assert.equal(limited.sitemapChildren.children[0].url, server.baseUrl + "/first.xml");
  assert.equal(server.requests.filter(r => r.url === "/cars.xml.gz").length, 2);
});

test("a compressed root sitemap reports decompression as the source of the limit", async t => {
  const server = await site(t, (_, res, origin) => {
    res.end(gzipSync(urlset(origin + "/a") + " ".repeat(4096)));
  });
  const report = await auditUrl(server.baseUrl + "/a", { maxSitemapBytes: 1024 });
  assert.equal(check(report).evidence.detectedBy, "decompression");
  assert.match(check(report).summary, /decompressed sitemap/);
  assert.equal(check(report).status, "info");
});

test("gzip sitemaps enforce the decoded limit and reject corrupt data without double decoding", async t => {
  const server = await site(t, (path, res, origin) => {
    if (path === "/sitemap.xml") return res.end(gzipSync(index([origin+"/large.xml", origin+"/corrupt.xml", origin+"/ok.xml"])));
    if (path === "/large.xml") return res.end(gzipSync(urlset(origin + "/a") + " ".repeat(4096)));
    if (path === "/corrupt.xml") return res.end(gzipSync(urlset(origin + "/a")).subarray(0, 16));
    res.setHeader("content-encoding", "gzip");
    res.setHeader("content-type", "application/gzip");
    res.end(gzipSync(urlset(origin + "/b")));
  });
  const report = await auditUrl(server.baseUrl + "/a", { sitemapChildren: 3, maxSitemapBytes: 1024 });
  assert.deepEqual(report.sitemapChildren.children.map(c => c.classification), ["size-limit", "invalid-format", "valid"]);
  assert.equal(report.sitemapChildren.targetUrlCoverage, "unknown");
});

test("sitemap flags are bounded and restricted to online audits", () => {
  for (const args of [["audit","https://example.org"],["batch","list"],["monitor","list","--history","dir"]]) {
    assert.deepEqual(parseCliArgs([...args, "--sitemap-children=3","--max-sitemap-bytes","4096"]).sitemap,
      { sitemapChildren: 3, maxSitemapBytes: 4096 });
    assert.throws(() => parseCliArgs([...args, "--sitemap-children","11"]));
    assert.throws(() => parseCliArgs([...args, "--max-sitemap-bytes","0"]));
  }
  assert.throws(() => parseCliArgs(["history","dir","--sitemap-children","2"]));
});
