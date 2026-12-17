import { renderApiBody } from "./api-guide.mjs";
import { renderAuditBody } from "./audit-guide.mjs";
import { renderCaseBody } from "./case-guide.mjs";

const REPO_URL = "https://github.com/AlureLove/geo-evidence";
const BLOB_URL = `${REPO_URL}/blob/main`;
const REPO_SLUG = "AlureLove/geo-evidence";

const GITHUB_ICON_SVG = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" focusable="false">
  <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.65 3.01 8.59 7.18 9.98.53.1.72-.23.72-.51 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.21-1.16-1.53-1.16-1.53-.95-.65.07-.64.07-.64 1.05.07 1.6 1.08 1.6 1.08.93 1.6 2.45 1.14 3.05.87.09-.68.36-1.14.66-1.4-2.33-.27-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.34.1-2.79 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.79.67.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.32.71.96.71 1.94 0 1.4-.01 2.53-.01 2.88 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5Z"/>
</svg>`;

const ARROW_RIGHT_SVG = `<svg class="guide-arrow" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M3 8h9.5M8.75 3.75L13 8l-4.25 4.25"/>
</svg>`;

const ARROW_LEFT_SVG = `<svg class="guide-arrow-back" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M13 8H3.5M7.25 3.75L3 8l4.25 4.25"/>
</svg>`;

const ARROW_UP_RIGHT_SVG = `<svg class="fact-ext-icon" viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="square" aria-hidden="true" focusable="false">
  <path d="M5 11L11.5 4.5M6.25 4.5h5.25v5.25"/>
</svg>`;

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeRoute(route) {
  const value = typeof route === "string" && route.length > 0 ? route : "/";
  return value.endsWith("/") ? value : `${value}/`;
}

const GUIDE_ORDER = ["api-vs-manual", "page-audit", "visibility-baseline"];

function getGuideDescriptors({ locale, t }) {
  const baseRoute = normalizeRoute(locale.route);
  return {
    "api-vs-manual": {
      slug: "api-vs-manual",
      index: "01",
      href: `${baseRoute}guides/api-vs-manual/`,
      title: t.api_title,
      description: t.api_description,
      renderBody: renderApiBody,
    },
    "page-audit": {
      slug: "page-audit",
      index: "02",
      href: `${baseRoute}guides/page-audit/`,
      title: t.audit_title,
      description: t.audit_description,
      renderBody: renderAuditBody,
    },
    "visibility-baseline": {
      slug: "visibility-baseline",
      index: "03",
      href: `${baseRoute}guides/visibility-baseline/`,
      title: t.case_title,
      description: t.case_description,
      renderBody: renderCaseBody,
    },
  };
}

export function renderFacts({ locale, t }) {
  const enAttr = locale.id === "en" ? "" : ' lang="en"';
  const guides = getGuideDescriptors({ locale, t });
  const guideList = GUIDE_ORDER.map((slug) => guides[slug]);

  const factPairs = [
    {
      index: "01",
      question: t.facts_license_q,
      answer: t.facts_license_a,
      sourcePath: "LICENSE",
      sourceHref: `${BLOB_URL}/LICENSE`,
    },
    {
      index: "02",
      question: t.facts_runtime_q,
      answer: t.facts_runtime_a,
      sourcePath: "package.json",
      sourceHref: `${BLOB_URL}/package.json`,
    },
    {
      index: "03",
      question: t.facts_review_q,
      answer: t.facts_review_a,
      sourcePath: "docs/measurement.md",
      sourceHref: `${BLOB_URL}/docs/measurement.md`,
    },
  ];

  const factItemsHtml = factPairs
    .map(
      (item) => `        <div class="fact-item">
          <dt class="fact-q">
            <span class="fact-index" aria-hidden="true">${item.index}</span>
            <span>${escapeHtml(item.question)}</span>
          </dt>
          <dd class="fact-a">
            <p class="fact-answer">${escapeHtml(item.answer)}</p>
            <a class="doc-link fact-source-link" href="${escapeHtml(item.sourceHref)}">
              <code${enAttr}>${escapeHtml(item.sourcePath)}</code>
              ${ARROW_UP_RIGHT_SVG}
            </a>
          </dd>
        </div>`,
    )
    .join("\n");

  const guideCardsHtml = guideList
    .map(
      (guide) => `        <li>
          <a class="guide-card" href="${escapeHtml(guide.href)}">
            <span class="guide-card-top">
              <span class="guide-card-index" aria-hidden="true">${guide.index}</span>
              ${ARROW_RIGHT_SVG}
            </span>
            <span class="guide-card-title">${escapeHtml(guide.title)}</span>
            <span class="guide-card-desc">${escapeHtml(guide.description)}</span>
          </a>
        </li>`,
    )
    .join("\n");

  return `<section id="facts" class="section facts-section" aria-labelledby="facts-heading">
      <div class="container">
        <div class="facts-head">
          <h2 id="facts-heading" class="facts-title">
            <span class="kicker-dot" aria-hidden="true"></span>
            <span>${escapeHtml(t.facts_title)}</span>
          </h2>
          <a class="facts-repo-link" href="${REPO_URL}">
            ${GITHUB_ICON_SVG}
            <span class="facts-repo-host">${escapeHtml(t.nav_github)}</span>
            <span class="facts-repo-sep" aria-hidden="true">/</span>
            <span class="facts-repo-slug"${enAttr}>${REPO_SLUG}</span>
            ${ARROW_UP_RIGHT_SVG}
          </a>
        </div>

        <dl class="facts-grid">
${factItemsHtml}
        </dl>

        <div id="site-guides" class="facts-guides" style="scroll-margin-block-start: calc(var(--header-height) + 1rem);">
          <h3 id="facts-guides-heading" class="kicker facts-guides-heading">${escapeHtml(t.guides_label)}</h3>
          <ul class="facts-guides-grid" role="list" aria-labelledby="facts-guides-heading">
${guideCardsHtml}
          </ul>
        </div>
      </div>
    </section>`;
}

export function renderGuide({ slug, locale, t }) {
  const guides = getGuideDescriptors({ locale, t });
  const current = guides[slug];
  const currentIndex = GUIDE_ORDER.indexOf(slug);
  if (!current || currentIndex === -1) {
    throw new Error(`Unknown guide slug "${slug}"`);
  }

  const sibling = guides[GUIDE_ORDER[(currentIndex + 1) % GUIDE_ORDER.length]];
  const baseRoute = normalizeRoute(locale.route);
  const enAttr = locale.id === "en" ? "" : ' lang="en"';
  const bodyHtml = String(current.renderBody({ locale, t, escapeHtml }) ?? "").trim();

  return `<article class="guide-page" data-guide-slug="${escapeHtml(current.slug)}">
      <div class="guide-masthead">
        <div class="container">
          <div class="guide-measure">
            <nav class="guide-breadcrumb" aria-label="${escapeHtml(t.guides_label)}">
              <ol class="guide-breadcrumb-list" role="list">
                <li>
                  <a class="guide-breadcrumb-home" href="${escapeHtml(baseRoute)}">
                    ${ARROW_LEFT_SVG}
                    <span>${escapeHtml(t.site_name)}</span>
                  </a>
                </li>
                <li class="guide-breadcrumb-sep" aria-hidden="true">/</li>
                <li class="guide-breadcrumb-group">${escapeHtml(t.guides_label)}</li>
                <li class="guide-breadcrumb-sep" aria-hidden="true">/</li>
                <li>
                  <a class="guide-breadcrumb-current" href="${escapeHtml(current.href)}" aria-current="page">${escapeHtml(current.title)}</a>
                </li>
              </ol>
            </nav>

            <p class="kicker guide-kicker">
              <span class="kicker-dot" aria-hidden="true"></span>
              <span>${escapeHtml(t.guides_label)}</span>
              <span class="guide-kicker-sep" aria-hidden="true">/</span>
              <span class="guide-kicker-num">${current.index}</span>
            </p>

            <h1 class="guide-title">${escapeHtml(current.title)}</h1>
            <p class="guide-lead">${escapeHtml(current.description)}</p>

            <ul class="guide-meta" role="list">
              <li>${escapeHtml(t.hero_meta_runtime)}</li>
              <li>${escapeHtml(t.hero_meta_license)}</li>
              <li>
                <a class="guide-meta-repo" href="${REPO_URL}">
                  ${GITHUB_ICON_SVG}
                  <span${enAttr}>${REPO_SLUG}</span>
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div class="guide-content">
        <div class="container">
          <div class="guide-measure">
            <div class="guide-body">
${bodyHtml}
            </div>
          </div>
        </div>
      </div>

      <div class="guide-footer-section">
        <div class="container">
          <div class="guide-measure">
            <nav class="guide-crosslink" aria-labelledby="guide-sibling-title">
              <div class="guide-sibling-card">
                <div class="guide-sibling-head">
                  <p class="kicker">
                    <span class="kicker-dot" aria-hidden="true"></span>
                    <span>${escapeHtml(t.guides_label)}</span>
                    <span class="guide-kicker-sep" aria-hidden="true">/</span>
                    <span class="guide-kicker-num">${sibling.index}</span>
                  </p>
                  <span class="guide-sibling-arrow" aria-hidden="true">${ARROW_RIGHT_SVG}</span>
                </div>
                <h2 id="guide-sibling-title" class="guide-sibling-title">
                  <a class="guide-sibling-link" href="${escapeHtml(sibling.href)}" aria-describedby="guide-sibling-desc">${escapeHtml(sibling.title)}</a>
                </h2>
                <p id="guide-sibling-desc" class="guide-sibling-desc">${escapeHtml(sibling.description)}</p>
              </div>
            </nav>

            <div class="guide-footer-actions">
              <a class="btn-ghost" href="${escapeHtml(baseRoute)}">
                ${ARROW_LEFT_SVG}
                <span>${escapeHtml(t.not_found_home)}</span>
              </a>
              <a class="btn-ghost" href="${REPO_URL}">
                ${GITHUB_ICON_SVG}
                <span${enAttr}>${REPO_SLUG}</span>
                ${ARROW_UP_RIGHT_SVG}
              </a>
            </div>
          </div>
        </div>
      </div>
    </article>`;
}
