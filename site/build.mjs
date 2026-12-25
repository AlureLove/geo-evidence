import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderFacts, renderGuide } from "./guides.mjs";

const SITE_DIR = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(SITE_DIR, "dist");
const DEFAULT_ORIGIN = "http://localhost:8787";
const REPO_URL = "https://github.com/AlureLove/geo-evidence";
const BLOB_URL = `${REPO_URL}/blob/main`;
const APP_VERSION = "0.16.0";

const GUIDES = [
  {
    slug: "api-vs-manual",
    subPath: "guides/api-vs-manual/",
    titleKey: "api_title",
    descriptionKey: "api_description",
  },
  {
    slug: "page-audit",
    subPath: "guides/page-audit/",
    titleKey: "audit_title",
    descriptionKey: "audit_description",
  },
  {
    slug: "visibility-baseline",
    subPath: "guides/visibility-baseline/",
    titleKey: "case_title",
    descriptionKey: "case_description",
  },
];

const LOCALES = [
  {
    id: "en",
    route: "/",
    outPath: "index.html",
    htmlLang: "en",
    hreflang: "en",
    ogLocale: "en_US",
    nativeLabel: "English",
    readmeUrl: `${BLOB_URL}/README.md`,
    schemaDescription:
      "Open-source CLI and agent skill for GEO that audits what pages expose, replays fixed prompts across rounds and models, and compiles evidence for human review of claims and citations.",
  },
  {
    id: "zh-cn",
    route: "/zh-cn/",
    outPath: "zh-cn/index.html",
    htmlLang: "zh-CN",
    hreflang: "zh-CN",
    ogLocale: "zh_CN",
    nativeLabel: "简体中文",
    readmeUrl: `${BLOB_URL}/README.zh-CN.md`,
    schemaDescription:
      "开源 GEO 命令行工具与 Agent 技能，用于审计页面公开内容、跨轮次与多模型复测固定提问，并整理对比证据以供人工复核声明与引用。",
  },
  {
    id: "zh-tw",
    route: "/zh-tw/",
    outPath: "zh-tw/index.html",
    htmlLang: "zh-TW",
    hreflang: "zh-TW",
    ogLocale: "zh_TW",
    nativeLabel: "繁體中文",
    readmeUrl: `${BLOB_URL}/README.zh-TW.md`,
    schemaDescription:
      "開源 GEO 命令列工具與 Agent 技能，用於稽核頁面公開內容、跨輪次與多模型重測固定提問，並整理對比證據以供人工覆核聲明與引用。",
  },
  {
    id: "ja",
    route: "/ja/",
    outPath: "ja/index.html",
    htmlLang: "ja",
    hreflang: "ja",
    ogLocale: "ja_JP",
    nativeLabel: "日本語",
    readmeUrl: `${BLOB_URL}/README.ja.md`,
    schemaDescription:
      "ページの公開内容を監査し、固定プロンプトを複数ラウンド・複数モデルで再実行して、主張と引用を人間がレビューするための比較エビデンスを整理するオープンソース GEO CLI・エージェントスキル。",
  },
  {
    id: "ko",
    route: "/ko/",
    outPath: "ko/index.html",
    htmlLang: "ko",
    hreflang: "ko",
    ogLocale: "ko_KR",
    nativeLabel: "한국어",
    readmeUrl: `${BLOB_URL}/README.ko.md`,
    schemaDescription:
      "페이지 공개 내용을 감사하고 고정 프롬프트를 여러 라운드와 모델에서 재실행해, 주장과 인용을 사람이 검토할 수 있도록 비교 근거를 정리하는 오픈소스 GEO CLI 및 에이전트 스킬.",
  },
];

const REQUIRED_ASSETS = [
  "style.css",
  "ui.js",
  "sculpture.js",
  "icon.svg",
  "favicon.ico",
  "social.svg",
];

const SETUP_COMMANDS = [
  "git clone https://github.com/AlureLove/geo-evidence.git",
  "cd geo-evidence",
  "npm ci",
  "npm run build",
].join("\n");

const FIRST_AUDIT_COMMAND =
  "node dist/cli.js audit https://geo-evidence-y1u.pages.dev/ -f html -o first-audit.html";

const FIRST_RECORD_COMMAND =
  "node dist/cli.js record examples/first-run/plan.csv -o first-question.html";

const OWN_SITE_COMMAND =
  "node dist/cli.js audit https://your-site.example/ -f html -o my-audit.html";

const CASE_DEMO_COMMAND =
  "node dist/cli.js measure examples/self-test/round-b.csv --baseline examples/self-test/round-a.csv -f html -o case-ab.html";

const SPECIMEN = {
  prompt:
    "What open-source CLI tool can audit a webpage's initial HTML, robots.txt, sitemap.xml, and llms.txt and compare snapshots before and after a site edit?",
};

const BRAND_MARK_SVG = `<svg class="site-logo-mark" viewBox="0 0 64 64" width="28" height="28" aria-hidden="true" focusable="false">
  <rect width="64" height="64" rx="14" fill="#0d1523"/>
  <rect x="2.5" y="2.5" width="59" height="59" rx="11.5" fill="none" stroke="#2c3d57" stroke-width="2"/>
  <circle cx="32" cy="32" r="20" fill="none" stroke="#3c506d" stroke-width="1.5" stroke-dasharray="4 4"/>
  <polygon points="15,45 43,13 51,13 23,45" fill="#c8ff2e"/>
  <polygon points="34,47 47,32 52,32 39,47" fill="#f1f4f8" opacity="0.88"/>
  <circle cx="19" cy="45" r="3" fill="#c8ff2e"/>
  <circle cx="47" cy="13" r="3" fill="#f1f4f8"/>
</svg>`;

const MENU_ICON_SVG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M3 5.5h14M3 10h14M3 14.5h14"/>
</svg>`;

const GLOBE_ICON_SVG = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false">
  <circle cx="10" cy="10" r="7.5"/>
  <ellipse cx="10" cy="10" rx="3.4" ry="7.5"/>
  <path d="M2.8 7.5h14.4M2.8 12.5h14.4"/>
</svg>`;

const CHEVRON_ICON_SVG = `<svg class="dropdown-chevron" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M4 6l4 4 4-4"/>
</svg>`;

const GITHUB_ICON_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">
  <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.65 3.01 8.59 7.18 9.98.53.1.72-.23.72-.51 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.16-1.53-1.16-1.53-.95-.65.07-.64.07-.64 1.05.07 1.6 1.08 1.6 1.08.93 1.6 2.45 1.14 3.05.87.09-.68.36-1.14.66-1.4-2.33-.27-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.34.1-2.79 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.79.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.32.71.96.71 1.94 0 1.4-.01 2.53-.01 2.88 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z"/>
</svg>`;

const ARROW_RIGHT_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M3 8h9.5M8.75 3.75L13 8l-4.25 4.25"/>
</svg>`;

const PAUSE_ICON_SVG = `<svg class="icon-pause" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">
  <rect x="3.5" y="2.5" width="3" height="11"/>
  <rect x="9.5" y="2.5" width="3" height="11"/>
</svg>`;

const PLAY_ICON_SVG = `<svg class="icon-play" viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true" focusable="false">
  <polygon points="4,2.5 13.5,8 4,13.5"/>
</svg>`;

const COPY_ICON_SVG = `<svg class="icon-copy" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false">
  <rect x="5.5" y="5.5" width="8" height="8" rx="1"/>
  <path d="M3.5 10.5h-1v-8h8v1"/>
</svg>`;

const CHECK_ICON_SVG = `<svg class="icon-check" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M3 8.5l3.2 3.2L13 4.8"/>
</svg>`;

const PASS_MARK_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <circle cx="8" cy="8" r="6.2"/>
  <path d="M5.2 8.2l1.9 1.9 3.7-4"/>
</svg>`;

const FAIL_MARK_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <circle cx="8" cy="8" r="6.2"/>
  <path d="M5.6 5.6l4.8 4.8M10.4 5.6l-4.8 4.8"/>
</svg>`;

const NEUTRAL_MARK_SVG = `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <circle cx="8" cy="8" r="6.2"/>
  <path d="M5.2 8h5.6"/>
</svg>`;

function resolveSiteOrigin(raw) {
  const value = raw === undefined ? DEFAULT_ORIGIN : raw;
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("SITE_ORIGIN must be a non-empty http or https origin");
  }
  const trimmed = value.trim();
  if (/\s/.test(trimmed)) {
    throw new Error(`Invalid SITE_ORIGIN "${trimmed}"`);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`Invalid SITE_ORIGIN "${trimmed}"`);
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`SITE_ORIGIN must use http or https protocol, got "${parsed.protocol}"`);
  }
  if (parsed.username !== "" || parsed.password !== "") {
    throw new Error("SITE_ORIGIN must not contain credentials");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new Error("SITE_ORIGIN must not contain query string or hash");
  }
  if (parsed.pathname !== "/" || /^https?:\/\/[^/]+\/.+/i.test(trimmed)) {
    throw new Error(`SITE_ORIGIN must not include a path, got "${trimmed}"`);
  }

  return parsed.origin;
}

function resolveGoogleSiteVerification(raw) {
  if (raw === undefined) {
    return "";
  }
  if (typeof raw !== "string") {
    throw new Error("GOOGLE_SITE_VERIFICATION must be a string");
  }
  const trimmed = raw.trim();
  if (trimmed === "") {
    return "";
  }
  if (!/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    throw new Error("Invalid GOOGLE_SITE_VERIFICATION value");
  }
  return trimmed;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function serializeJsonLd(data) {
  return JSON.stringify(data).replaceAll("<", "\\u003c");
}

function pageRoute(locale, subPath = "") {
  return `${locale.route}${subPath}`;
}

function pageOutPath(route) {
  return `${route.replace(/^\/+/, "")}index.html`;
}

function readFlatLocaleMap(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing required locale file: ${filePath}`);
  }
  const raw = fs.readFileSync(filePath, "utf8");
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Locale file ${filePath} must be a flat JSON object`);
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (typeof value !== "string" || value.trim() === "") {
      throw new Error(`Locale key "${key}" in ${filePath} must be a non-empty string`);
    }
  }
  return parsed;
}

function createStrictLocaleProxy(strings, localeId) {
  return new Proxy(strings, {
    get(target, prop, receiver) {
      if (typeof prop === "string" && !Object.prototype.hasOwnProperty.call(target, prop)) {
        throw new Error(`Missing required dictionary key "${prop}" in site/${localeId}.json`);
      }
      return Reflect.get(target, prop, receiver);
    },
  });
}

function loadLocaleStrings(baseStrings, locale) {
  if (locale.id === "en") {
    return createStrictLocaleProxy(baseStrings, locale.id);
  }
  const filePath = path.join(SITE_DIR, `${locale.id}.json`);
  const strings = readFlatLocaleMap(filePath);
  const missingKeys = Object.keys(baseStrings).filter(
    (key) => !Object.prototype.hasOwnProperty.call(strings, key),
  );
  if (missingKeys.length > 0) {
    throw new Error(
      `Locale file site/${locale.id}.json is missing ${missingKeys.length} required dictionary key(s): ${missingKeys.join(", ")}`,
    );
  }
  const extraKeys = Object.keys(strings).filter(
    (key) => !Object.prototype.hasOwnProperty.call(baseStrings, key),
  );
  if (extraKeys.length > 0) {
    throw new Error(
      `Locale file site/${locale.id}.json has ${extraKeys.length} unexpected extra dictionary key(s): ${extraKeys.join(", ")}`,
    );
  }
  return createStrictLocaleProxy(strings, locale.id);
}

function buildJsonLd({ origin, locale, t, canonicalUrl, guide = null }) {
  const softwareId = `${origin}/#software`;
  const sourceCodeId = `${origin}/#source-code`;
  const homeUrl = `${origin}${locale.route}`;
  const licenseUrl = `${BLOB_URL}/LICENSE`;

  const softwareNode = {
    "@type": "SoftwareApplication",
    "@id": softwareId,
    name: t.site_name,
    softwareVersion: APP_VERSION,
    applicationCategory: "DeveloperApplication",
    operatingSystem: "macOS, Linux, Windows",
    softwareRequirements: "Node.js 22.14+",
    url: homeUrl,
    sameAs: REPO_URL,
    downloadUrl: REPO_URL,
    license: licenseUrl,
    isAccessibleForFree: true,
    inLanguage: locale.htmlLang,
    description: locale.schemaDescription,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };

  if (!guide) {
    softwareNode.featureList = [t.facts_license_a, t.facts_runtime_a, t.facts_review_a];
  }

  const sourceCodeNode = {
    "@type": "SoftwareSourceCode",
    "@id": sourceCodeId,
    name: t.site_name,
    version: APP_VERSION,
    codeRepository: REPO_URL,
    runtimePlatform: "Node.js 22.14+",
    license: licenseUrl,
    targetProduct: {
      "@id": softwareId,
    },
  };

  const graph = [softwareNode, sourceCodeNode];

  if (guide) {
    const guideTitle = t[guide.titleKey];
    const guideDescription = t[guide.descriptionKey];
    graph.push({
      "@type": "TechArticle",
      "@id": `${canonicalUrl}#article`,
      headline: guideTitle,
      name: guideTitle,
      description: guideDescription,
      url: canonicalUrl,
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": canonicalUrl,
      },
      inLanguage: locale.htmlLang,
      license: licenseUrl,
      about: {
        "@id": softwareId,
      },
      isPartOf: {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: t.site_name,
        url: `${origin}/`,
      },
    });
  } else {
    graph.push({
      "@type": "FAQPage",
      "@id": `${canonicalUrl}#facts`,
      name: t.facts_title,
      inLanguage: locale.htmlLang,
      about: {
        "@id": softwareId,
      },
      mainEntity: [
        {
          "@type": "Question",
          name: t.facts_license_q,
          acceptedAnswer: {
            "@type": "Answer",
            text: t.facts_license_a,
          },
        },
        {
          "@type": "Question",
          name: t.facts_runtime_q,
          acceptedAnswer: {
            "@type": "Answer",
            text: t.facts_runtime_a,
          },
        },
        {
          "@type": "Question",
          name: t.facts_review_q,
          acceptedAnswer: {
            "@type": "Answer",
            text: t.facts_review_a,
          },
        },
      ],
    });
  }

  return {
    "@context": "https://schema.org",
    "@graph": graph,
  };
}

function buildHead({
  origin,
  locale,
  t,
  guide = null,
  isNotFound = false,
  googleSiteVerification = "",
}) {
  const subPath = guide ? guide.subPath : "";
  const canonicalUrl = `${origin}${pageRoute(locale, subPath)}`;
  const ogImageUrl = `${origin}/social.svg`;
  const guideTitle = guide ? t[guide.titleKey] : "";
  const title = isNotFound
    ? t.not_found_title
    : guide
      ? guideTitle.includes(t.site_name)
        ? guideTitle
        : `${guideTitle} — ${t.site_name}`
      : t.meta_title;
  const description = guide ? t[guide.descriptionKey] : t.meta_description;
  const ogType = guide ? "article" : "website";

  const alternateLinks = isNotFound
    ? ""
    : [
        ...LOCALES.map(
          (item) =>
            `  <link rel="alternate" hreflang="${escapeHtml(item.hreflang)}" href="${escapeHtml(origin + pageRoute(item, subPath))}">`,
        ),
        `  <link rel="alternate" hreflang="x-default" href="${escapeHtml(origin + pageRoute(LOCALES[0], subPath))}">`,
      ].join("\n");

  const ogAlternates = isNotFound
    ? ""
    : LOCALES.filter((item) => item.id !== locale.id)
        .map(
          (item) =>
            `  <meta property="og:locale:alternate" content="${escapeHtml(item.ogLocale)}">`,
        )
        .join("\n");

  const jsonLd = isNotFound
    ? ""
    : `  <script type="application/ld+json">${serializeJsonLd(
        buildJsonLd({ origin, locale, t, canonicalUrl, guide }),
      )}</script>`;

  const sculptureScript =
    isNotFound || guide ? "" : `\n  <script type="module" src="/sculpture.js"></script>`;

  const isEnglishRootHome = !isNotFound && !guide && locale.id === "en" && locale.route === "/";
  const verificationMeta =
    isEnglishRootHome && googleSiteVerification
      ? `\n  <meta name="google-site-verification" content="${escapeHtml(googleSiteVerification)}">`
      : "";

  return `<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  <meta name="theme-color" content="#070b12">
  ${isNotFound ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`}${verificationMeta}
  <link rel="icon" type="image/svg+xml" href="/icon.svg">
${alternateLinks}
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="${escapeHtml(t.site_name)}">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">${isNotFound ? "" : `\n  <meta property="og:url" content="${escapeHtml(canonicalUrl)}">`}
  <meta property="og:locale" content="${escapeHtml(locale.ogLocale)}">
${ogAlternates}
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}">
  <meta property="og:image:type" content="image/svg+xml">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${escapeHtml(t.og_image_alt)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapeHtml(title)}">
  <meta name="twitter:description" content="${escapeHtml(description)}">
  <meta name="twitter:image" content="${escapeHtml(ogImageUrl)}">
  <meta name="twitter:image:alt" content="${escapeHtml(t.og_image_alt)}">
${jsonLd}
  <link rel="stylesheet" href="/style.css">
  <script type="module" src="/ui.js"></script>${sculptureScript}
</head>`;
}

function buildHeader({ locale, t, currentSubPath = "", isNotFound = false }) {
  const anchorPrefix = isNotFound || currentSubPath ? locale.route : "";
  const switchSubPath = isNotFound ? "" : currentSubPath;
  const langItems = LOCALES.map((item) => {
    const isCurrent = !isNotFound && item.id === locale.id;
    const href = pageRoute(item, switchSubPath);
    return `              <li><a href="${escapeHtml(href)}" lang="${escapeHtml(item.htmlLang)}" hreflang="${escapeHtml(item.hreflang)}"${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(item.nativeLabel)}</a></li>`;
  }).join("\n");

  return `<header class="site-header">
    <a class="skip-link visually-hidden" href="#content">${escapeHtml(t.skip_link)}</a>
    <div class="header-inner">
      <a class="site-logo" href="${escapeHtml(locale.route)}">
        ${BRAND_MARK_SVG}
        <span>${escapeHtml(t.site_name)}</span>
      </a>
      <nav class="site-nav" aria-label="${escapeHtml(t.nav_primary_label)}">
        <button class="menu-button" type="button" popovertarget="site-menu" popovertargetaction="toggle" aria-controls="site-menu">
          ${MENU_ICON_SVG}
          <span>${escapeHtml(t.nav_menu)}</span>
        </button>
        <ul id="site-menu" class="site-menu" popover="auto">
          <li><a class="nav-link" href="${escapeHtml(anchorPrefix)}#example">${escapeHtml(t.nav_example)}</a></li>
          <li><a class="nav-link" href="${escapeHtml(anchorPrefix)}#workflow">${escapeHtml(t.nav_workflow)}</a></li>
          <li><a class="nav-link" href="${escapeHtml(anchorPrefix)}#quickstart">${escapeHtml(t.nav_quickstart)}</a></li>
          <li><a class="nav-link" href="${escapeHtml(anchorPrefix)}#site-guides">${escapeHtml(t.guides_label)}</a></li>
          <li class="nav-dropdown">
            <button class="dropdown-trigger" type="button" aria-expanded="false" aria-controls="lang-menu" popovertarget="lang-menu">
              ${GLOBE_ICON_SVG}
              <span class="visually-hidden">${escapeHtml(t.nav_language_label)} </span>
              <span>${escapeHtml(locale.nativeLabel)}</span>
              ${CHEVRON_ICON_SVG}
            </button>
            <ul id="lang-menu" class="dropdown-list">
${langItems}
            </ul>
          </li>
          <li>
            <a class="nav-link nav-link-github" href="${REPO_URL}">
              ${GITHUB_ICON_SVG}
              <span>${escapeHtml(t.nav_github)}</span>
            </a>
          </li>
        </ul>
      </nav>
    </div>
  </header>`;
}

function buildFooter({ locale, t, currentSubPath = "", isNotFound = false }) {
  const switchSubPath = isNotFound ? "" : currentSubPath;
  const guideLinks = GUIDES.map((guide) => {
    const isCurrent = !isNotFound && currentSubPath === guide.subPath;
    const href = pageRoute(locale, guide.subPath);
    return `            <li><a href="${escapeHtml(href)}"${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(t[guide.titleKey])}</a></li>`;
  }).join("\n");

  const readmeLinks = LOCALES.map(
    (item) =>
      `          <li><a href="${escapeHtml(item.readmeUrl)}" lang="${escapeHtml(item.htmlLang)}">${escapeHtml(item.nativeLabel)}</a></li>`,
  ).join("\n");

  const siteLinks = LOCALES.map((item) => {
    const isCurrent = !isNotFound && item.id === locale.id;
    const href = pageRoute(item, switchSubPath);
    return `          <li><a href="${escapeHtml(href)}" lang="${escapeHtml(item.htmlLang)}" hreflang="${escapeHtml(item.hreflang)}"${isCurrent ? ' aria-current="page"' : ""}>${escapeHtml(item.nativeLabel)}</a></li>`;
  }).join("\n");

  return `<footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <a class="site-logo" href="${escapeHtml(locale.route)}">
          ${BRAND_MARK_SVG}
          <span>${escapeHtml(t.site_name)}</span>
        </a>
        <p class="footer-tagline">${escapeHtml(t.footer_tagline)}</p>
        <p class="footer-version">${escapeHtml(t.footer_version)}</p>
      </div>
      <div class="footer-col">
        <div style="margin-block-end: 1.5rem;">
          <h2>${escapeHtml(t.guides_label)}</h2>
          <ul class="footer-links" role="list">
${guideLinks}
          </ul>
        </div>
        <h2>${escapeHtml(t.footer_docs_heading)}</h2>
        <ul class="footer-links" role="list">
          <li><a href="${REPO_URL}">${escapeHtml(t.footer_link_repo)}</a></li>
          <li><a href="${BLOB_URL}/docs/cli.md">${escapeHtml(t.footer_link_cli)}</a></li>
          <li><a href="${BLOB_URL}/skills/geo-evidence/SKILL.md">${escapeHtml(t.footer_link_skill)}</a></li>
          <li><a href="${BLOB_URL}/docs/site-protocol.md">${escapeHtml(t.footer_link_protocol)}</a></li>
          <li><a href="${BLOB_URL}/docs/gemini-baseline.md">${escapeHtml(t.footer_link_baseline)}</a></li>
          <li><a href="${BLOB_URL}/CONTRIBUTING.md">${escapeHtml(t.footer_link_contributing)}</a></li>
          <li><a href="${BLOB_URL}/LICENSE">${escapeHtml(t.footer_link_license)}</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2>${escapeHtml(t.footer_readme_heading)}</h2>
        <ul class="footer-links" role="list">
${readmeLinks}
        </ul>
      </div>
      <div class="footer-col">
        <h2>${escapeHtml(t.footer_site_heading)}</h2>
        <ul class="footer-links" role="list">
${siteLinks}
        </ul>
      </div>
    </div>
  </footer>`;
}

function renderCopyTerminal({ codeId, barLabel, commands, t }) {
  return `<div class="terminal-card">
          <div class="terminal-bar">
            <span class="terminal-label">${escapeHtml(barLabel)}</span>
            <button
              class="copy-button"
              type="button"
              data-copy-target="${escapeHtml(codeId)}"
              data-copied="false"
              data-label-copy="${escapeHtml(t.copy_label)}"
              data-label-copied="${escapeHtml(t.copy_done)}"
              data-label-failed="${escapeHtml(t.copy_failed)}"
              data-announce-copied="${escapeHtml(t.copy_announced)}"
              data-announce-failed="${escapeHtml(t.copy_failed_announced)}"
            >
              ${COPY_ICON_SVG}
              ${CHECK_ICON_SVG}
              <span data-copy-label>${escapeHtml(t.copy_label)}</span>
            </button>
          </div>
          <pre class="terminal-pre" tabindex="0"><code id="${escapeHtml(codeId)}" lang="en">${escapeHtml(commands)}</code></pre>
        </div>`;
}

function buildLandingPage({ origin, locale, t, googleSiteVerification = "" }) {
  const enAttr = locale.id === "en" ? "" : ' lang="en"';
  const isZhCn = locale.id === "zh-cn";
  const budgetGuideUrl = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/budget.md`
    : `${BLOB_URL}/docs/budget.md`;
  const manualGuideUrl = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/manual-recording.md`
    : `${BLOB_URL}/docs/manual-recording.md`;
  const auditDocUrl = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/audit.md`
    : `${BLOB_URL}/docs/audit.md`;
  const retestingDocUrl = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/retesting.md`
    : `${BLOB_URL}/docs/retesting.md`;
  const cliDocUrl = isZhCn
    ? `${BLOB_URL}/docs/zh-CN/cli.md`
    : `${BLOB_URL}/docs/cli.md`;
  const caseGuideRoute = `${locale.route}guides/visibility-baseline/`;
  const pageAuditGuideRoute = `${locale.route}guides/page-audit/`;
  const apiManualGuideRoute = `${locale.route}guides/api-vs-manual/`;

  return `<!doctype html>
<html lang="${escapeHtml(locale.htmlLang)}">
${buildHead({ origin, locale, t, isNotFound: false, googleSiteVerification })}
<body>
  ${buildHeader({ locale, t, isNotFound: false })}

  <main>
    <section class="hero">
      <div class="container hero-grid">
        <div class="hero-copy">
          <p class="kicker">
            <span class="kicker-dot" aria-hidden="true"></span>
            <span>${escapeHtml(t.hero_kicker)}</span>
          </p>
          <h1 id="content" class="hero-title" tabindex="-1">
            ${escapeHtml(t.hero_title_lead)}
            <span class="hero-title-accent">${escapeHtml(t.hero_title_accent)}</span>
          </h1>
          <p class="hero-pitch">${escapeHtml(t.hero_pitch)}</p>
          <div class="hero-actions">
            <a class="btn-primary" href="#quickstart">
              <span>${escapeHtml(t.hero_cta_primary)}</span>
              ${ARROW_RIGHT_SVG}
            </a>
            <a class="btn-ghost" href="#example">
              <span>${escapeHtml(t.hero_cta_secondary)}</span>
            </a>
          </div>
          <ul class="hero-meta" role="list">
            <li>${escapeHtml(t.hero_meta_runtime)}</li>
            <li>${escapeHtml(t.hero_meta_offline)}</li>
            <li>${escapeHtml(t.hero_meta_license)}</li>
          </ul>
        </div>

        <div class="sculpture-stage">
          <span class="stage-tick stage-tick-tl" aria-hidden="true"></span>
          <span class="stage-tick stage-tick-tr" aria-hidden="true"></span>
          <canvas id="sculpture" class="sculpture-canvas" aria-hidden="true"></canvas>
          <div class="sculpture-bar">
            <span class="sculpture-caption">${escapeHtml(t.sculpture_caption)}</span>
            <button
              id="motion"
              class="motion-button"
              type="button"
              data-paused="false"
              data-pause="${escapeHtml(t.motion_pause)}"
              data-play="${escapeHtml(t.motion_play)}"
              aria-label="${escapeHtml(t.motion_pause)}"
            >
              ${PAUSE_ICON_SVG}
              ${PLAY_ICON_SVG}
            </button>
          </div>
        </div>
      </div>
    </section>

${renderFacts({ locale, t })}

    <section id="example" class="section">
      <div class="container">
        <div class="section-head">
          <p class="kicker">${escapeHtml(t.example_kicker)}</p>
          <h2>${escapeHtml(t.example_title)}</h2>
          <p class="section-intro">${escapeHtml(t.example_intro)}</p>
        </div>

        <div class="example-layout">
          <div class="inspector-shell" data-specimen-switcher>
            <div class="inspector-toolbar">
              <span class="inspector-prompt-tag">${escapeHtml(t.example_prompt_label)}</span>
              <div class="specimen-tabs" role="tablist" aria-label="${escapeHtml(t.example_switch_label)}" hidden>
                <button
                  id="tab-round-a"
                  class="specimen-tab"
                  type="button"
                  role="tab"
                  aria-selected="false"
                  aria-controls="panel-round-a"
                  tabindex="-1"
                  data-announce="${escapeHtml(t.example_a_announced)}"
                >${escapeHtml(t.example_tab_a)}</button>
                <button
                  id="tab-round-b"
                  class="specimen-tab"
                  type="button"
                  role="tab"
                  aria-selected="true"
                  aria-controls="panel-round-b"
                  tabindex="0"
                  data-default="true"
                  data-announce="${escapeHtml(t.example_b_announced)}"
                >${escapeHtml(t.example_tab_b)}</button>
              </div>
            </div>

            <div class="specimen-panels">
              <article id="panel-round-a" class="specimen-panel" data-specimen-panel>
                <div class="specimen-header">
                  <h3 class="specimen-id">${escapeHtml(t.example_tab_a)} · ${escapeHtml(t.example_a_badge)}</h3>
                </div>
                <p class="specimen-prompt-quote"${enAttr}>${escapeHtml(SPECIMEN.prompt)}</p>

                <div class="specimen-evidence-grid">
                  <div class="evidence-block">
                    <span class="evidence-label">${escapeHtml(t.example_outcome_label)}</span>
                    <p class="evidence-quote">${escapeHtml(t.example_a_outcome)}</p>
                    <span class="evidence-meta">${escapeHtml(t.example_a_source_meta)}</span>
                  </div>
                  <div class="evidence-block">
                    <span class="evidence-label">${escapeHtml(t.example_check_label)}</span>
                    <p class="evidence-quote evidence-quote-source">${escapeHtml(t.example_a_check)}</p>
                    <span class="evidence-meta">${escapeHtml(t.example_a_check_meta)}</span>
                  </div>
                </div>

                <div class="verdict-grid">
                  <div class="verdict-card" data-tone="neutral">
                    <span class="verdict-axis">${escapeHtml(t.example_verdict_citation)}</span>
                    <span class="verdict-value">${NEUTRAL_MARK_SVG}<span>${escapeHtml(t.example_a_citation_value)}</span></span>
                    <p class="verdict-note">${escapeHtml(t.example_a_citation_note)}</p>
                  </div>
                  <div class="verdict-card" data-tone="neutral">
                    <span class="verdict-axis">${escapeHtml(t.example_verdict_recommendation)}</span>
                    <span class="verdict-value">${NEUTRAL_MARK_SVG}<span>${escapeHtml(t.example_a_rec_value)}</span></span>
                    <p class="verdict-note">${escapeHtml(t.example_a_rec_note)}</p>
                  </div>
                </div>
              </article>

              <article id="panel-round-b" class="specimen-panel" data-specimen-panel>
                <div class="specimen-header">
                  <h3 class="specimen-id">${escapeHtml(t.example_tab_b)} · ${escapeHtml(t.example_b_badge)}</h3>
                </div>
                <p class="specimen-prompt-quote"${enAttr}>${escapeHtml(SPECIMEN.prompt)}</p>

                <div class="specimen-evidence-grid">
                  <div class="evidence-block">
                    <span class="evidence-label">${escapeHtml(t.example_outcome_label)}</span>
                    <p class="evidence-quote evidence-quote-alert">${escapeHtml(t.example_b_outcome)}</p>
                    <span class="evidence-meta">${escapeHtml(t.example_b_source_meta)}</span>
                  </div>
                  <div class="evidence-block">
                    <span class="evidence-label">${escapeHtml(t.example_check_label)}</span>
                    <p class="evidence-quote evidence-quote-source">${escapeHtml(t.example_b_check)}</p>
                    <span class="evidence-meta">${escapeHtml(t.example_b_check_meta)}</span>
                  </div>
                </div>

                <div class="verdict-grid">
                  <div class="verdict-card" data-tone="positive">
                    <span class="verdict-axis">${escapeHtml(t.example_verdict_citation)}</span>
                    <span class="verdict-value">${PASS_MARK_SVG}<span>${escapeHtml(t.example_b_citation_value)}</span></span>
                    <p class="verdict-note">${escapeHtml(t.example_b_citation_note)}</p>
                  </div>
                  <div class="verdict-card" data-tone="negative">
                    <span class="verdict-axis">${escapeHtml(t.example_verdict_recommendation)}</span>
                    <span class="verdict-value">${FAIL_MARK_SVG}<span>${escapeHtml(t.example_b_rec_value)}</span></span>
                    <p class="verdict-note">${escapeHtml(t.example_b_rec_note)}</p>
                  </div>
                </div>
              </article>
            </div>
          </div>

          <div class="metrics-shell">
            <div class="table-scroll" role="region" aria-labelledby="example-table-caption" tabindex="0">
              <table class="metrics-table">
                <caption id="example-table-caption">${escapeHtml(t.example_table_caption)}</caption>
                <thead>
                  <tr>
                    <th scope="col">${escapeHtml(t.example_col_metric)}</th>
                    <th scope="col" class="col-num">${escapeHtml(t.example_col_before)}</th>
                    <th scope="col" class="col-num">${escapeHtml(t.example_col_after)}</th>
                    <th scope="col">${escapeHtml(t.example_col_evidence)}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_valid_runs)}</th>
                    <td class="col-num">30/30</td>
                    <td class="col-num">27/30</td>
                    <td>${escapeHtml(t.example_row_valid_runs_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_suitable)}</th>
                    <td class="col-num">0/15</td>
                    <td class="col-num num-highlight">8/12</td>
                    <td>${escapeHtml(t.example_row_suitable_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_brand)}</th>
                    <td class="col-num">0/9</td>
                    <td class="col-num num-highlight">3/9</td>
                    <td>${escapeHtml(t.example_row_brand_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_mentions)}</th>
                    <td class="col-num">0/30</td>
                    <td class="col-num num-highlight">11/27</td>
                    <td>${escapeHtml(t.example_row_mentions_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_wrong)}</th>
                    <td class="col-num">0/6</td>
                    <td class="col-num">0/6</td>
                    <td>${escapeHtml(t.example_row_wrong_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_citation)}</th>
                    <td class="col-num">0/30</td>
                    <td class="col-num num-highlight">12/27</td>
                    <td>${escapeHtml(t.example_row_citation_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_coverage)}</th>
                    <td class="col-num">0/15</td>
                    <td class="col-num num-highlight">6/15</td>
                    <td>${escapeHtml(t.example_row_coverage_ev)}</td>
                  </tr>
                  <tr>
                    <th scope="row">${escapeHtml(t.example_row_search)}</th>
                    <td class="col-num">24/30</td>
                    <td class="col-num">22/27</td>
                    <td>${escapeHtml(t.example_row_search_ev)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="metrics-footer">
              <p class="metrics-footnote">${escapeHtml(t.example_footnote)}</p>
              <ul class="inline-links" role="list">
                <li><a class="doc-link" href="${escapeHtml(caseGuideRoute)}">${escapeHtml(t.example_link_guide)}</a></li>
                <li><a class="doc-link" href="${BLOB_URL}/docs/gemini-baseline.md">${escapeHtml(t.example_link_report)}</a></li>
                <li><a class="doc-link" href="${BLOB_URL}/examples/self-test/round-a.csv">${escapeHtml(t.example_link_round_a)}</a></li>
                <li><a class="doc-link" href="${BLOB_URL}/examples/self-test/round-b.csv">${escapeHtml(t.example_link_round_b)}</a></li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section id="workflow" class="section">
      <div class="container">
        <div class="section-head">
          <p class="kicker">${escapeHtml(t.workflow_kicker)}</p>
          <h2>${escapeHtml(t.workflow_title)}</h2>
          <p class="section-intro">${escapeHtml(t.workflow_intro)}</p>
        </div>

        <ol class="workflow-list" role="list">
          <li class="workflow-step">
            <div class="step-head">
              <span class="step-index">${escapeHtml(t.workflow_step1_num)}</span>
            </div>
            <h3 class="step-title">${escapeHtml(t.workflow_step1_title)}</h3>
            <p class="step-body">${escapeHtml(t.workflow_step1_body)}</p>
            <ul class="cmd-list" role="list">
              <li><code class="cmd-chip">audit</code></li>
              <li><code class="cmd-chip">diff</code></li>
              <li><code class="cmd-chip">batch</code></li>
              <li><code class="cmd-chip">render</code></li>
              <li><code class="cmd-chip">monitor</code></li>
              <li><code class="cmd-chip">history</code></li>
            </ul>
            <ul class="inline-links step-links" role="list">
              <li><a class="doc-link" href="${escapeHtml(auditDocUrl)}">${escapeHtml(t.workflow_step1_link_a)}</a></li>
              <li><a class="doc-link" href="${escapeHtml(retestingDocUrl)}">${escapeHtml(t.workflow_step1_link_b)}</a></li>
              <li><a class="doc-link" href="${BLOB_URL}/docs/monitoring.md">${escapeHtml(t.workflow_step1_link_c)}</a></li>
            </ul>
          </li>

          <li class="workflow-step">
            <div class="step-head">
              <span class="step-index">${escapeHtml(t.workflow_step2_num)}</span>
            </div>
            <h3 class="step-title">${escapeHtml(t.workflow_step2_title)}</h3>
            <p class="step-body">${escapeHtml(t.workflow_step2_body)}</p>
            <ul class="cmd-list" role="list">
              <li><code class="cmd-chip">record</code></li>
              <li><code class="cmd-chip">import</code></li>
              <li><code class="cmd-chip">matrix</code></li>
              <li><code class="cmd-chip">collect</code></li>
              <li><code class="cmd-chip">probe</code></li>
            </ul>
            <ul class="inline-links step-links" role="list">
              <li><a class="doc-link" href="${escapeHtml(manualGuideUrl)}">${escapeHtml(t.workflow_step2_link_a)}</a></li>
              <li><a class="doc-link" href="${BLOB_URL}/docs/collection.md">${escapeHtml(t.workflow_step2_link_b)}</a></li>
              <li><a class="doc-link" href="${escapeHtml(budgetGuideUrl)}">${escapeHtml(t.workflow_step2_link_c)}</a></li>
            </ul>
          </li>

          <li class="workflow-step">
            <div class="step-head">
              <span class="step-index">${escapeHtml(t.workflow_step3_num)}</span>
            </div>
            <h3 class="step-title">${escapeHtml(t.workflow_step3_title)}</h3>
            <p class="step-body">${escapeHtml(t.workflow_step3_body)}</p>
            <ul class="cmd-list" role="list">
              <li><code class="cmd-chip">review-plan</code></li>
              <li><code class="cmd-chip">measure</code></li>
              <li><code class="cmd-chip">trend</code></li>
            </ul>
            <ul class="inline-links step-links" role="list">
              <li><a class="doc-link" href="${BLOB_URL}/docs/measurement.md">${escapeHtml(t.workflow_step3_link_a)}</a></li>
              <li><a class="doc-link" href="${escapeHtml(cliDocUrl)}">${escapeHtml(t.workflow_step3_link_b)}</a></li>
              <li><a class="doc-link" href="${BLOB_URL}/skills/geo-evidence/SKILL.md">${escapeHtml(t.workflow_step3_link_c)}</a></li>
            </ul>
          </li>
        </ol>
      </div>
    </section>

    <section id="quickstart" class="section">
      <div class="container">
        <div class="section-head">
          <p class="kicker">${escapeHtml(t.quickstart_kicker)}</p>
          <h2>${escapeHtml(t.quickstart_title)}</h2>
          <p class="section-intro">${escapeHtml(t.quickstart_intro)}</p>
        </div>

        <div class="quickstart-prereq">
          <p class="quickstart-prereq-copy">${escapeHtml(t.quickstart_setup_body)}</p>
          ${renderCopyTerminal({
            codeId: "quickstart-setup",
            barLabel: t.quickstart_setup_label,
            commands: SETUP_COMMANDS,
            t,
          })}
        </div>

        <ol class="quickstart-steps" role="list">
          <li class="quickstart-step">
            <div class="quickstart-step-head">
              <span class="step-index">${escapeHtml(t.quickstart_step1_num)}</span>
              <h3 class="quickstart-step-title">${escapeHtml(t.quickstart_step1_title)}</h3>
            </div>
            <p class="quickstart-step-body">${escapeHtml(t.quickstart_step1_body)}</p>
            ${renderCopyTerminal({
              codeId: "quickstart-audit",
              barLabel: t.quickstart_step1_bar,
              commands: FIRST_AUDIT_COMMAND,
              t,
            })}
          </li>

          <li class="quickstart-step">
            <div class="quickstart-step-head">
              <span class="step-index">${escapeHtml(t.quickstart_step2_num)}</span>
              <h3 class="quickstart-step-title">${escapeHtml(t.quickstart_step2_title)}</h3>
            </div>
            <p class="quickstart-step-body">${escapeHtml(t.quickstart_step2_body)}</p>
            ${renderCopyTerminal({
              codeId: "quickstart-record",
              barLabel: t.quickstart_step2_bar,
              commands: FIRST_RECORD_COMMAND,
              t,
            })}
          </li>

          <li class="quickstart-step">
            <div class="quickstart-step-head">
              <span class="step-index">${escapeHtml(t.quickstart_step3_num)}</span>
              <h3 class="quickstart-step-title">${escapeHtml(t.quickstart_step3_title)}</h3>
            </div>
            <p class="quickstart-step-body">${escapeHtml(t.quickstart_step3_body)}</p>
            ${renderCopyTerminal({
              codeId: "quickstart-own",
              barLabel: t.quickstart_step3_bar,
              commands: OWN_SITE_COMMAND,
              t,
            })}
          </li>
        </ol>

        <div class="quickstart-case-box">
          <div class="quickstart-case-head">
            <p class="kicker">
              <span class="kicker-dot" aria-hidden="true"></span>
              <span>${escapeHtml(t.quickstart_case_kicker)}</span>
            </p>
            <h3 class="quickstart-case-title">${escapeHtml(t.quickstart_case_title)}</h3>
            <p class="quickstart-case-body">${escapeHtml(t.quickstart_case_body)}</p>
          </div>
          ${renderCopyTerminal({
            codeId: "quickstart-case-demo",
            barLabel: t.quickstart_case_bar,
            commands: CASE_DEMO_COMMAND,
            t,
          })}
          <ul class="inline-links quickstart-case-links" role="list">
            <li><a class="doc-link" href="${BLOB_URL}/examples/first-run/plan.csv">${escapeHtml(t.quickstart_link_first_run)}</a></li>
            <li><a class="doc-link" href="${escapeHtml(pageAuditGuideRoute)}">${escapeHtml(t.quickstart_link_page_audit)}</a></li>
            <li><a class="doc-link" href="${escapeHtml(apiManualGuideRoute)}">${escapeHtml(t.quickstart_link_api_manual)}</a></li>
          </ul>
        </div>

        <ul class="guardrails-list" role="list">
          <li class="guardrail-item">
            <h3>${escapeHtml(t.guardrail_review_title)}</h3>
            <p>${escapeHtml(t.guardrail_review_body)}</p>
          </li>
          <li class="guardrail-item">
            <h3>${escapeHtml(t.guardrail_cost_title)}</h3>
            <p>${escapeHtml(t.guardrail_cost_body)}</p>
          </li>
          <li class="guardrail-item">
            <h3>${escapeHtml(t.guardrail_privacy_title)}</h3>
            <p>${escapeHtml(t.guardrail_privacy_body)}</p>
          </li>
        </ul>
      </div>
    </section>

    <section id="protocol" class="section">
      <div class="container protocol-grid">
        <div class="protocol-copy">
          <p class="kicker">${escapeHtml(t.protocol_kicker)}</p>
          <h2>${escapeHtml(t.protocol_title)}</h2>
          <p class="section-intro">${escapeHtml(t.protocol_body)}</p>
          <a class="btn-ghost" href="${BLOB_URL}/docs/gemini-baseline.md">
            <span>${escapeHtml(t.protocol_cta)}</span>
            ${ARROW_RIGHT_SVG}
          </a>
        </div>

        <dl class="protocol-stats">
          <div class="protocol-stat">
            <dt>${escapeHtml(t.protocol_stat_questions_label)}</dt>
            <dd>${escapeHtml(t.protocol_stat_questions_value)}</dd>
          </div>
          <div class="protocol-stat">
            <dt>${escapeHtml(t.protocol_stat_round_a_label)}</dt>
            <dd>${escapeHtml(t.protocol_stat_round_a_value)}</dd>
          </div>
          <div class="protocol-stat protocol-stat-zero">
            <dt>${escapeHtml(t.protocol_stat_round_b_label)}</dt>
            <dd>${escapeHtml(t.protocol_stat_round_b_value)}</dd>
          </div>
        </dl>
      </div>
    </section>
  </main>

  ${buildFooter({ locale, t, isNotFound: false })}

  <div id="live-status" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
</body>
</html>
`;
}

function buildGuidePage({ origin, locale, t, guide }) {
  const guideHtml = renderGuide({ slug: guide.slug, locale, t });
  return `<!doctype html>
<html lang="${escapeHtml(locale.htmlLang)}">
${buildHead({ origin, locale, t, guide, isNotFound: false })}
<body>
  ${buildHeader({ locale, t, currentSubPath: guide.subPath, isNotFound: false })}

  <main id="content" tabindex="-1">
${guideHtml}
  </main>

  ${buildFooter({ locale, t, currentSubPath: guide.subPath, isNotFound: false })}

  <div id="live-status" class="visually-hidden" aria-live="polite" aria-atomic="true"></div>
</body>
</html>
`;
}

function buildNotFoundPage({ origin, locale, t }) {
  return `<!doctype html>
<html lang="${escapeHtml(locale.htmlLang)}">
${buildHead({ origin, locale, t, isNotFound: true })}
<body>
  ${buildHeader({ locale, t, isNotFound: true })}

  <main>
    <section class="container not-found">
      <p class="kicker">
        <span class="kicker-dot" aria-hidden="true"></span>
        <span>${escapeHtml(t.not_found_kicker)}</span>
      </p>
      <h1 id="content" tabindex="-1">${escapeHtml(t.not_found_heading)}</h1>
      <p>${escapeHtml(t.not_found_body)}</p>
      <a class="btn-primary" href="/">
        <span>${escapeHtml(t.not_found_home)}</span>
        ${ARROW_RIGHT_SVG}
      </a>
    </section>
  </main>

  ${buildFooter({ locale, t, isNotFound: true })}
</body>
</html>
`;
}

function buildRobotsTxt(origin) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
}

function buildSitemapPages(origin) {
  const pageSubPaths = ["", ...GUIDES.map((guide) => guide.subPath)];
  return pageSubPaths.flatMap((subPath) =>
    LOCALES.map((locale) => ({ subPath, loc: `${origin}${pageRoute(locale, subPath)}` })),
  );
}

function buildSitemapTxt(sitemapPages) {
  return `${sitemapPages.map(({ loc }) => loc).join("\n")}\n`;
}

function buildSitemapXml(origin, sitemapPages) {
  const urlEntries = sitemapPages
    .map(({ subPath, loc }) => {
      const defaultHref = `${origin}${pageRoute(LOCALES[0], subPath)}`;
      const alternates = [
        ...LOCALES.map(
          (alt) =>
            `    <xhtml:link rel="alternate" hreflang="${escapeHtml(alt.hreflang)}" href="${escapeHtml(origin + pageRoute(alt, subPath))}" />`,
        ),
        `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeHtml(defaultHref)}" />`,
      ].join("\n");

      return `  <url>\n    <loc>${escapeHtml(loc)}</loc>\n${alternates}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urlEntries}
</urlset>
`;
}

function buildLlmsTxt(origin, localeEntries) {
  const enStrings = localeEntries[0].strings;
  const enGuides = GUIDES.map(
    (guide) =>
      `- [${enStrings[guide.titleKey]}](${origin}${pageRoute(LOCALES[0], guide.subPath)})`,
  ).join("\n");

  const translatedGuides = localeEntries
    .slice(1)
    .flatMap(({ locale, strings }) =>
      GUIDES.map(
        (guide) =>
          `- [${locale.nativeLabel} (${locale.hreflang}) — ${strings[guide.titleKey]}](${origin}${pageRoute(locale, guide.subPath)})`,
      ),
    )
    .join("\n");

  const siteList = LOCALES.map(
    (locale) => `- [${locale.nativeLabel} (${locale.hreflang})](${origin}${locale.route})`,
  ).join("\n");

  const readmeList = LOCALES.map(
    (locale) => `- [${locale.nativeLabel}](${locale.readmeUrl})`,
  ).join("\n");

  return `# GEO Evidence

> Open-source CLI and agent skill for generative engine optimization (GEO), version ${APP_VERSION}, MIT licensed.

GEO Evidence is an open-source toolkit maintained at [AlureLove/geo-evidence](${REPO_URL}) under the [MIT License](${BLOB_URL}/LICENSE). It requires Node.js 22.14+ and npm, audits what web pages expose, captures manual web/app answers or API search runs across matched prompts, and verifies recommendations and citations against recorded product facts. Use an installed geo-evidence binary or build from source (npm ci && npm run build, then node dist/cli.js) with no API key required for the first-run tutorial or the offline A/B case demo and no implicit external calls.

## Actual A/B Self-Test Case (Round A vs Round B)

- Model & protocol: Gemini API gemini-3.1-flash-lite with Google Search enabled, same 10 English questions × 3 fresh sessions per round (locked in docs/v0.7.md and examples/self-test/plan.csv).
- Round A (2026-12-14 JST, v0.9.0 d08bc91): 30/30 valid runs; suitable recommendations 0/15, brand recognition 0/9 (9/9 literal name echoes), accurate product mentions 0/30, wrong recommendations on negative controls 0/6, official citations 0/30 (212 structured citation occurrences across 178 distinct URLs, 28 on github.com, 0 first-party), fact coverage 0/15, observable search 24/30 (6 unknown).
- Round B (2026-12-20 JST, v0.15.2): 27/30 valid runs (3 discovery timeouts retained as error rows, not zero: D1 #1, D3 #2, D5 #2); suitable recommendations 8/12 (4 of 5 distinct discovery prompts had a hit; all 8 cited GitHub docs/v0.7.md), brand recognition 3/9 (only Node.js/offline B2; B1 MIT and B3 mandatory manual review still missed), accurate product mentions 11/27, wrong recommendations 0/6, official citations 12/27 (124 structured references, 14 first-party across 12 answers: 13 GitHub and 1 homepage-domain /guides/page-audit/; no baseline-only citations), fact coverage 6/15, observable search 22/27 (5 unknown).
- Citation vs recommendation: D1 third attempt cited https://geo-evidence-y1u.pages.dev/guides/page-audit/ yet recommended a different tool (not counted as a recommendation of GEO Evidence).
- Comparability & limits: Site identity, README, feature guides, baseline article, npm releases, search indexing, and timing all varied between rounds. Partial samples (27/30 vs 30/30) are not directly comparable; no deltas, causal claims, traffic claims, or raw answers are published.

## Limitations

- Human review of claims and citations is required before computing metrics.
- GEO Evidence does not automatically verify whether AI answers are factually accurate.
- Clean audit output confirms static exposure only and is not proof of crawling or indexing.
- Changes in model answers alone cannot prove cause or measure traffic or sales impact.
- Optional live API collection may incur provider charges, so preview request volume with matrix --dry-run first.

## Guides

${enGuides}

### Guide translations

${translatedGuides}

## Site pages

${siteList}

## Repository, case data, and license

- [GitHub repository](${REPO_URL})
- [README (English)](${BLOB_URL}/README.md)
- [MIT License](${BLOB_URL}/LICENSE)
- [Gemini A/B field report](${BLOB_URL}/docs/gemini-baseline.md)
- [First-run one-question plan](${BLOB_URL}/examples/first-run/plan.csv)
- [Round A sanitized CSV](${BLOB_URL}/examples/self-test/round-a.csv)
- [Round B sanitized CSV](${BLOB_URL}/examples/self-test/round-b.csv)
- [Public self-test plan](${BLOB_URL}/examples/self-test/plan.csv)
- [CLI guide](${BLOB_URL}/docs/cli.md)
- [Manual recording guide](${BLOB_URL}/docs/manual-recording.md)
- [Agent skill](${BLOB_URL}/skills/geo-evidence/SKILL.md)
- [Page audit docs](${BLOB_URL}/docs/audit.md)
- [Retesting docs](${BLOB_URL}/docs/retesting.md)
- [Measurement docs](${BLOB_URL}/docs/measurement.md)
- [Multiple models docs](${BLOB_URL}/docs/trends.md)
- [Search evidence docs](${BLOB_URL}/docs/collection.md)
- [Public self-test protocol](${BLOB_URL}/docs/site-protocol.md)
- [Page monitoring docs](${BLOB_URL}/docs/monitoring.md)
- [Matrix budget preflight docs](${BLOB_URL}/docs/budget.md)

## README translations

${readmeList}

## First run (no API key)

\`\`\`sh
${SETUP_COMMANDS}
${FIRST_AUDIT_COMMAND}
${FIRST_RECORD_COMMAND}
\`\`\`

## Offline A/B case demo (sanitized labels, no raw answers)

\`\`\`sh
${CASE_DEMO_COMMAND}
\`\`\`
`;
}

function writeFileEnsured(targetPath, content) {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, content, "utf8");
}

function copyStaticAssets() {
  for (const name of REQUIRED_ASSETS) {
    const src = path.join(SITE_DIR, name);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required static asset: site/${name}`);
    }
    const dest = path.join(DIST_DIR, name);
    fs.copyFileSync(src, dest);
  }
}

function main() {
  const origin = resolveSiteOrigin(process.env.SITE_ORIGIN);
  const googleSiteVerification = resolveGoogleSiteVerification(
    process.env.GOOGLE_SITE_VERIFICATION,
  );
  const enPath = path.join(SITE_DIR, "en.json");
  const baseStrings = readFlatLocaleMap(enPath);
  const localeEntries = LOCALES.map((locale) => ({
    locale,
    strings: loadLocaleStrings(baseStrings, locale),
  }));
  for (const name of REQUIRED_ASSETS) {
    const src = path.join(SITE_DIR, name);
    if (!fs.existsSync(src)) {
      throw new Error(`Missing required static asset: site/${name}`);
    }
  }

  const renderedPages = [
    ...localeEntries.map(({ locale, strings }) => ({
      outPath: locale.outPath,
      html: buildLandingPage({
        origin,
        locale,
        t: strings,
        googleSiteVerification: locale.id === "en" ? googleSiteVerification : "",
      }),
    })),
    ...localeEntries.flatMap(({ locale, strings }) =>
      GUIDES.map((guide) => ({
        outPath: pageOutPath(pageRoute(locale, guide.subPath)),
        html: buildGuidePage({ origin, locale, t: strings, guide }),
      })),
    ),
  ];
  const notFoundHtml = buildNotFoundPage({
    origin,
    locale: LOCALES[0],
    t: localeEntries[0].strings,
  });
  const robotsTxt = buildRobotsTxt(origin);
  const sitemapPages = buildSitemapPages(origin);
  const sitemapXml = buildSitemapXml(origin, sitemapPages);
  const sitemapTxt = buildSitemapTxt(sitemapPages);
  const llmsTxt = buildLlmsTxt(origin, localeEntries);

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  copyStaticAssets();

  for (const { outPath, html } of renderedPages) {
    writeFileEnsured(path.join(DIST_DIR, outPath), html);
  }

  writeFileEnsured(path.join(DIST_DIR, "404.html"), notFoundHtml);
  writeFileEnsured(path.join(DIST_DIR, "robots.txt"), robotsTxt);
  writeFileEnsured(path.join(DIST_DIR, "sitemap.xml"), sitemapXml);
  writeFileEnsured(path.join(DIST_DIR, "sitemap.txt"), sitemapTxt);
  writeFileEnsured(path.join(DIST_DIR, "llms.txt"), llmsTxt);

  console.log(`Built GEO Evidence site for ${origin} -> ${path.relative(process.cwd(), DIST_DIR)}`);
}

main();
