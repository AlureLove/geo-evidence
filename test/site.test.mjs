import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import { load } from "cheerio";

const SITE_SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "site");
const ORIGIN = "https://geo.example";
const CANARY = "canary-secret-token-9f3a7c2e";
const SRC_EXTS = new Set([".js", ".mjs", ".svg", ".json", ".css", ".ico"]);
const DIST_EXTS = new Set([".html", ".css", ".js", ".svg", ".json", ".txt", ".xml", ".webmanifest", ".ico"]);
const FAVICON_SIZES = [16, 32, 48, 64];
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const LOCALES = [
  { id: "en", rel: "index.html", url: "/", lang: /^en(?:-[a-z0-9]+)*$/i, script: /[a-z]{3,}/i },
  { id: "zh-cn", rel: "zh-cn/index.html", url: "/zh-cn/", lang: /^zh-(?:cn|hans)(?:-[a-z0-9]+)*$/i, script: /\p{Script=Han}/u },
  { id: "zh-tw", rel: "zh-tw/index.html", url: "/zh-tw/", lang: /^zh-(?:tw|hant)(?:-[a-z0-9]+)*$/i, script: /\p{Script=Han}/u },
  { id: "ja", rel: "ja/index.html", url: "/ja/", lang: /^ja(?:-[a-z0-9]+)*$/i, script: /\p{Script=Hiragana}|\p{Script=Katakana}/u },
  { id: "ko", rel: "ko/index.html", url: "/ko/", lang: /^ko(?:-[a-z0-9]+)*$/i, script: /\p{Script=Hangul}/u },
];
const GUIDES = [
  {
    slug: "api-vs-manual",
    titleKey: "api_title",
    descriptionKey: "api_description",
    requiredTokens: [
      "product_surface",
      "citation_urls",
      "examples/first-run/plan.csv",
      "examples/self-test/round-a.csv",
      "examples/self-test/round-b.csv",
    ],
    requireCode: true,
    commandPattern: /\b(?:record|measure|import)\b/i,
  },
  {
    slug: "page-audit",
    titleKey: "audit_title",
    descriptionKey: "audit_description",
    requiredTokens: [
      "robots.txt",
      "sitemap.xml",
      "llms.txt",
      "https://geo-evidence-y1u.pages.dev/",
      "first-audit.html",
    ],
    requireCode: true,
    commandPattern: /\b(?:audit|diff|render)\b/i,
  },
  {
    slug: "visibility-baseline",
    titleKey: "case_title",
    descriptionKey: "case_description",
    requiredTokens: [
      "30/30",
      "27/30",
      "0/15",
      "8/12",
      "0/9",
      "3/9",
      "0/30",
      "11/27",
      "12/27",
      "0/6",
      "6/15",
      "24/30",
      "22/27",
      "gemini-3.1-flash-lite",
      "212",
      "178",
      "124",
      "14",
      "docs/v0.7.md",
    ],
    requireCode: true,
    commandPattern: /\bmeasure\b/i,
    requiredLinkPatterns: [
      {
        label: "v0.9.0",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:releases\/tag|tree|blob)\/v0\.9\.0(?:$|[/?#])/i,
      },
      {
        label: "docs/v0.7.md",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:blob|raw)\/[^/]+\/docs\/v0\.7\.md(?:$|[?#])/i,
      },
      {
        label: "examples/self-test/plan.csv",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:blob|raw)\/[^/]+\/examples\/self-test\/plan\.csv(?:$|[?#])/i,
      },
      {
        label: "docs/gemini-baseline.md",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:blob|raw)\/[^/]+\/docs\/gemini-baseline\.md(?:$|[?#])/i,
      },
      {
        label: "examples/self-test/round-a.csv",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:blob|raw)\/[^/]+\/examples\/self-test\/round-a\.csv(?:$|[?#])/i,
      },
      {
        label: "examples/self-test/round-b.csv",
        pattern: /^https:\/\/github\.com\/AlureLove\/geo-evidence\/(?:blob|raw)\/[^/]+\/examples\/self-test\/round-b\.csv(?:$|[?#])/i,
      },
    ],
    requireReadableTable: true,
  },
];

const guideUrl = (loc, slug) => `${loc.url}guides/${slug}/`;
const guideRel = (loc, slug) => `${loc.url.replace(/^\/+/, "")}guides/${slug}/index.html`;
const EXPECTED_PAGES = [
  ...LOCALES.map((loc) => ({ rel: loc.rel, url: loc.url })),
  ...LOCALES.flatMap((loc) => GUIDES.map((g) => ({ rel: guideRel(loc, g.slug), url: guideUrl(loc, g.slug) }))),
];

const read = (p) => readFile(p, "utf8");
const normalizeSpace = (s) => s.replace(/\s+/g, " ").trim();
const visibleText = ($, root = $("body")) => {
  const b = root.clone();
  b.find("script,style,noscript,template").remove();
  return normalizeSpace(b.text());
};
const ldNodes = (x) => Array.isArray(x) ? x.flatMap(ldNodes) : x && typeof x === "object" ? [...(x["@type"] ? [x] : []), ...(Array.isArray(x["@graph"]) ? x["@graph"].flatMap(ldNodes) : [])] : [];
const allLdNodes = (x) => Array.isArray(x) ? x.flatMap(allLdNodes) : x && typeof x === "object" ? [...(x["@type"] ? [x] : []), ...Object.values(x).flatMap(allLdNodes)] : [];
const hasLdType = (node, type) => node["@type"] === type || (Array.isArray(node["@type"]) && node["@type"].includes(type));
const hasLicense = (lic) => (typeof lic === "string" && lic.trim().length > 0) || (Boolean(lic) && typeof lic === "object" && ((typeof lic.url === "string" && lic.url.trim().length > 0) || (typeof lic.name === "string" && lic.name.trim().length > 0)));
const walk = async (dir) => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/")).sort();

async function copySiteSources(srcDir, dstDir, isRoot = true) {
  for (const e of await readdir(srcDir, { withFileTypes: true })) {
    if (e.name.startsWith(".")) continue;
    if (isRoot && e.isDirectory() && e.name === "dist") continue;
    const srcPath = path.join(srcDir, e.name);
    const dstPath = path.join(dstDir, e.name);
    if (e.isDirectory()) {
      await copySiteSources(srcPath, dstPath, false);
    } else if (e.isFile() && SRC_EXTS.has(path.extname(e.name).toLowerCase())) {
      await mkdir(dstDir, { recursive: true });
      await cp(srcPath, dstPath);
    }
  }
}

function resolveLocalHref(href, baseUrl) {
  const ref = (href ?? "").trim();
  if (!ref || ref === "#" || /^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(ref)) return null;
  return new URL(ref, baseUrl);
}

function findLocaleString(obj, key) {
  if (!obj || typeof obj !== "object") return null;
  if (typeof obj[key] === "string" && obj[key].trim()) return obj[key].trim();
  for (const val of Object.values(obj)) {
    if (val && typeof val === "object" && !Array.isArray(val)) {
      const found = findLocaleString(val, key);
      if (found) return found;
    }
  }
  return null;
}

function parseJsonLd($, rel, required) {
  const scripts = $('script[type="application/ld+json"]').toArray();
  if (required) assert.ok(scripts.length > 0, `Missing JSON-LD in ${rel}`);
  const collected = [];
  for (const el of scripts) {
    const parsed = JSON.parse($(el).text());
    const topNodes = ldNodes(parsed);
    assert.ok(topNodes.length && topNodes.every((x) => Object.keys(x).length > 1), `Invalid JSON-LD in ${rel}`);
    collected.push(...allLdNodes(parsed));
  }
  return collected;
}

function checkCanonicalAndHreflang($, { rel, loc, expected, defaultUrl, expectedUrls, altsByUrl, selfByUrl }) {
  const canon = $('link[rel="canonical"]');
  assert.ok(canon.length === 1 && new URL((canon.attr("href") ?? "").trim()).href === expected, `Bad canonical in ${rel}`);
  const alts = new Map();
  $('link[rel="alternate"][hreflang]').each((_, el) => {
    const code = ($(el).attr("hreflang") ?? "").trim().toLowerCase();
    const href = ($(el).attr("href") ?? "").trim();
    assert.ok(code && href.startsWith(ORIGIN) && !alts.has(code), `Bad hreflang ${code} in ${rel}`);
    alts.set(code, new URL(href).href);
  });
  assert.equal(alts.get("x-default"), defaultUrl, `Bad x-default in ${rel}`);
  const self = [...alts].find(([c, h]) => c !== "x-default" && h === expected);
  assert.ok(self && loc.lang.test(self[0]), `Missing self hreflang in ${rel}`);
  const langUrls = new Set([...alts].filter(([c]) => c !== "x-default").map(([, h]) => h));
  assert.equal(langUrls.size, expectedUrls.length, `Unexpected hreflang targets in ${rel}`);
  for (const u of expectedUrls) assert.ok(langUrls.has(u), `Missing alternate ${u} in ${rel}`);
  altsByUrl.set(expected, alts);
  selfByUrl.set(expected, self[0]);
  return expected;
}

function assertReciprocalHreflang(altsByUrl, selfByUrl, label) {
  for (const [url, alts] of altsByUrl) {
    for (const [c, target] of alts) {
      if (c !== "x-default") {
        assert.equal(altsByUrl.get(target)?.get(selfByUrl.get(url)), url, `Non-reciprocal ${c} in ${label}`);
      }
    }
  }
}

async function resolveDist(distDir, pathname) {
  let decoded; try { decoded = decodeURIComponent(pathname); } catch { return null; }
  const root = path.resolve(distDir), rel = decoded.replace(/^\/+/, "");
  const cands = decoded.endsWith("/") ? [path.resolve(root, rel, "index.html")] : [path.resolve(root, rel), path.resolve(root, rel, "index.html"), path.resolve(root, `${rel}.html`)];
  for (const c of cands) if (c.startsWith(`${root}${path.sep}`) && (await stat(c).then((s) => s.isFile(), () => false))) return c;
  return null;
}

function hasAccessibleResponsiveTable($, scope) {
  return scope
    .find("table")
    .toArray()
    .some((table) => {
      const $table = $(table);
      const $caption = $table.find("caption").first();
      const caption = normalizeSpace($caption.text());
      const captionId = ($caption.attr("id") ?? "").trim();
      const $region = $table.closest('[role="region"][tabindex="0"]');
      const labelledBy = ($region.attr("aria-labelledby") ?? "").trim().split(/\s+/).filter(Boolean);
      const colHeaders = $table.find('thead th[scope="col"]').toArray();
      const rowHeaders = $table.find('tbody th[scope="row"]').toArray();
      const dataRows = $table
        .find("tbody tr")
        .toArray()
        .filter((tr) => $(tr).find("td").length > 0);
      return (
        caption.length > 0 &&
        captionId.length > 0 &&
        $region.length > 0 &&
        labelledBy.includes(captionId) &&
        colHeaders.length > 0 &&
        colHeaders.every((th) => normalizeSpace($(th).text()).length > 0) &&
        rowHeaders.length > 0 &&
        rowHeaders.every((th) => normalizeSpace($(th).text()).length > 0) &&
        dataRows.length > 0 &&
        dataRows.every((tr) => $(tr).find('th[scope="row"]').length > 0)
      );
    });
}

function collectKeys(v, p = "", out = []) {
  if (Array.isArray(v)) { assert.ok(v.length, `Empty array at ${p}`); v.forEach((x, i) => collectKeys(x, `${p}[${i}]`, out)); }
  else if (v && typeof v === "object") {
    const entries = Object.entries(v);
    assert.ok(entries.length, `Empty object at ${p || "<root>"}`);
    for (const [k, x] of entries) { assert.ok(k.trim()); collectKeys(x, p ? `${p}.${k}` : k, out); }
  } else { assert.ok(typeof v === "string" ? v.trim() : typeof v === "boolean" || Number.isFinite(v), `Invalid value at ${p}`); out.push(p); }
  return out;
}

describe("static site build", () => {
  let tmpRoot = "", tmpSite = "", tmpDist = "";

  before(async () => {
    tmpRoot = await mkdtemp(path.join(os.tmpdir(), "geo-evidence-site-"));
    tmpSite = path.join(tmpRoot, "site"); tmpDist = path.join(tmpSite, "dist");
    await mkdir(tmpSite, { recursive: true });
    // 仅按扩展名白名单递归复制构建源资产，跳过现有 site/dist，兼容后续拆分指南源码子目录
    await copySiteSources(SITE_SRC, tmpSite);
    execFileSync(process.execPath, [path.join("site", "build.mjs")], { cwd: tmpRoot, env: { PATH: process.env.PATH ?? "", SITE_ORIGIN: ORIGIN, CLOUDFLARE_API_TOKEN: CANARY } });
  });
  after(async () => { if (tmpRoot) await rm(tmpRoot, { recursive: true, force: true }); });

  it("pre-renders all five locales with lang, canonical, reciprocal hreflang, JSON-LD, and visible HTML", async () => {
    const altsByUrl = new Map(), selfByUrl = new Map(), expectedUrls = LOCALES.map((l) => `${ORIGIN}${l.url}`);
    for (const loc of LOCALES) {
      const expected = `${ORIGIN}${loc.url}`, $ = load(await read(path.join(tmpDist, loc.rel)));
      assert.match(($("html").attr("lang") ?? "").trim(), loc.lang, `Bad lang in ${loc.rel}`);
      checkCanonicalAndHreflang($, { rel: loc.rel, loc, expected, defaultUrl: `${ORIGIN}/`, expectedUrls, altsByUrl, selfByUrl });
      const ld = parseJsonLd($, loc.rel, true);
      const software = ld.find((n) => hasLdType(n, "SoftwareApplication"));
      assert.ok(software, `Missing SoftwareApplication JSON-LD in ${loc.rel}`);
      assert.equal(software["@id"], `${ORIGIN}/#software`, `Bad SoftwareApplication @id in ${loc.rel}`);
      assert.equal(software.softwareVersion, "0.16.1", `Expected softwareVersion 0.16.1 in ${loc.rel}`);
      assert.ok(hasLicense(software.license), `Missing SoftwareApplication license in ${loc.rel}`);
      const text = visibleText($);
      assert.ok($("title").text().trim() && ($('meta[name="description"]').attr("content") ?? "").trim() && $("h1").first().text().trim() && text.length >= 120, `Incomplete static HTML in ${loc.rel}`);
      assert.ok(text.includes("AlureLove/geo-evidence"), `Missing repository identifier in ${loc.rel}`);
      assert.match(text, /\bMIT\b/, `Missing MIT license mention in ${loc.rel}`);
      assert.ok(text.includes("22.14+"), `Missing Node.js 22.14+ requirement in ${loc.rel}`);
      assert.ok(text.includes("GEO Evidence"), `Missing brand name in ${loc.rel}`);
      for (const token of ["30/30", "27/30", "0/15", "8/12", "0/9", "3/9", "11/27", "12/27", "0/6", "6/15", "24/30", "22/27", "docs/v0.7.md", "/guides/page-audit/"]) {
        assert.ok(text.includes(token), `Home ${loc.rel} missing worked-case fact ${token}`);
      }
      assert.ok(hasAccessibleResponsiveTable($, $("#example")), `Home ${loc.rel} missing accessible responsive table in #example`);
      const quickstartText = visibleText($, $("#quickstart"));
      assert.ok(
        quickstartText.includes("audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html"),
        `Home ${loc.rel} missing first-run online audit command`,
      );
      assert.ok(
        quickstartText.includes("record examples/first-run/plan.csv -o first-question.html"),
        `Home ${loc.rel} missing first-run manual record command`,
      );
      assert.ok(
        quickstartText.includes("measure examples/self-test/round-b.csv --baseline examples/self-test/round-a.csv"),
        `Home ${loc.rel} missing offline A/B case demo command`,
      );
      const copyButtons = $("#quickstart [data-copy-target]").toArray();
      assert.ok(copyButtons.length >= 4, `Home ${loc.rel} expected copy buttons for quickstart steps and case demo`);
      for (const btn of copyButtons) {
        const targetId = ($(btn).attr("data-copy-target") ?? "").trim();
        assert.ok(targetId && $(`#${targetId}`).text().trim().length > 0, `Broken copy target ${targetId} in ${loc.rel}`);
      }
      const localPaths = new Set(
        $("a[href]")
          .toArray()
          .map((el) => resolveLocalHref($(el).attr("href"), expected))
          .filter((u) => u && u.origin === ORIGIN)
          .map((u) => u.pathname),
      );
      for (const g of GUIDES) {
        assert.ok(localPaths.has(guideUrl(loc, g.slug)), `Home ${loc.rel} missing link to ${guideUrl(loc, g.slug)}`);
      }
    }
    assertReciprocalHreflang(altsByUrl, selfByUrl, "homepages");
  });

  it("pre-renders all localized guides per locale with unique canonicals, reciprocal hreflang, and real content", async () => {
    const localeDicts = new Map(
      await Promise.all(LOCALES.map(async (l) => [l.id, JSON.parse(await read(path.join(tmpSite, `${l.id}.json`)))])),
    );
    const seenCanonicals = new Set(LOCALES.map((l) => `${ORIGIN}${l.url}`));
    for (const guide of GUIDES) {
      const altsByUrl = new Map(), selfByUrl = new Map();
      const expectedUrls = LOCALES.map((l) => `${ORIGIN}${guideUrl(l, guide.slug)}`);
      const defaultUrl = `${ORIGIN}/guides/${guide.slug}/`;
      const h1ByLocale = new Map(), textByLocale = new Map();
      for (const loc of LOCALES) {
        const rel = guideRel(loc, guide.slug), expected = `${ORIGIN}${guideUrl(loc, guide.slug)}`;
        const $ = load(await read(path.join(tmpDist, rel)));
        assert.match(($("html").attr("lang") ?? "").trim(), loc.lang, `Bad lang in ${rel}`);
        const canonHref = checkCanonicalAndHreflang($, { rel, loc, expected, defaultUrl, expectedUrls, altsByUrl, selfByUrl });
        assert.ok(!seenCanonicals.has(canonHref), `Duplicate canonical ${canonHref} in ${rel}`);
        seenCanonicals.add(canonHref);
        parseJsonLd($, rel, false);

        const h1 = $("h1");
        assert.equal(h1.length, 1, `Expected exactly one H1 in ${rel}`);
        const h1Text = normalizeSpace(h1.text());
        const expectedTitle = findLocaleString(localeDicts.get(loc.id), guide.titleKey);
        assert.ok(expectedTitle, `Missing locale key ${guide.titleKey} in ${loc.id}.json`);
        assert.ok(h1Text.includes(normalizeSpace(expectedTitle)), `H1 in ${rel} must use locale key ${guide.titleKey}`);
        const expectedDescription = findLocaleString(localeDicts.get(loc.id), guide.descriptionKey);
        assert.ok(expectedDescription, `Missing locale key ${guide.descriptionKey} in ${loc.id}.json`);
        const metaDescription = normalizeSpace($('meta[name="description"]').attr("content") ?? "");
        assert.equal(metaDescription, normalizeSpace(expectedDescription), `Meta description in ${rel} must use locale key ${guide.descriptionKey}`);

        const scope = $("main").length ? $("main") : $("body");
        const contentText = visibleText($, scope);
        assert.ok($("title").text().trim() && metaDescription && contentText.length >= 200, `Incomplete static guide HTML in ${rel}`);
        if (guide.requireCode) {
          const codeSnippets = scope.find("code, pre").toArray().map((el) => $(el).text().trim()).filter(Boolean);
          assert.ok(codeSnippets.length > 0, `Missing code content in ${rel}`);
        }
        assert.match(contentText, loc.script, `Expected localized text in ${rel}`);

        for (const token of guide.requiredTokens) {
          assert.ok(contentText.includes(token), `Missing ${token} in ${rel}`);
        }
        if (guide.commandPattern) {
          assert.match(contentText, guide.commandPattern, `Missing command reference in ${rel}`);
        }
        if (guide.requiredLinkPatterns?.length) {
          const scopeHrefs = scope
            .find("a[href]")
            .toArray()
            .map((el) => ($(el).attr("href") ?? "").trim())
            .filter(Boolean);
          for (const { label, pattern } of guide.requiredLinkPatterns) {
            assert.ok(
              scopeHrefs.some((href) => pattern.test(href)),
              `Missing ${label} link in ${rel}`,
            );
          }
        }
        if (guide.requireReadableTable) {
          assert.ok(
            hasAccessibleResponsiveTable($, scope),
            `Missing accessible responsive table with labelled scroll region, caption, column headers, and row headers in ${rel}`,
          );
        }

        h1ByLocale.set(loc.id, h1Text);
        textByLocale.set(loc.id, contentText);
      }
      for (const loc of LOCALES) {
        if (loc.id === "en") continue;
        assert.notEqual(h1ByLocale.get(loc.id), h1ByLocale.get("en"), `Untranslated H1 in ${loc.id} ${guide.slug}`);
        assert.notEqual(textByLocale.get(loc.id), textByLocale.get("en"), `Untranslated content in ${loc.id} ${guide.slug}`);
      }
      assert.notEqual(textByLocale.get("zh-tw"), textByLocale.get("zh-cn"), `zh-tw guide matches zh-cn in ${guide.slug}`);
      assertReciprocalHreflang(altsByUrl, selfByUrl, guide.slug);
    }
    assert.equal(EXPECTED_PAGES.length, 20, "Expected 20 site pages across five locales");
    assert.equal(seenCanonicals.size, EXPECTED_PAGES.length, "Expected 20 unique canonical URLs");
  });

  it("verifies local links and fragments across built HTML files", async () => {
    const htmlRels = (await walk(tmpDist)).filter((f) => f.endsWith(".html"));
    assert.ok(htmlRels.length >= EXPECTED_PAGES.length + 1, "Expected 20 content pages plus 404.html");
    for (const page of EXPECTED_PAGES) assert.ok(htmlRels.includes(page.rel), `Missing built page ${page.rel}`);
    assert.ok(htmlRels.includes("404.html"), "Missing 404.html");
    const pages = new Map(), targets = new Map();
    for (const rel of htmlRels) {
      const full = path.resolve(tmpDist, rel), $ = load(await read(full));
      pages.set(full, { rel, $ });
      targets.set(full, new Set([...$("[id]").map((_, e) => $(e).attr("id")?.trim()).get(), ...$("a[name]").map((_, e) => $(e).attr("name")?.trim()).get()].filter(Boolean)));
    }
    for (const [full, { rel, $ }] of pages) {
      const pageUrl = rel === "index.html" ? "/" : rel.endsWith("/index.html") ? `/${rel.slice(0, -10)}` : `/${rel}`;
      const refs = [...$("a[href]").map((_, e) => $(e).attr("href") ?? "").get(), ...$("link[href]").filter((_, e) => !/\b(?:preconnect|dns-prefetch)\b/i.test($(e).attr("rel") ?? "")).map((_, e) => $(e).attr("href") ?? "").get(), ...$("script[src], img[src]").map((_, e) => $(e).attr("src") ?? "").get()];
      for (const raw of refs) {
        const ref = raw.trim();
        if (!ref || ref === "#" || /^(?:mailto:|tel:|javascript:|data:|blob:)/i.test(ref)) continue;
        if (ref.startsWith("#")) { assert.ok(targets.get(full).has(decodeURIComponent(ref.slice(1))), `Broken ${ref} in ${rel}`); continue; }
        const resolved = new URL(ref, `${ORIGIN}${pageUrl}`);
        if (resolved.origin !== ORIGIN) continue;
        const target = await resolveDist(tmpDist, resolved.pathname);
        assert.ok(target, `Broken local ref ${ref} in ${rel}`);
        if (resolved.hash.length > 1 && target.endsWith(".html")) assert.ok(targets.get(target)?.has(decodeURIComponent(resolved.hash.slice(1))), `Broken ${ref} in ${rel}`);
      }
    }
  });

  it("generates robots.txt, sitemap.xml, llms.txt, and 404.html", async () => {
    const robots = await read(path.join(tmpDist, "robots.txt"));
    assert.ok(/^user-agent:\s*\*/im.test(robots) && !/^disallow:\s*\/\s*$/im.test(robots) && new RegExp(`^sitemap:\\s*${ORIGIN.replace(/\./g, "\\.")}/sitemap\\.xml\\s*$`, "im").test(robots));
    const $map = load(await read(path.join(tmpDist, "sitemap.xml")), { xmlMode: true });
    const locs = $map("url > loc").toArray().map((el) => new URL($map(el).text().trim()).href);
    const expectedSitemapUrls = EXPECTED_PAGES.map((p) => `${ORIGIN}${p.url}`);
    assert.equal(new Set(locs).size, locs.length, "Duplicate URLs in sitemap.xml");
    assert.equal(locs.length, expectedSitemapUrls.length, "Expected 20 URLs in sitemap.xml");
    assert.ok(expectedSitemapUrls.every((u) => locs.includes(u)) && !locs.some((u) => /\/404(?:\.html)?\/?$/i.test(new URL(u).pathname)), "Invalid sitemap.xml");
    const llms = await read(path.join(tmpDist, "llms.txt"));
    assert.ok(llms.trim().length >= 80 && /^#\s+\S/m.test(llms) && llms.includes(ORIGIN));
    for (const token of [
      "0.16.1",
      "docs/gemini-baseline.md",
      "examples/first-run/plan.csv",
      "examples/self-test/round-a.csv",
      "examples/self-test/round-b.csv",
      "audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html",
      "record examples/first-run/plan.csv -o first-question.html",
    ]) {
      assert.ok(llms.includes(token), `llms.txt missing ${token}`);
    }
    for (const g of GUIDES) assert.ok(llms.includes(`${ORIGIN}/guides/${g.slug}/`), `llms.txt missing English guide ${g.slug}`);
    const $404 = load(await read(path.join(tmpDist, "404.html")));
    assert.ok(($404("html").attr("lang") ?? "").trim() && $404("title").text().trim() && visibleText($404).length >= 20);
    assert.ok($404("a[href]").toArray().some((el) => { const h = ($404(el).attr("href") ?? "").trim(); if (!h || /^(?:mailto:|tel:|javascript:)/i.test(h)) return false; const u = new URL(h, `${ORIGIN}/404.html`); return u.origin === ORIGIN && u.pathname === "/"; }), "404.html must link to /");
  });

  it("writes sitemap.txt with exactly the sitemap.xml loc URLs in the same order", async () => {
    const $map = load(await read(path.join(tmpDist, "sitemap.xml")), { xmlMode: true });
    const locs = $map("url > loc").toArray().map((el) => $map(el).text());
    assert.equal(locs.length, EXPECTED_PAGES.length, "Expected 20 URLs in sitemap.xml");
    const txt = await readFile(path.join(tmpDist, "sitemap.txt"));
    assert.deepEqual(txt, Buffer.from(`${locs.join("\n")}\n`, "utf8"), "sitemap.txt must match sitemap.xml locs byte for byte");
  });

  it("keeps all five source locale dictionaries in key parity", async () => {
    const dicts = await Promise.all(LOCALES.map(async (l) => [l.id, JSON.parse(await read(path.join(tmpSite, `${l.id}.json`)))]));
    const [base, ...rest] = dicts.map(([id, dict]) => [id, collectKeys(dict).sort()]);
    assert.ok(base[1].length > 0);
    for (const [id, keys] of rest) assert.deepEqual(keys, base[1], `Key mismatch in ${id}.json`);
    for (const [id, dict] of dicts) {
      for (const g of GUIDES) {
        assert.ok(findLocaleString(dict, g.titleKey), `Missing ${g.titleKey} in ${id}.json`);
        assert.ok(findLocaleString(dict, g.descriptionKey), `Missing ${g.descriptionKey} in ${id}.json`);
      }
    }
  });

  it("serves /favicon.ico as a byte-identical multi-size RGBA ICO", async () => {
    const built = await readFile(path.join(tmpDist, "favicon.ico"));
    assert.ok(built.equals(await readFile(path.join(SITE_SRC, "favicon.ico"))), "dist/favicon.ico must be a byte-for-byte copy of site/favicon.ico");
    const dirEnd = 6 + 16 * FAVICON_SIZES.length;
    assert.ok(built.length > dirEnd, "favicon.ico is too short to hold its directory");
    assert.deepEqual([built.readUInt16LE(0), built.readUInt16LE(2), built.readUInt16LE(4)], [0, 1, FAVICON_SIZES.length], "Bad ICONDIR header (reserved, type=1 icon, frame count)");
    let expectedOffset = dirEnd;
    for (const [i, size] of FAVICON_SIZES.entries()) {
      const entry = 6 + 16 * i;
      assert.deepEqual([built.readUInt8(entry), built.readUInt8(entry + 1)], [size, size], `ICO directory entry ${i} must be ${size}x${size}`);
      assert.deepEqual([built.readUInt8(entry + 2), built.readUInt8(entry + 3), built.readUInt16LE(entry + 4), built.readUInt16LE(entry + 6)], [0, 0, 1, 32], `ICO directory entry ${i} must be non-paletted, 1 plane, 32bpp`);
      const bytes = built.readUInt32LE(entry + 8), offset = built.readUInt32LE(entry + 12);
      assert.equal(offset, expectedOffset, `ICO frame ${size}px must be stored contiguously`);
      assert.ok(bytes > 33 && offset + bytes <= built.length, `ICO frame ${size}px lies outside the file`);
      const frame = built.subarray(offset, offset + bytes);
      assert.ok(frame.subarray(0, 8).equals(PNG_SIGNATURE) && frame.toString("latin1", 12, 16) === "IHDR", `ICO frame ${size}px is not a PNG`);
      assert.deepEqual([frame.readUInt32BE(16), frame.readUInt32BE(20), frame.readUInt8(24), frame.readUInt8(25)], [size, size, 8, 6], `ICO frame ${size}px must be an 8-bit RGBA ${size}x${size} PNG`);
      expectedOffset = offset + bytes;
    }
    assert.equal(expectedOffset, built.length, "favicon.ico has trailing bytes after its last frame");
  });

  it("emits only allowlisted asset extensions with no build scripts or canary leaks", async () => {
    const files = await walk(tmpDist);
    assert.ok(files.length > 0);
    for (const rel of files) {
      assert.ok(DIST_EXTS.has(path.extname(rel).toLowerCase()) && path.basename(rel) !== "build.mjs", `Unexpected dist file: ${rel}`);
      const content = await read(path.join(tmpDist, rel));
      assert.ok(!content.includes(CANARY) && !/\bprocess\.env\.SITE_ORIGIN\b|\bfrom\s+["']node:(?:fs|path|child_process)/.test(content), `Leak in ${rel}`);
      if (rel.endsWith(".html") || rel === "llms.txt" || rel.endsWith(".css")) {
        assert.ok(!/pineleaf/i.test(content) && !content.includes("examples/field-notes"), `Fictional Pineleaf reference leaked in ${rel}`);
      }
    }
  });
});
