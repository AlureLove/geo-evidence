import { parse, type DefaultTreeAdapterMap } from "parse5";
import { extractMediaType, normalizeUrlForComparison } from "../fetcher.js";
import type { CheckResult } from "../types.js";

const EXCLUDED_VISIBLE_TEXT_ELEMENTS = [
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "head",
  "iframe",
  "object",
  "embed",
];

const BLOCK_SPACING_TAGS = new Set([
  "br",
  "p",
  "div",
  "li",
  "tr",
  "td",
  "th",
  "section",
  "article",
  "main",
  "header",
  "footer",
  "nav",
  "aside",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "dt",
  "dd",
  "blockquote",
  "figcaption",
  "address",
]);

const HIDDEN_CONTAINER_TAGS = new Set(["script", "style", "noscript", "template", "head"]);

const BCP47_PATTERN = /^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/;

const ROBOTS_META_NAMES = new Set([
  "robots",
  "googlebot",
  "googlebot-news",
  "oai-searchbot",
  "bingbot",
  "gptbot",
  "chatgpt-user",
  "claudebot",
  "anthropic-ai",
  "perplexitybot",
]);

const PRIMARY_INDEX_AGENTS = new Set(["all", "robots", "googlebot", "oai-searchbot"]);

const PARAMETERIZED_ROBOTS_DIRECTIVES = new Set([
  "unavailable_after",
  "max-snippet",
  "max-image-preview",
  "max-video-preview",
]);

export function stripLeadingHtmlComments(raw: string): string {
  let text = raw.replace(/^\uFEFF/, "").trimStart();
  while (text.startsWith("<!--")) {
    const endIdx = text.indexOf("-->");
    if (endIdx === -1) {
      break;
    }
    text = text.slice(endIdx + 3).trimStart();
  }
  return text;
}

export function looksLikeHtmlDocument(body: string): boolean {
  const stripped = stripLeadingHtmlComments(body);
  return /^<!doctype\s+html\b|^<html(?:\s|>|\/)/i.test(stripped);
}

export function isMainResponseHtml(contentType: string | null, body: string): boolean {
  const mediaType = extractMediaType(contentType);
  if (mediaType === "text/html" || mediaType === "application/xhtml+xml") {
    return true;
  }
  if (mediaType === "") {
    return looksLikeHtmlDocument(body);
  }
  return false;
}

function hasInlineHiddenStyle(style: string | undefined): boolean {
  if (!style) {
    return false;
  }
  return (
    /(?:^|;)\s*display\s*:\s*none\b/i.test(style) ||
    /(?:^|;)\s*visibility\s*:\s*hidden\b/i.test(style)
  );
}

type HtmlTree = DefaultTreeAdapterMap;
type HtmlElement = HtmlTree["element"];
type HtmlParent = HtmlTree["parentNode"];
type HtmlChild = HtmlTree["childNode"];

interface HtmlIndex {
  /** Elements in document order. */
  elements: HtmlElement[];
  byTag: Map<string, HtmlElement[]>;
}

function isElement(node: HtmlTree["node"]): node is HtmlElement {
  return "tagName" in node;
}

function isText(node: HtmlTree["node"]): node is HtmlTree["textNode"] {
  return node.nodeName === "#text";
}

// Template content lives in a separate inert fragment. Only visit document children.
function pushChildren(stack: Array<HtmlChild | string>, parent: HtmlParent): void {
  const children = parent.childNodes;
  for (let i = children.length - 1; i >= 0; i--) {
    const child = children[i];
    if (child !== undefined) {
      stack.push(child);
    }
  }
}

function* descendants(root: HtmlParent): Generator<HtmlChild> {
  const stack: HtmlChild[] = [];
  pushChildren(stack, root);
  for (let node = stack.pop(); node !== undefined; node = stack.pop()) {
    yield node;
    if (isElement(node)) {
      pushChildren(stack, node);
    }
  }
}

function indexDocument(document: HtmlTree["document"]): HtmlIndex {
  const index: HtmlIndex = { elements: [], byTag: new Map() };
  for (const node of descendants(document)) {
    if (!isElement(node)) {
      continue;
    }
    index.elements.push(node);
    const tagged = index.byTag.get(node.tagName);
    if (tagged) {
      tagged.push(node);
    } else {
      index.byTag.set(node.tagName, [node]);
    }
  }
  return index;
}

function elementsByTag(index: HtmlIndex, tagName: string): HtmlElement[] {
  return index.byTag.get(tagName) ?? [];
}

// Matches by local name with the last entry winning: parse5 keeps a namespaced duplicate
// (e.g. xlink:href beside href on SVG) as a separate entry, which Cheerio's tree collapsed.
function attr(element: HtmlElement, name: string): string | undefined {
  let value: string | undefined;
  for (const attribute of element.attrs) {
    if (attribute.name === name) {
      value = attribute.value;
    }
  }
  return value;
}

// Text of all descendant text nodes, including raw text (script/style).
function textContent(root: HtmlElement): string {
  let text = "";
  for (const node of descendants(root)) {
    if (isText(node)) {
      text += node.value;
    }
  }
  return text;
}

function closestMatches(
  element: HtmlElement,
  matches: (candidate: HtmlElement) => boolean
): boolean {
  let current: HtmlParent | null = element;
  while (current !== null && isElement(current)) {
    if (matches(current)) {
      return true;
    }
    current = current.parentNode;
  }
  return false;
}

function isWithinTag(element: HtmlElement, tagNames: string[]): boolean {
  return closestMatches(element, (candidate) => tagNames.includes(candidate.tagName));
}

function hasHiddenMarkup(element: HtmlElement): boolean {
  return attr(element, "hidden") !== undefined || hasInlineHiddenStyle(attr(element, "style"));
}

function isHiddenElement(element: HtmlElement): boolean {
  return closestMatches(
    element,
    (candidate) => HIDDEN_CONTAINER_TAGS.has(candidate.tagName) || hasHiddenMarkup(candidate)
  );
}

function isExcludedFromVisibleText(element: HtmlElement): boolean {
  return EXCLUDED_VISIBLE_TEXT_ELEMENTS.includes(element.tagName) || hasHiddenMarkup(element);
}

function visibleTextContent(root: HtmlElement): string {
  let text = "";
  const stack: Array<HtmlChild | string> = [];
  pushChildren(stack, root);
  for (let item = stack.pop(); item !== undefined; item = stack.pop()) {
    if (typeof item === "string") {
      text += item;
    } else if (isText(item)) {
      text += item.value;
    } else if (isElement(item) && !isExcludedFromVisibleText(item)) {
      // Add a space after block-level elements to prevent adjacent tag text from running together.
      if (BLOCK_SPACING_TAGS.has(item.tagName)) {
        stack.push(" ");
      }
      pushChildren(stack, item);
    }
  }
  return text;
}

function firstImageAlt(root: HtmlElement): string | undefined {
  for (const node of descendants(root)) {
    if (isElement(node) && node.tagName === "img") {
      const alt = (attr(node, "alt") ?? "").trim();
      if (alt.length > 0) {
        return alt;
      }
    }
  }
  return undefined;
}

function parseLinkHeaderCanonicals(linkHeader: string | undefined): string[] {
  if (!linkHeader) {
    return [];
  }
  const results: string[] = [];
  const regex = /<([^>]+)>([^,]*)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(linkHeader)) !== null) {
    const href = match[1]?.trim() ?? "";
    const params = match[2] ?? "";
    if (
      href &&
      /;\s*rel\s*=\s*(?:"[^"]*\bcanonical\b[^"]*"|'[^']*\bcanonical\b[^']*'|canonical(?:\s*;|\s*$))/i.test(
        params
      )
    ) {
      results.push(href);
    }
  }
  return results;
}

interface RobotsDirectiveEntry {
  source: "meta" | "x-robots-tag";
  agent: string;
  directives: string[];
  blocksIndexing: boolean;
}

function parseDirectiveTokens(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((token) => token.trim().toLowerCase())
    .filter((token) => token.length > 0);
}

function parseXRobotsTagHeader(rawHeader: string): RobotsDirectiveEntry[] {
  const byAgent = new Map<string, string[]>();
  let currentAgent = "all";

  for (const segment of rawHeader.split(",")) {
    const trimmed = segment.trim();
    if (!trimmed) {
      continue;
    }

    const colonMatch = /^([a-zA-Z0-9._-]+)\s*:\s*(.*)$/.exec(trimmed);
    let directivePart = trimmed;

    if (colonMatch) {
      const prefix = (colonMatch[1] ?? "").toLowerCase();
      if (!PARAMETERIZED_ROBOTS_DIRECTIVES.has(prefix)) {
        currentAgent = prefix;
        directivePart = (colonMatch[2] ?? "").trim();
      }
    }

    if (!directivePart) {
      continue;
    }

    const existing = byAgent.get(currentAgent) ?? [];
    const lowered = directivePart.toLowerCase();
    const isParameterized = [...PARAMETERIZED_ROBOTS_DIRECTIVES].some((name) =>
      lowered.startsWith(`${name}:`)
    );

    if (isParameterized) {
      existing.push(lowered);
    } else {
      existing.push(...parseDirectiveTokens(directivePart));
    }
    byAgent.set(currentAgent, existing);
  }

  const entries: RobotsDirectiveEntry[] = [];
  for (const [agent, directives] of byAgent.entries()) {
    const uniqueDirectives = [...new Set(directives)];
    const blocksIndexing =
      uniqueDirectives.includes("noindex") || uniqueDirectives.includes("none");
    entries.push({
      source: "x-robots-tag",
      agent,
      directives: uniqueDirectives,
      blocksIndexing,
    });
  }
  return entries;
}

function checkStaticVisibleText(index: HtmlIndex): CheckResult {
  const visibleText = elementsByTag(index, "body")
    .filter((body) => !closestMatches(body, isExcludedFromVisibleText))
    .map(visibleTextContent)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const charCount = visibleText.length;
  const whitespaceTokenCount = charCount === 0 ? 0 : visibleText.split(/\s+/).length;
  const excerpt = charCount > 160 ? `${visibleText.slice(0, 157)}...` : visibleText;

  const emptyAppShellContainers: string[] = [];
  for (const selector of ["#root", "#app", "#__next", "#__nuxt", "[data-reactroot]"]) {
    const container = index.elements.find((el) =>
      selector.startsWith("#")
        ? attr(el, "id") === selector.slice(1)
        : attr(el, "data-reactroot") !== undefined
    );
    if (container && textContent(container).replace(/\s+/g, " ").trim().length === 0) {
      emptyAppShellContainers.push(selector);
    }
  }

  const evidence: Record<string, unknown> = {
    charCount,
    whitespaceTokenCount,
    excludedElements: EXCLUDED_VISIBLE_TEXT_ELEMENTS,
    emptyAppShellContainers,
    excerpt,
  };

  if (charCount === 0) {
    return {
      id: "static-visible-text",
      title: "Static HTML visible text",
      category: "content",
      status: "fail",
      summary:
        "Initial static HTML contains 0 visible characters after excluding scripts, styles, and hidden markup.",
      evidence,
      suggestion:
        "Compare this static HTML response with the browser-rendered view; if core page facts only appear after JavaScript execution, render primary copy in the initial HTML (SSR, SSG, or pre-rendering) so fetchers that do not execute JavaScript can read key content.",
    };
  }

  if (charCount < 250) {
    return {
      id: "static-visible-text",
      title: "Static HTML visible text",
      category: "content",
      status: "warn",
      summary: `Initial static HTML has ${charCount} visible character${charCount === 1 ? "" : "s"} (${whitespaceTokenCount} whitespace-separated token${whitespaceTokenCount === 1 ? "" : "s"}).`,
      evidence,
      suggestion:
        "Compare the static HTML against the browser-rendered view: concise or Japanese/Chinese pages naturally use fewer characters, whereas client-rendered apps may still omit key facts from the initial HTML.",
    };
  }

  return {
    id: "static-visible-text",
    title: "Static HTML visible text",
    category: "content",
    status: "pass",
    summary: `Initial static HTML provides ${charCount} visible characters (${whitespaceTokenCount} whitespace-separated token${whitespaceTokenCount === 1 ? "" : "s"}).`,
    evidence,
    suggestion:
      "Confirm the visible initial HTML covers the main facts users need without relying solely on client-side rendering.",
  };
}

function checkPageTitle(index: HtmlIndex): CheckResult {
  const titles = elementsByTag(index, "title")
    .filter((el) => {
      const parent = el.parentNode;
      return parent !== null && isElement(parent) && parent.tagName === "head";
    })
    .map((el) => textContent(el).replace(/\s+/g, " ").trim());
  const primaryTitle = titles[0] ?? "";
  const length = Array.from(primaryTitle).length;

  const evidence: Record<string, unknown> = {
    count: titles.length,
    title: primaryTitle || null,
    length,
  };

  if (titles.length === 0 || length === 0) {
    return {
      id: "page-title",
      title: "Document <title>",
      category: "metadata",
      status: "fail",
      summary:
        titles.length === 0
          ? "No <title> element found in initial HTML."
          : "Document <title> is empty.",
      evidence,
      suggestion: "Add a unique, descriptive <title> element in <head>.",
    };
  }

  if (titles.length > 1) {
    return {
      id: "page-title",
      title: "Document <title>",
      category: "metadata",
      status: "warn",
      summary: `Multiple <title> elements (${titles.length}) found; primary title is ${length} characters.`,
      evidence: { ...evidence, allTitles: titles.slice(0, 5) },
      suggestion: "Keep a single canonical <title> element in <head>.",
    };
  }

  if (length < 10 || length > 70) {
    return {
      id: "page-title",
      title: "Document <title>",
      category: "metadata",
      status: "info",
      summary: `Document <title> is ${length} characters (outside the 10–70 heuristic, display width varies by language and device).`,
      evidence: { ...evidence, lengthHint: true },
      suggestion:
        "Refine <title> so it clearly identifies the page topic and brand concisely.",
    };
  }

  return {
    id: "page-title",
    title: "Document <title>",
    category: "metadata",
    status: "pass",
    summary: `Document <title> is present (${length} characters).`,
    evidence,
    suggestion: "Keep <title> accurate and aligned with the page's visible heading.",
  };
}

function checkMetaDescription(index: HtmlIndex): CheckResult {
  const descriptions: string[] = [];
  elementsByTag(index, "meta").forEach((el) => {
    const name = (attr(el, "name") ?? "").trim().toLowerCase();
    if (name === "description") {
      descriptions.push((attr(el, "content") ?? "").replace(/\s+/g, " ").trim());
    }
  });

  const primary = descriptions[0] ?? "";
  const length = Array.from(primary).length;
  const evidence: Record<string, unknown> = {
    count: descriptions.length,
    description: primary || null,
    length,
  };

  if (descriptions.length === 0 || length === 0) {
    return {
      id: "meta-description",
      title: "Meta description",
      category: "metadata",
      status: "warn",
      summary:
        descriptions.length === 0
          ? "No <meta name=\"description\"> tag found."
          : "Meta description content is empty.",
      evidence,
      suggestion:
        "Add a concise, factual <meta name=\"description\"> summarizing what this page covers.",
    };
  }

  if (descriptions.length > 1) {
    return {
      id: "meta-description",
      title: "Meta description",
      category: "metadata",
      status: "warn",
      summary: `Multiple meta description tags (${descriptions.length}) found.`,
      evidence,
      suggestion: "Remove duplicate meta description tags and keep one clear summary.",
    };
  }

  if (length < 40 || length > 170) {
    return {
      id: "meta-description",
      title: "Meta description",
      category: "metadata",
      status: "info",
      summary: `Meta description is ${length} characters (outside the 40–170 heuristic, display width varies by language and device).`,
      evidence: { ...evidence, lengthHint: true },
      suggestion:
        "Adjust meta description length so key facts are clear without excessive truncation.",
    };
  }

  return {
    id: "meta-description",
    title: "Meta description",
    category: "metadata",
    status: "pass",
    summary: `Meta description is present (${length} characters).`,
    evidence,
    suggestion: "Keep the meta description consistent with visible page facts.",
  };
}

function checkHeadingH1(index: HtmlIndex): CheckResult {
  const headings: string[] = [];
  let emptyCount = 0;

  elementsByTag(index, "h1").forEach((node) => {
    if (isHiddenElement(node)) {
      return;
    }
    const text = textContent(node).replace(/\s+/g, " ").trim();
    if (text.length === 0) {
      emptyCount++;
    } else {
      headings.push(text);
    }
  });

  const evidence: Record<string, unknown> = {
    nonEmptyCount: headings.length,
    emptyCount,
    headings: headings.slice(0, 5),
  };

  if (headings.length === 0) {
    return {
      id: "heading-h1",
      title: "Primary <h1> heading",
      category: "content",
      status: "fail",
      summary:
        emptyCount > 0
          ? `Found ${emptyCount} empty <h1> element(s) with no visible text.`
          : "No visible <h1> heading found in initial HTML.",
      evidence,
      suggestion:
        "Include a single visible <h1> heading in the initial HTML stating the main subject of the page.",
    };
  }

  if (headings.length > 1) {
    return {
      id: "heading-h1",
      title: "Primary <h1> heading",
      category: "content",
      status: "warn",
      summary: `Found ${headings.length} visible <h1> headings.`,
      evidence,
      suggestion:
        "Prefer one primary <h1> per page and use <h2>-<h6> for secondary sections.",
    };
  }

  return {
    id: "heading-h1",
    title: "Primary <h1> heading",
    category: "content",
    status: "pass",
    summary: `Single visible <h1> heading present.`,
    evidence,
    suggestion: "Ensure the <h1> matches the page's core subject and <title>.",
  };
}

// Follow the HTML spec by using the first <base> element with href as the base for relative URLs (HTTP Link headers still resolve against finalUrl).
function resolveDocumentBaseUrl(index: HtmlIndex, finalUrl: string): string {
  const base = elementsByTag(index, "base").find(
    (el) =>
      attr(el, "href") !== undefined && !isWithinTag(el, ["template", "noscript", "svg"])
  );

  const rawHref = base ? (attr(base, "href") ?? "").trim() : "";
  if (!rawHref) {
    return finalUrl;
  }
  try {
    const resolved = new URL(rawHref, finalUrl);
    if (resolved.protocol === "http:" || resolved.protocol === "https:") {
      return resolved.href;
    }
  } catch {
    // Fall back to the document final URL when <base href> is invalid.
  }
  return finalUrl;
}

function checkCanonicalUrl(
  index: HtmlIndex,
  finalUrl: string,
  documentBaseUrl: string,
  linkHeader: string | undefined
): CheckResult {
  const rawCanonicals: Array<{ source: "html" | "http-link"; href: string }> = [];

  elementsByTag(index, "link").forEach((el) => {
    const relTokens = (attr(el, "rel") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (relTokens.includes("canonical")) {
      rawCanonicals.push({
        source: "html",
        href: (attr(el, "href") ?? "").trim(),
      });
    }
  });

  for (const href of parseLinkHeaderCanonicals(linkHeader)) {
    rawCanonicals.push({ source: "http-link", href });
  }

  if (rawCanonicals.length === 0) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "warn",
      summary: "No canonical URL declared via <link rel=\"canonical\"> or HTTP Link header.",
      evidence: { count: 0, finalUrl },
      suggestion:
        "Declare an absolute self-referencing <link rel=\"canonical\"> on public canonical pages.",
    };
  }

  const invalidCanonicals: string[] = [];
  const relativeCanonicals: string[] = [];
  const resolvedUrls: string[] = [];

  for (const item of rawCanonicals) {
    if (!item.href) {
      invalidCanonicals.push("(empty href)");
      continue;
    }
    const isAbsolute = /^https?:\/\//i.test(item.href);
    if (!isAbsolute) {
      relativeCanonicals.push(item.href);
    }
    const baseForResolution = item.source === "html" ? documentBaseUrl : finalUrl;
    const normalized = normalizeUrlForComparison(item.href, baseForResolution);
    if (!normalized) {
      invalidCanonicals.push(item.href);
    } else {
      resolvedUrls.push(normalized);
    }
  }

  const uniqueResolved = [...new Set(resolvedUrls)];
  const normalizedFinal = normalizeUrlForComparison(finalUrl) ?? finalUrl;
  const primaryResolved = uniqueResolved[0] ?? null;
  const matchesFinalUrl = primaryResolved === normalizedFinal;

  const evidence: Record<string, unknown> = {
    count: rawCanonicals.length,
    declared: rawCanonicals,
    resolvedUrls: uniqueResolved,
    finalUrl: normalizedFinal,
    matchesFinalUrl,
    relativeCount: relativeCanonicals.length,
    invalidValues: invalidCanonicals,
  };

  if (invalidCanonicals.length > 0) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "fail",
      summary: "Canonical declaration contains an empty or invalid URL.",
      evidence,
      suggestion:
        "Fix <link rel=\"canonical\"> to use a valid, absolute HTTP(S) URL.",
    };
  }

  if (uniqueResolved.length > 1) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "fail",
      summary: `Conflicting canonical URLs found (${uniqueResolved.length} distinct targets).`,
      evidence,
      suggestion:
        "Consolidate to a single canonical URL across HTML <link> and HTTP Link headers.",
    };
  }

  if (rawCanonicals.length > 1) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "warn",
      summary: `Duplicate canonical declarations (${rawCanonicals.length}) resolve to the same URL.`,
      evidence,
      suggestion: "Emit a single canonical declaration to avoid template drift.",
    };
  }

  if (relativeCanonicals.length > 0) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "warn",
      summary: `Canonical URL "${rawCanonicals[0]?.href}" is relative rather than absolute.`,
      evidence,
      suggestion: "Use an absolute HTTP(S) URL in <link rel=\"canonical\">.",
    };
  }

  if (!matchesFinalUrl) {
    return {
      id: "canonical-url",
      title: "Canonical URL",
      category: "indexing",
      status: "warn",
      summary: `Canonical URL (${primaryResolved}) differs from final URL (${normalizedFinal}).`,
      evidence,
      suggestion:
        "Verify this cross-URL canonical is intentional (for example, parameterized or duplicate pages) and not pointing a localized page back to another language.",
    };
  }

  return {
    id: "canonical-url",
    title: "Canonical URL",
    category: "indexing",
    status: "pass",
    summary: "Absolute self-referencing canonical URL matches the final URL.",
    evidence,
    suggestion: "Keep canonical URLs aligned with internal links and sitemap entries.",
  };
}

function checkHtmlLang(
  index: HtmlIndex,
  contentLanguageHeader: string | undefined
): CheckResult {
  const htmlElement = elementsByTag(index, "html")[0];
  const rawLang = htmlElement ? attr(htmlElement, "lang") : undefined;
  const lang = rawLang?.trim() ?? "";

  const evidence: Record<string, unknown> = {
    htmlLang: lang || null,
    contentLanguageHeader: contentLanguageHeader ?? null,
  };

  if (!lang) {
    return {
      id: "html-lang",
      title: "Document language (<html lang>)",
      category: "metadata",
      status: "warn",
      summary: "Missing or empty lang attribute on <html>.",
      evidence,
      suggestion:
        "Set a valid BCP 47 language code on <html lang=\"...\"> matching the page's primary language (for example, en, zh-CN, or ja).",
    };
  }

  if (!BCP47_PATTERN.test(lang)) {
    return {
      id: "html-lang",
      title: "Document language (<html lang>)",
      category: "metadata",
      status: "warn",
      summary: `Invalid <html lang> value "${lang}".`,
      evidence,
      suggestion:
        "Use a valid BCP 47 language tag (for example, en, en-US, zh-Hans, or ja).",
    };
  }

  return {
    id: "html-lang",
    title: "Document language (<html lang>)",
    category: "metadata",
    status: "pass",
    summary: `<html lang="${lang}"> is declared.`,
    evidence,
    suggestion:
      "Confirm the declared language tag matches the actual visible copy on the page.",
  };
}

function checkHreflangAlternates(
  index: HtmlIndex,
  finalUrl: string,
  documentBaseUrl: string
): CheckResult {
  const alternates: Array<{
    hreflang: string;
    href: string;
    isAbsolute: boolean;
    validCode: boolean;
    validUrl: boolean;
    resolvedUrl: string | null;
  }> = [];

  elementsByTag(index, "link").forEach((el) => {
    if (attr(el, "hreflang") === undefined) {
      return;
    }
    const relTokens = (attr(el, "rel") ?? "")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (!relTokens.includes("alternate")) {
      return;
    }

    const hreflang = (attr(el, "hreflang") ?? "").trim();
    const href = (attr(el, "href") ?? "").trim();
    const validCode =
      hreflang.toLowerCase() === "x-default" || BCP47_PATTERN.test(hreflang);
    const isAbsolute = /^https?:\/\//i.test(href);
    const resolvedUrl = href ? normalizeUrlForComparison(href, documentBaseUrl) : null;

    alternates.push({
      hreflang,
      href,
      isAbsolute,
      validCode,
      validUrl: resolvedUrl !== null,
      resolvedUrl,
    });
  });

  if (alternates.length === 0) {
    return {
      id: "hreflang-alternates",
      title: "Hreflang alternate links",
      category: "indexing",
      status: "info",
      summary: "No <link rel=\"alternate\" hreflang=\"...\"> declarations found.",
      evidence: {
        count: 0,
        reciprocityChecked: false,
      },
      suggestion:
        "Only add hreflang tags if you publish localized alternate URLs; single-language sites do not require hreflang.",
    };
  }

  const normalizedFinal = normalizeUrlForComparison(finalUrl) ?? finalUrl;
  const seenCodes = new Set<string>();
  const duplicateCodes = new Set<string>();
  const invalidCodes: string[] = [];
  const relativeOrInvalidHrefs: string[] = [];
  let hasSelfReference = false;

  for (const item of alternates) {
    const lowered = item.hreflang.toLowerCase();
    if (seenCodes.has(lowered)) {
      duplicateCodes.add(item.hreflang);
    } else {
      seenCodes.add(lowered);
    }

    if (!item.validCode) {
      invalidCodes.push(item.hreflang || "(empty)");
    }
    if (!item.isAbsolute || !item.validUrl) {
      relativeOrInvalidHrefs.push(item.href || "(empty)");
    }
    if (item.resolvedUrl === normalizedFinal) {
      hasSelfReference = true;
    }
  }

  const issues: string[] = [];
  if (invalidCodes.length > 0) {
    issues.push(`invalid hreflang codes: ${invalidCodes.join(", ")}`);
  }
  if (relativeOrInvalidHrefs.length > 0) {
    issues.push(`non-absolute or invalid hrefs (${relativeOrInvalidHrefs.length})`);
  }
  if (duplicateCodes.size > 0) {
    issues.push(`duplicate hreflang values: ${[...duplicateCodes].join(", ")}`);
  }
  if (!hasSelfReference) {
    issues.push("missing self-referencing hreflang link for the final URL");
  }

  const evidence: Record<string, unknown> = {
    count: alternates.length,
    codes: alternates.map((a) => a.hreflang),
    resolvedUrls: alternates
      .map((a) => a.resolvedUrl)
      .filter((url): url is string => url !== null),
    hasSelfReference,
    duplicateCodes: [...duplicateCodes],
    invalidCodes,
    relativeOrInvalidHrefs: relativeOrInvalidHrefs.slice(0, 5),
    reciprocityChecked: false,
    note: "Alternate URLs were not fetched because this audit does not crawl external or linked pages.",
  };

  if (issues.length > 0) {
    return {
      id: "hreflang-alternates",
      title: "Hreflang alternate links",
      category: "indexing",
      status: "warn",
      summary: `Found ${alternates.length} hreflang link(s) with issues: ${issues.join("; ")}.`,
      evidence,
      suggestion:
        "Use unique valid BCP 47 / x-default codes, absolute HTTP(S) URLs, a self-referencing hreflang entry, and verify reciprocal return links on alternate pages.",
    };
  }

  return {
    id: "hreflang-alternates",
    title: "Hreflang alternate links",
    category: "indexing",
    status: "pass",
    summary: `Found ${alternates.length} valid absolute hreflang link(s) including a self-reference.`,
    evidence,
    suggestion:
      "Separately verify that each linked alternate URL returns a matching reciprocal hreflang entry.",
  };
}

function checkRobotsNoindex(
  index: HtmlIndex,
  xRobotsTagHeader: string | undefined
): CheckResult {
  const entries: RobotsDirectiveEntry[] = [];

  elementsByTag(index, "meta").forEach((el) => {
    const name = (attr(el, "name") ?? "").trim().toLowerCase();
    if (!ROBOTS_META_NAMES.has(name)) {
      return;
    }
    const content = (attr(el, "content") ?? "").trim();
    const directives = parseDirectiveTokens(content);
    const blocksIndexing =
      directives.includes("noindex") || directives.includes("none");
    entries.push({
      source: "meta",
      agent: name === "robots" ? "all" : name,
      directives,
      blocksIndexing,
    });
  });

  if (xRobotsTagHeader) {
    entries.push(...parseXRobotsTagHeader(xRobotsTagHeader));
  }

  const primaryBlockers = entries.filter(
    (entry) => entry.blocksIndexing && PRIMARY_INDEX_AGENTS.has(entry.agent)
  );
  const otherBlockers = entries.filter(
    (entry) => entry.blocksIndexing && !PRIMARY_INDEX_AGENTS.has(entry.agent)
  );

  const evidence: Record<string, unknown> = {
    xRobotsTagHeader: xRobotsTagHeader ?? null,
    directives: entries,
    primaryBlockingSources: primaryBlockers.map((b) => `${b.source}:${b.agent}`),
    otherBlockingSources: otherBlockers.map((b) => `${b.source}:${b.agent}`),
  };

  if (primaryBlockers.length > 0) {
    const sources = primaryBlockers
      .map((b) => `${b.source} (${b.agent})`)
      .join(", ");
    return {
      id: "robots-noindex",
      title: "Noindex directives (meta & X-Robots-Tag)",
      category: "indexing",
      status: "fail",
      summary: `Indexing is restricted by noindex/none via ${sources}.`,
      evidence,
      suggestion:
        "If this page should appear in search results, remove noindex/none from the meta robots tag and X-Robots-Tag header (keep noindex only on staging or private preview URLs).",
    };
  }

  if (otherBlockers.length > 0) {
    const sources = otherBlockers
      .map((b) => `${b.source} (${b.agent})`)
      .join(", ");
    return {
      id: "robots-noindex",
      title: "Noindex directives (meta & X-Robots-Tag)",
      category: "indexing",
      status: "warn",
      summary: `Bot-specific noindex/none directive found via ${sources}.`,
      evidence,
      suggestion:
        "Confirm the bot-specific noindex/none restriction matches your publishing policy.",
    };
  }

  return {
    id: "robots-noindex",
    title: "Noindex directives (meta & X-Robots-Tag)",
    category: "indexing",
    status: "pass",
    summary: "No noindex or none directive found in meta robots tags or X-Robots-Tag header.",
    evidence,
    suggestion:
      "Continue keeping noindex off production public pages while isolating preview environments.",
  };
}

function collectJsonLdTypes(
  node: unknown,
  topLevelTypes: Set<string>,
  allTypes: Set<string>,
  flags: { hasGraph: boolean; hasTopLevelArray: boolean },
  isTopLevel: boolean,
  depth: number
): void {
  if (depth > 32 || node === null || typeof node !== "object") {
    return;
  }

  if (Array.isArray(node)) {
    if (depth === 0) {
      flags.hasTopLevelArray = true;
    }
    for (const item of node) {
      collectJsonLdTypes(item, topLevelTypes, allTypes, flags, isTopLevel, depth + 1);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  const rawType = record["@type"];
  if (typeof rawType === "string" && rawType.trim().length > 0) {
    const clean = rawType.trim();
    allTypes.add(clean);
    if (isTopLevel) {
      topLevelTypes.add(clean);
    }
  } else if (Array.isArray(rawType)) {
    for (const item of rawType) {
      if (typeof item === "string" && item.trim().length > 0) {
        const clean = item.trim();
        allTypes.add(clean);
        if (isTopLevel) {
          topLevelTypes.add(clean);
        }
      }
    }
  }

  if ("@graph" in record && record["@graph"] !== undefined) {
    flags.hasGraph = true;
    collectJsonLdTypes(
      record["@graph"],
      topLevelTypes,
      allTypes,
      flags,
      true,
      depth + 1
    );
  }

  for (const [key, value] of Object.entries(record)) {
    if (key === "@graph" || key === "@type") {
      continue;
    }
    if (value !== null && typeof value === "object") {
      collectJsonLdTypes(value, topLevelTypes, allTypes, flags, false, depth + 1);
    }
  }
}

function checkJsonLd(index: HtmlIndex): CheckResult {
  const blocks: string[] = [];
  elementsByTag(index, "script").forEach((el) => {
    const mediaType = extractMediaType(attr(el, "type") ?? null);
    if (mediaType === "application/ld+json") {
      blocks.push(textContent(el));
    }
  });

  if (blocks.length === 0) {
    return {
      id: "json-ld",
      title: "JSON-LD structured data",
      category: "structured-data",
      status: "info",
      summary: "No <script type=\"application/ld+json\"> blocks found.",
      evidence: {
        blockCount: 0,
        validBlocks: 0,
        invalidBlocks: 0,
        types: [],
        topLevelTypes: [],
        hasGraph: false,
        hasTopLevelArray: false,
      },
      suggestion:
        "Consider adding JSON-LD that reflects visible facts on the page (for example, Organization, Product, SoftwareApplication, or Article); valid markup aids machine parsing but does not guarantee rich results or AI citations.",
    };
  }

  const topLevelTypes = new Set<string>();
  const allTypes = new Set<string>();
  const flags = { hasGraph: false, hasTopLevelArray: false };
  const errors: Array<{ blockIndex: number; message: string }> = [];
  let validBlocks = 0;
  let nonObjectBlocks = 0;

  for (let i = 0; i < blocks.length; i++) {
    const raw = (blocks[i] ?? "").trim();
    if (!raw) {
      errors.push({ blockIndex: i, message: "JSON-LD script block is empty." });
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(raw);
      validBlocks++;
      if (parsed === null || typeof parsed !== "object") {
        nonObjectBlocks++;
      } else {
        collectJsonLdTypes(parsed, topLevelTypes, allTypes, flags, true, 0);
      }
    } catch (err) {
      errors.push({
        blockIndex: i,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const evidence: Record<string, unknown> = {
    blockCount: blocks.length,
    validBlocks,
    invalidBlocks: errors.length,
    nonObjectBlocks,
    types: [...allTypes],
    topLevelTypes: [...topLevelTypes],
    hasGraph: flags.hasGraph,
    hasTopLevelArray: flags.hasTopLevelArray,
    errors,
  };

  if (errors.length > 0) {
    return {
      id: "json-ld",
      title: "JSON-LD structured data",
      category: "structured-data",
      status: "fail",
      summary: `${errors.length} of ${blocks.length} JSON-LD block(s) failed JSON syntax parsing.`,
      evidence,
      suggestion:
        "Fix JSON syntax errors in all <script type=\"application/ld+json\"> blocks and validate that every claim matches visible page content.",
    };
  }

  if (allTypes.size === 0 || nonObjectBlocks > 0) {
    return {
      id: "json-ld",
      title: "JSON-LD structured data",
      category: "structured-data",
      status: "warn",
      summary: `Parsed ${validBlocks} JSON-LD block(s), but no @type declarations were found.`,
      evidence,
      suggestion:
        "Include explicit Schema.org @context and @type declarations describing the visible entity on this page.",
    };
  }

  return {
    id: "json-ld",
    title: "JSON-LD structured data",
    category: "structured-data",
    status: "pass",
    summary: `Parsed ${validBlocks} valid JSON-LD block(s) with ${allTypes.size} @type(s): ${[...allTypes].join(", ")}.`,
    evidence,
    suggestion:
      "Ensure every JSON-LD property is supported by visible page copy; valid JSON-LD does not by itself establish rich-result eligibility or AI citation.",
  };
}

function checkImageAlt(index: HtmlIndex): CheckResult {
  let totalImages = 0;
  let descriptiveAlt = 0;
  let emptyAlt = 0;
  let missingAlt = 0;
  const missingAltSamples: string[] = [];

  elementsByTag(index, "img").forEach((el) => {
    if (isWithinTag(el, ["noscript", "template"])) {
      return;
    }
    totalImages++;
    const altAttr = attr(el, "alt");
    if (altAttr === undefined) {
      missingAlt++;
      if (missingAltSamples.length < 5) {
        missingAltSamples.push((attr(el, "src") ?? "(no src)").trim());
      }
    } else if (altAttr.trim().length === 0) {
      emptyAlt++;
    } else {
      descriptiveAlt++;
    }
  });

  const evidence: Record<string, unknown> = {
    totalImages,
    withDescriptiveAlt: descriptiveAlt,
    withEmptyAlt: emptyAlt,
    missingAlt,
    missingAltSamples,
  };

  if (totalImages === 0) {
    return {
      id: "image-alt",
      title: "Image alt attributes",
      category: "content",
      status: "info",
      summary: "No <img> elements found in static HTML.",
      evidence,
      suggestion:
        "When adding images, supply factual alt text for informative visuals and explicit alt=\"\" for purely decorative graphics.",
    };
  }

  if (missingAlt > 0) {
    return {
      id: "image-alt",
      title: "Image alt attributes",
      category: "content",
      status: "warn",
      summary: `${missingAlt} of ${totalImages} image(s) are missing an alt attribute (${descriptiveAlt} descriptive, ${emptyAlt} explicitly empty alt="").`,
      evidence,
      suggestion:
        "Add concise descriptive alt text to informative images and explicit alt=\"\" to purely decorative images; keep key product facts in visible text as well.",
    };
  }

  return {
    id: "image-alt",
    title: "Image alt attributes",
    category: "content",
    status: "pass",
    summary: `All ${totalImages} image(s) declare an alt attribute (${descriptiveAlt} descriptive, ${emptyAlt} explicitly empty alt="" for decorative use).`,
    evidence,
    suggestion:
      emptyAlt > 0
        ? "Verify that images using empty alt=\"\" are purely decorative and do not hold unstated text facts."
        : "Keep image alt descriptions factual and avoid keyword stuffing.",
  };
}

function checkOpenGraph(index: HtmlIndex): CheckResult {
  const ogTags: Record<string, string> = {};
  const nameAttrOgTags: string[] = [];

  elementsByTag(index, "meta").forEach((el) => {
    const prop = (attr(el, "property") ?? "").trim().toLowerCase();
    if (prop.startsWith("og:")) {
      const content = (attr(el, "content") ?? "").trim();
      if (!(prop in ogTags)) {
        ogTags[prop] = content;
      }
    }
  });

  elementsByTag(index, "meta").forEach((el) => {
    const name = (attr(el, "name") ?? "").trim().toLowerCase();
    if (name.startsWith("og:")) {
      nameAttrOgTags.push(name);
    }
  });

  const requiredCore = ["og:title", "og:description", "og:image", "og:url"];
  const missingCore = requiredCore.filter((key) => {
    const val = ogTags[key];
    return !val || val.length === 0;
  });

  const urlIssues: string[] = [];
  for (const urlKey of ["og:url", "og:image"]) {
    const val = ogTags[urlKey];
    if (val && val.length > 0) {
      if (!/^https?:\/\//i.test(val) || normalizeUrlForComparison(val) === null) {
        urlIssues.push(`${urlKey} is not an absolute HTTP(S) URL`);
      }
    }
  }

  const evidence: Record<string, unknown> = {
    foundTags: ogTags,
    missingCore,
    urlIssues,
    nameAttrOgTags,
  };

  if (missingCore.length > 0 || urlIssues.length > 0) {
    const reasons: string[] = [];
    if (missingCore.length > 0) {
      reasons.push(`missing ${missingCore.join(", ")}`);
    }
    if (urlIssues.length > 0) {
      reasons.push(urlIssues.join("; "));
    }
    if (nameAttrOgTags.length > 0) {
      reasons.push(`found og:* on name instead of property (${nameAttrOgTags.join(", ")})`);
    }
    return {
      id: "open-graph",
      title: "Open Graph metadata",
      category: "metadata",
      status: "warn",
      summary: `Incomplete Open Graph metadata: ${reasons.join("; ")}.`,
      evidence,
      suggestion:
        "Add property=\"og:title\", og:description, og:url, and og:image using absolute HTTP(S) URLs for consistent link previews.",
    };
  }

  return {
    id: "open-graph",
    title: "Open Graph metadata",
    category: "metadata",
    status: "pass",
    summary: `Core Open Graph tags (og:title, og:description, og:url, og:image) are present with absolute URLs.`,
    evidence,
    suggestion:
      "Verify actual link previews in target sharing platforms rather than relying on markup presence alone.",
  };
}

function checkVisibleLinks(
  index: HtmlIndex,
  documentBaseUrl: string,
  finalOrigin: string
): CheckResult {
  let total = 0;
  let internal = 0;
  let external = 0;
  let mailto = 0;
  let tel = 0;
  let hashOnly = 0;
  let javascript = 0;
  let other = 0;
  let emptyLabelCount = 0;
  const mailtoSamples: string[] = [];
  const telSamples: string[] = [];

  elementsByTag(index, "a").forEach((node) => {
    const href = attr(node, "href");
    if (href === undefined || isHiddenElement(node)) {
      return;
    }

    total++;
    const rawHref = href.trim();

    const text = textContent(node).replace(/\s+/g, " ").trim();
    const ariaLabel = (attr(node, "aria-label") ?? "").trim();
    const titleAttr = (attr(node, "title") ?? "").trim();
    const imgAlt = firstImageAlt(node);

    if (!text && !ariaLabel && !titleAttr && !imgAlt) {
      emptyLabelCount++;
    }

    if (!rawHref) {
      other++;
      return;
    }

    if (/^mailto:/i.test(rawHref)) {
      mailto++;
      if (mailtoSamples.length < 5) {
        mailtoSamples.push(rawHref);
      }
      return;
    }

    if (/^tel:/i.test(rawHref)) {
      tel++;
      if (telSamples.length < 5) {
        telSamples.push(rawHref);
      }
      return;
    }

    if (/^javascript:/i.test(rawHref)) {
      javascript++;
      return;
    }

    if (rawHref.startsWith("#")) {
      hashOnly++;
      return;
    }

    try {
      const resolved = new URL(rawHref, documentBaseUrl);
      if (resolved.protocol === "http:" || resolved.protocol === "https:") {
        if (resolved.origin === finalOrigin) {
          internal++;
        } else {
          external++;
        }
      } else {
        other++;
      }
    } catch {
      other++;
    }
  });

  const navigableCount = internal + external + mailto + tel;
  const evidence: Record<string, unknown> = {
    total,
    navigableCount,
    internal,
    external,
    mailto,
    tel,
    hashOnly,
    javascript,
    other,
    emptyLabelCount,
    mailtoSamples,
    telSamples,
  };

  if (navigableCount === 0) {
    return {
      id: "visible-links",
      title: "Visible links (HTTP, tel, mailto)",
      category: "discovery",
      status: "warn",
      summary: `No navigable visible links found in static HTML (${total} total anchor(s), ${javascript} javascript:, ${hashOnly} hash-only).`,
      evidence,
      suggestion:
        "Expose key navigation, documentation, and contact links (<a href>, tel:, mailto:) as standard static HTML anchors rather than JavaScript-only click handlers.",
    };
  }

  return {
    id: "visible-links",
    title: "Visible links (HTTP, tel, mailto)",
    category: "discovery",
    status: "pass",
    summary: `Found ${navigableCount} navigable visible link(s) (${internal} internal, ${external} external, ${mailto} mailto, ${tel} tel).`,
    evidence,
    suggestion:
      emptyLabelCount > 0 || javascript > 0
        ? `Review ${emptyLabelCount} link(s) without accessible labels and ${javascript} javascript: pseudo-link(s).`
        : "Keep key navigation and contact links directly reachable via standard <a href> attributes.",
  };
}

export function analyzeHtmlDocument(
  html: string,
  finalUrl: string,
  finalOrigin: string,
  headers: Record<string, string>
): CheckResult[] {
  const index = indexDocument(parse(html));
  const documentBaseUrl = resolveDocumentBaseUrl(index, finalUrl);

  return [
    checkStaticVisibleText(index),
    checkPageTitle(index),
    checkMetaDescription(index),
    checkHeadingH1(index),
    checkCanonicalUrl(index, finalUrl, documentBaseUrl, headers["link"]),
    checkHtmlLang(index, headers["content-language"]),
    checkHreflangAlternates(index, finalUrl, documentBaseUrl),
    checkRobotsNoindex(index, headers["x-robots-tag"]),
    checkJsonLd(index),
    checkImageAlt(index),
    checkOpenGraph(index),
    checkVisibleLinks(index, documentBaseUrl, finalOrigin),
  ];
}
