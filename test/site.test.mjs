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
const SRC_EXTS = new Set([".js", ".mjs", ".svg", ".json", ".css"]);
const DIST_EXTS = new Set([".html", ".css", ".js", ".svg", ".json", ".txt", ".xml", ".webmanifest"]);
const LOCALES = [
  { id: "en", rel: "index.html", url: "/", lang: /^en(?:-[a-z0-9]+)*$/i },
  { id: "zh-cn", rel: "zh-cn/index.html", url: "/zh-cn/", lang: /^zh-(?:cn|hans)(?:-[a-z0-9]+)*$/i },
  { id: "zh-tw", rel: "zh-tw/index.html", url: "/zh-tw/", lang: /^zh-(?:tw|hant)(?:-[a-z0-9]+)*$/i },
  { id: "ja", rel: "ja/index.html", url: "/ja/", lang: /^ja(?:-[a-z0-9]+)*$/i },
  { id: "ko", rel: "ko/index.html", url: "/ko/", lang: /^ko(?:-[a-z0-9]+)*$/i },
];

const read = (p) => readFile(p, "utf8");
const visibleText = ($) => { const b = $("body").clone(); b.find("script,style,noscript,template").remove(); return b.text().replace(/\s+/g, " ").trim(); };
const ldNodes = (x) => Array.isArray(x) ? x.flatMap(ldNodes) : x && typeof x === "object" ? [...(x["@type"] ? [x] : []), ...(Array.isArray(x["@graph"]) ? x["@graph"].flatMap(ldNodes) : [])] : [];
const walk = async (dir) => (await readdir(dir, { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath ?? e.path, e.name)).split(path.sep).join("/")).sort();

async function resolveDist(distDir, pathname) {
  let decoded; try { decoded = decodeURIComponent(pathname); } catch { return null; }
  const root = path.resolve(distDir), rel = decoded.replace(/^\/+/, "");
  const cands = decoded.endsWith("/") ? [path.resolve(root, rel, "index.html")] : [path.resolve(root, rel), path.resolve(root, rel, "index.html"), path.resolve(root, `${rel}.html`)];
  for (const c of cands) if (c.startsWith(`${root}${path.sep}`) && (await stat(c).then((s) => s.isFile(), () => false))) return c;
  return null;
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
    // 仅按扩展名白名单复制构建源资产，不携带现有 site/dist
    for (const e of await readdir(SITE_SRC, { withFileTypes: true }))
      if (e.isFile() && SRC_EXTS.has(path.extname(e.name).toLowerCase())) await cp(path.join(SITE_SRC, e.name), path.join(tmpSite, e.name));
    execFileSync(process.execPath, [path.join("site", "build.mjs")], { cwd: tmpRoot, env: { PATH: process.env.PATH ?? "", SITE_ORIGIN: ORIGIN, CLOUDFLARE_API_TOKEN: CANARY } });
  });
  after(async () => { if (tmpRoot) await rm(tmpRoot, { recursive: true, force: true }); });

  it("pre-renders all five locales with lang, canonical, reciprocal hreflang, JSON-LD, and visible HTML", async () => {
    const altsByUrl = new Map(), selfByUrl = new Map(), expectedUrls = LOCALES.map((l) => `${ORIGIN}${l.url}`);
    for (const loc of LOCALES) {
      const expected = `${ORIGIN}${loc.url}`, $ = load(await read(path.join(tmpDist, loc.rel)));
      assert.match(($("html").attr("lang") ?? "").trim(), loc.lang, `Bad lang in ${loc.rel}`);
      const canon = $('link[rel="canonical"]');
      assert.ok(canon.length === 1 && new URL((canon.attr("href") ?? "").trim()).href === expected, `Bad canonical in ${loc.rel}`);
      const alts = new Map();
      $('link[rel="alternate"][hreflang]').each((_, el) => {
        const code = ($(el).attr("hreflang") ?? "").trim().toLowerCase(), href = ($(el).attr("href") ?? "").trim();
        assert.ok(code && href.startsWith(ORIGIN) && !alts.has(code), `Bad hreflang ${code} in ${loc.rel}`);
        alts.set(code, new URL(href).href);
      });
      assert.equal(alts.get("x-default"), `${ORIGIN}/`, `Bad x-default in ${loc.rel}`);
      const self = [...alts].find(([c, h]) => c !== "x-default" && h === expected);
      assert.ok(self && loc.lang.test(self[0]), `Missing self hreflang in ${loc.rel}`);
      const langUrls = new Set([...alts].filter(([c]) => c !== "x-default").map(([, h]) => h));
      for (const u of expectedUrls) assert.ok(langUrls.has(u), `Missing alternate ${u} in ${loc.rel}`);
      altsByUrl.set(expected, alts); selfByUrl.set(expected, self[0]);
      const ld = $('script[type="application/ld+json"]').toArray();
      assert.ok(ld.length && ld.every((el) => { const n = ldNodes(JSON.parse($(el).text())); return n.length && n.every((x) => Object.keys(x).length > 1); }), `Invalid JSON-LD in ${loc.rel}`);
      assert.ok($("title").text().trim() && ($('meta[name="description"]').attr("content") ?? "").trim() && $("h1").first().text().trim() && visibleText($).length >= 120, `Incomplete static HTML in ${loc.rel}`);
    }
    for (const [url, alts] of altsByUrl) for (const [c, target] of alts) if (c !== "x-default") assert.equal(altsByUrl.get(target)?.get(selfByUrl.get(url)), url, `Non-reciprocal ${c}`);
  });

  it("verifies local links and fragments across built HTML files", async () => {
    const htmlRels = (await walk(tmpDist)).filter((f) => f.endsWith(".html"));
    assert.ok(htmlRels.length >= LOCALES.length + 1);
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
    assert.ok(LOCALES.every((l) => locs.includes(`${ORIGIN}${l.url}`)) && !locs.some((u) => u.endsWith("/404.html")), "Invalid sitemap.xml");
    const llms = await read(path.join(tmpDist, "llms.txt"));
    assert.ok(llms.trim().length >= 80 && /^#\s+\S/m.test(llms) && llms.includes(ORIGIN));
    const $404 = load(await read(path.join(tmpDist, "404.html")));
    assert.ok(($404("html").attr("lang") ?? "").trim() && $404("title").text().trim() && visibleText($404).length >= 20);
    assert.ok($404("a[href]").toArray().some((el) => { const h = ($404(el).attr("href") ?? "").trim(); if (!h || /^(?:mailto:|tel:|javascript:)/i.test(h)) return false; const u = new URL(h, `${ORIGIN}/404.html`); return u.origin === ORIGIN && u.pathname === "/"; }), "404.html must link to /");
  });

  it("keeps all five source locale dictionaries in key parity", async () => {
    const [base, ...rest] = await Promise.all(LOCALES.map(async (l) => [l.id, collectKeys(JSON.parse(await read(path.join(tmpSite, `${l.id}.json`)))).sort()]));
    assert.ok(base[1].length > 0);
    for (const [id, keys] of rest) assert.deepEqual(keys, base[1], `Key mismatch in ${id}.json`);
  });

  it("emits only allowlisted asset extensions with no build scripts or canary leaks", async () => {
    const files = await walk(tmpDist);
    assert.ok(files.length > 0);
    for (const rel of files) {
      assert.ok(DIST_EXTS.has(path.extname(rel).toLowerCase()) && path.basename(rel) !== "build.mjs", `Unexpected dist file: ${rel}`);
      const content = await read(path.join(tmpDist, rel));
      assert.ok(!content.includes(CANARY) && !/\bprocess\.env\.SITE_ORIGIN\b|\bfrom\s+["']node:(?:fs|path|child_process)/.test(content), `Leak in ${rel}`);
    }
  });
});
