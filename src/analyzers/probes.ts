import { XMLParser, XMLValidator } from "fast-xml-parser";
import robotsParser from "robots-parser";
import { extractMediaType, normalizeUrlForComparison } from "../fetcher.js";
import type { CheckResult, HttpFetchResult, ProbeSummary } from "../types.js";
import { looksLikeHtmlDocument } from "./html.js";

type RobotsParserFactory = typeof robotsParser;

// Handle Node ESM and CommonJS default export interop differences.
const createRobotsParser: RobotsParserFactory =
  typeof robotsParser === "function"
    ? robotsParser
    : (robotsParser as unknown as { default: RobotsParserFactory }).default;

export interface RawProbeOutcome {
  url: string;
  response: HttpFetchResult | null;
  error: string | null;
}

export interface ProbesAnalysisResult {
  probes: {
    robots: ProbeSummary;
    sitemap: ProbeSummary;
    llms: ProbeSummary;
  };
  checks: CheckResult[];
}

export function isHtmlFallbackResponse(
  contentType: string | null,
  body: string
): boolean {
  const mediaType = extractMediaType(contentType);
  if (mediaType === "text/html" || mediaType === "application/xhtml+xml") {
    return true;
  }
  return looksLikeHtmlDocument(body);
}

function toArray<T>(value: T | T[] | undefined | null): T[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

const ROBOTS_ALLOWED_MEDIA_TYPES = new Set(["", "text/plain"]);
const LLMS_ALLOWED_MEDIA_TYPES = new Set([
  "",
  "text/plain",
  "text/markdown",
  "text/x-markdown",
]);

const XML_STANDARD_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
};

function isValidXmlCodePoint(codePoint: number): boolean {
  return (
    codePoint === 0x09 ||
    codePoint === 0x0a ||
    codePoint === 0x0d ||
    (codePoint >= 0x20 && codePoint <= 0xd7ff) ||
    (codePoint >= 0xe000 && codePoint <= 0xfffd) ||
    (codePoint >= 0x10000 && codePoint <= 0x10ffff)
  );
}

// Decode standard XML predefined entities and valid numeric character references in a single pass, never enabling custom or external entity expansion.
export function decodeStandardXmlReferences(value: string): string {
  return value.replace(
    /&(?:#(\d+)|#x([0-9a-fA-F]+)|(amp|lt|gt|quot|apos));/g,
    (
      match: string,
      dec: string | undefined,
      hex: string | undefined,
      named: string | undefined
    ) => {
      if (named !== undefined) {
        return XML_STANDARD_ENTITIES[named] ?? match;
      }
      const codePoint =
        dec !== undefined
          ? Number.parseInt(dec, 10)
          : hex !== undefined
            ? Number.parseInt(hex, 16)
            : Number.NaN;
      if (!Number.isFinite(codePoint) || !isValidXmlCodePoint(codePoint)) {
        return match;
      }
      return String.fromCodePoint(codePoint);
    }
  );
}

function isJsonPayload(trimmed: string): boolean {
  if (
    !(trimmed.startsWith("{") && trimmed.endsWith("}")) &&
    !(trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    return false;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed !== null && typeof parsed === "object";
  } catch {
    return false;
  }
}

function looksLikeXmlPayload(trimmed: string): boolean {
  if (/^<\?xml\b/i.test(trimmed)) {
    return true;
  }
  return /^<[a-zA-Z][\w:-]*(?:\s[^>]*)?>[\s\S]*<\/[a-zA-Z][\w:-]*>$/.test(trimmed);
}

interface RobotsFormatInspection {
  valid: boolean;
  reason: string | null;
  isEmptyOrCommentOnly: boolean;
  bodyWithoutBom: string;
}

function inspectRobotsFormat(
  contentType: string | null,
  body: string
): RobotsFormatInspection {
  const mediaType = extractMediaType(contentType);
  const bodyWithoutBom = body.replace(/^\uFEFF/, "");

  if (!ROBOTS_ALLOWED_MEDIA_TYPES.has(mediaType)) {
    return {
      valid: false,
      reason: `Unexpected Content-Type "${mediaType}" for /robots.txt (expected text/plain)`,
      isEmptyOrCommentOnly: false,
      bodyWithoutBom,
    };
  }

  const trimmed = bodyWithoutBom.trim();
  if (trimmed.length === 0) {
    return {
      valid: true,
      reason: null,
      isEmptyOrCommentOnly: true,
      bodyWithoutBom,
    };
  }

  if (isJsonPayload(trimmed)) {
    return {
      valid: false,
      reason: "Response body is JSON rather than plain-text robots.txt directives",
      isEmptyOrCommentOnly: false,
      bodyWithoutBom,
    };
  }

  if (looksLikeXmlPayload(trimmed)) {
    return {
      valid: false,
      reason: "Response body is XML rather than plain-text robots.txt directives",
      isEmptyOrCommentOnly: false,
      bodyWithoutBom,
    };
  }

  const nonCommentLines: string[] = [];
  let hasRecognizedTopLevelDirective = false;

  for (const rawLine of bodyWithoutBom.split(/\r?\n/)) {
    const hashIdx = rawLine.indexOf("#");
    const withoutComment = (hashIdx >= 0 ? rawLine.slice(0, hashIdx) : rawLine).trim();
    if (!withoutComment) {
      continue;
    }
    nonCommentLines.push(withoutComment);
    if (/^(?:user-agent|sitemap)\s*:\s*\S/i.test(withoutComment)) {
      hasRecognizedTopLevelDirective = true;
    }
  }

  if (nonCommentLines.length === 0) {
    return {
      valid: true,
      reason: null,
      isEmptyOrCommentOnly: true,
      bodyWithoutBom,
    };
  }

  if (!hasRecognizedTopLevelDirective) {
    return {
      valid: false,
      reason:
        "Response body contains unrecognized non-comment text without User-agent or Sitemap directives",
      isEmptyOrCommentOnly: false,
      bodyWithoutBom,
    };
  }

  return {
    valid: true,
    reason: null,
    isEmptyOrCommentOnly: false,
    bodyWithoutBom,
  };
}

interface LlmsFormatInspection {
  valid: boolean;
  reason: string | null;
  trimmed: string;
  lines: string[];
  headingLine: string | null;
  markdownLinkMatches: string[];
}

function inspectLlmsFormat(
  contentType: string | null,
  body: string
): LlmsFormatInspection {
  const mediaType = extractMediaType(contentType);
  const trimmed = body.replace(/^\uFEFF/, "").trim();
  const lines = trimmed.length > 0 ? trimmed.split(/\r?\n/) : [];
  const headingLine = lines.find((line) => /^#\s+\S/.test(line.trim())) ?? null;
  const markdownLinkMatches =
    trimmed.match(/\[[^\]]+\]\(https?:\/\/[^)\s]+\)/g) ?? [];

  if (!LLMS_ALLOWED_MEDIA_TYPES.has(mediaType)) {
    return {
      valid: false,
      reason: `Unexpected Content-Type "${mediaType}" for /llms.txt (expected text/plain or text/markdown)`,
      trimmed,
      lines,
      headingLine,
      markdownLinkMatches,
    };
  }

  if (trimmed.length === 0) {
    return {
      valid: false,
      reason: "Empty body",
      trimmed,
      lines,
      headingLine,
      markdownLinkMatches,
    };
  }

  if (isJsonPayload(trimmed)) {
    return {
      valid: false,
      reason: "Response body is JSON rather than plain text or Markdown",
      trimmed,
      lines,
      headingLine,
      markdownLinkMatches,
    };
  }

  if (looksLikeXmlPayload(trimmed)) {
    return {
      valid: false,
      reason: "Response body is XML rather than plain text or Markdown",
      trimmed,
      lines,
      headingLine,
      markdownLinkMatches,
    };
  }

  const hasAtxHeading = lines.some((line) => /^#{1,6}\s+\S/.test(line.trim()));
  const hasSetextHeading = /^\S[^\r\n]*\r?\n(?:={3,}|-{3,})\s*$/m.test(trimmed);
  const hasAnyMarkdownLink = /\[[^\]]+\]\((?:https?:\/\/|\/|\.\.?\/)[^)\s]+\)/.test(
    trimmed
  );
  if (!hasAtxHeading && !hasSetextHeading && !hasAnyMarkdownLink) {
    return {
      valid: false,
      reason:
        "Response body is unrecognized plain text without Markdown headings or links",
      trimmed,
      lines,
      headingLine,
      markdownLinkMatches,
    };
  }

  return {
    valid: true,
    reason: null,
    trimmed,
    lines,
    headingLine,
    markdownLinkMatches,
  };
}

function extractLocText(node: unknown): string | null {
  if (typeof node === "string") {
    const decoded = decodeStandardXmlReferences(node).trim();
    return decoded.length > 0 ? decoded : null;
  }
  if (node !== null && typeof node === "object" && "#text" in node) {
    const text = (node as Record<string, unknown>)["#text"];
    if (typeof text === "string") {
      const decoded = decodeStandardXmlReferences(text).trim();
      return decoded.length > 0 ? decoded : null;
    }
  }
  return null;
}

function analyzeRobotsProbe(
  outcome: RawProbeOutcome,
  finalUrl: string
): {
  summary: ProbeSummary;
  robotsCheck: CheckResult;
  crawlerCheck: CheckResult;
  declaredSitemaps: string[];
} {
  if (!outcome.response) {
    const summary: ProbeSummary = {
      kind: "robots",
      url: outcome.url,
      finalUrl: null,
      status: null,
      contentType: null,
      classification: "fetch-error",
      bytesRead: 0,
      error: outcome.error ?? "Unknown fetch error",
    };

    const robotsCheck: CheckResult = {
      id: "robots-txt",
      title: "Origin /robots.txt",
      category: "crawlability",
      status: "warn",
      summary: `Failed to fetch ${outcome.url}: ${summary.error}.`,
      evidence: {
        url: outcome.url,
        classification: summary.classification,
        error: summary.error,
      },
      suggestion:
        "Check origin reachability and timeouts for /robots.txt; unreachable robots.txt can cause crawlers to defer crawling.",
    };

    const crawlerCheck: CheckResult = {
      id: "crawler-access",
      title: "Crawler access (Googlebot & OAI-SearchBot)",
      category: "crawlability",
      status: "warn",
      summary:
        "Could not evaluate Googlebot or OAI-SearchBot rules because /robots.txt could not be fetched.",
      evidence: {
        targetUrl: finalUrl,
        robotsUrl: outcome.url,
        googlebot: { allowed: null, status: "unknown" },
        oaiSearchBot: { allowed: null, status: "unknown" },
        error: summary.error,
      },
      suggestion:
        "Restore reliable responses for /robots.txt (200 text/plain or intentional 404) and re-run the check.",
    };

    return { summary, robotsCheck, crawlerCheck, declaredSitemaps: [] };
  }

  const res = outcome.response;

  if (res.status === 404 || res.status === 410) {
    const summary: ProbeSummary = {
      kind: "robots",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "not-found",
      bytesRead: res.bytesRead,
      error: null,
    };

    const robotsCheck: CheckResult = {
      id: "robots-txt",
      title: "Origin /robots.txt",
      category: "crawlability",
      status: "info",
      summary: `/robots.txt returned HTTP ${res.status}; missing robots.txt does not automatically block crawling.`,
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        classification: summary.classification,
      },
      suggestion:
        "No urgent fix is required for access, as 404 is treated as no crawl restrictions; add /robots.txt if you need explicit crawler rules or Sitemap declarations.",
    };

    const crawlerCheck: CheckResult = {
      id: "crawler-access",
      title: "Crawler access (Googlebot & OAI-SearchBot)",
      category: "crawlability",
      status: "pass",
      summary: `No robots.txt crawl block applies to Googlebot or OAI-SearchBot for the target path (HTTP ${res.status} imposes no automatic blocking).`,
      evidence: {
        targetUrl: finalUrl,
        robotsUrl: outcome.url,
        robotsStatus: res.status,
        googlebot: {
          allowed: true,
          reason: `robots.txt returned HTTP ${res.status} (treated as no crawl restriction)`,
        },
        oaiSearchBot: {
          allowed: true,
          reason: `robots.txt returned HTTP ${res.status} (treated as no crawl restriction)`,
        },
      },
      suggestion:
        "If you want explicit crawler controls, publish a text/plain /robots.txt keeping search access separate from model-training preferences.",
    };

    return { summary, robotsCheck, crawlerCheck, declaredSitemaps: [] };
  }

  if (res.status < 200 || res.status >= 300) {
    const summary: ProbeSummary = {
      kind: "robots",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "http-error",
      bytesRead: res.bytesRead,
      error: `HTTP ${res.status}`,
    };

    const robotsCheck: CheckResult = {
      id: "robots-txt",
      title: "Origin /robots.txt",
      category: "crawlability",
      status: "warn",
      summary: `/robots.txt returned HTTP ${res.status}.`,
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        classification: summary.classification,
      },
      suggestion:
        res.status === 429 || res.status >= 500
          ? "Fix 429/5xx errors on /robots.txt; server errors can cause search crawlers to temporarily pause crawling."
          : "Serve a text/plain 200 /robots.txt or a clean 404 if no crawl rules are needed.",
    };

    const crawlerCheck: CheckResult = {
      id: "crawler-access",
      title: "Crawler access (Googlebot & OAI-SearchBot)",
      category: "crawlability",
      status: "warn",
      summary: `Cannot reliably evaluate Googlebot or OAI-SearchBot permissions because /robots.txt returned HTTP ${res.status}.`,
      evidence: {
        targetUrl: finalUrl,
        robotsUrl: outcome.url,
        robotsStatus: res.status,
        googlebot: { allowed: null, status: "unknown" },
        oaiSearchBot: { allowed: null, status: "unknown" },
      },
      suggestion:
        "Resolve the non-2xx /robots.txt response and verify Googlebot and OAI-SearchBot access.",
    };

    return { summary, robotsCheck, crawlerCheck, declaredSitemaps: [] };
  }

  if (isHtmlFallbackResponse(res.contentType, res.body)) {
    const summary: ProbeSummary = {
      kind: "robots",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "html-fallback",
      bytesRead: res.bytesRead,
      error: null,
    };

    const robotsCheck: CheckResult = {
      id: "robots-txt",
      title: "Origin /robots.txt",
      category: "crawlability",
      status: "warn",
      summary:
        "/robots.txt returned HTTP 200 with HTML content instead of plain-text robots directives (likely an SPA or router fallback).",
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        classification: summary.classification,
        bytesRead: res.bytesRead,
      },
      suggestion:
        "Configure your server or router so /robots.txt serves a real text/plain robots file (or returns HTTP 404 if unused) instead of an HTML fallback page.",
    };

    const crawlerCheck: CheckResult = {
      id: "crawler-access",
      title: "Crawler access (Googlebot & OAI-SearchBot)",
      category: "crawlability",
      status: "warn",
      summary:
        "Skipped rule evaluation for Googlebot and OAI-SearchBot because /robots.txt returned an HTML 200 fallback.",
      evidence: {
        targetUrl: finalUrl,
        robotsUrl: outcome.url,
        classification: summary.classification,
        googlebot: { allowed: null, status: "indeterminate" },
        oaiSearchBot: { allowed: null, status: "indeterminate" },
      },
      suggestion:
        "Serve a valid text/plain /robots.txt so crawler permissions can be evaluated unambiguously.",
    };

    return { summary, robotsCheck, crawlerCheck, declaredSitemaps: [] };
  }

  const robotsFormat = inspectRobotsFormat(res.contentType, res.body);
  if (!robotsFormat.valid) {
    const invalidReason = robotsFormat.reason ?? "Invalid /robots.txt format";
    const summary: ProbeSummary = {
      kind: "robots",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: invalidReason,
    };

    const robotsCheck: CheckResult = {
      id: "robots-txt",
      title: "Origin /robots.txt",
      category: "crawlability",
      status: "warn",
      summary: `/robots.txt returned HTTP ${res.status} with an invalid robots.txt format (${invalidReason}).`,
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        classification: summary.classification,
        bytesRead: res.bytesRead,
        reason: invalidReason,
      },
      suggestion:
        "Serve a plain-text /robots.txt with standard directives (or return HTTP 404 if no crawl rules are needed) instead of JSON or error text.",
    };

    const crawlerCheck: CheckResult = {
      id: "crawler-access",
      title: "Crawler access (Googlebot & OAI-SearchBot)",
      category: "crawlability",
      status: "warn",
      summary:
        "Skipped rule evaluation for Googlebot and OAI-SearchBot because /robots.txt returned an invalid format (crawler access is indeterminate).",
      evidence: {
        targetUrl: finalUrl,
        robotsUrl: outcome.url,
        classification: summary.classification,
        reason: invalidReason,
        googlebot: { allowed: null, status: "indeterminate" },
        oaiSearchBot: { allowed: null, status: "indeterminate" },
      },
      suggestion:
        "Serve a plain-text /robots.txt (or an intentional HTTP 404) so crawler permissions can be evaluated unambiguously.",
    };

    return { summary, robotsCheck, crawlerCheck, declaredSitemaps: [] };
  }

  // Build the parser with the requested target origin robots URL so a robots.txt redirect does not mismatch the targetUrl origin.
  const robot = createRobotsParser(outcome.url, robotsFormat.bodyWithoutBom);
  const googlebotAllowed = robot.isAllowed(finalUrl, "Googlebot") !== false;
  const googlebotLine = robot.getMatchingLineNumber(finalUrl, "Googlebot");
  const oaiAllowed = robot.isAllowed(finalUrl, "OAI-SearchBot") !== false;
  const oaiLine = robot.getMatchingLineNumber(finalUrl, "OAI-SearchBot");
  const declaredSitemaps = robot.getSitemaps();

  const summary: ProbeSummary = {
    kind: "robots",
    url: outcome.url,
    finalUrl: res.finalUrl,
    status: res.status,
    contentType: res.contentType,
    classification: "valid",
    bytesRead: res.bytesRead,
    error: null,
  };

  const robotsCheck: CheckResult = {
    id: "robots-txt",
    title: "Origin /robots.txt",
    category: "crawlability",
    status: "pass",
    summary: robotsFormat.isEmptyOrCommentOnly
      ? `Plain-text /robots.txt retrieved (${res.bytesRead} bytes, empty or comment-only; no crawl rules or sitemaps declared).`
      : `Plain-text /robots.txt retrieved (${res.bytesRead} bytes, ${declaredSitemaps.length} declared sitemap(s)); parsed recognized directives.`,
    evidence: {
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: summary.classification,
      bytesRead: res.bytesRead,
      declaredSitemaps,
    },
    suggestion:
      "Keep /robots.txt rules aligned with public vs private routes and maintain separate policies for search vs training crawlers.",
  };

  const blockedBots: string[] = [];
  if (!googlebotAllowed) {
    blockedBots.push("Googlebot");
  }
  if (!oaiAllowed) {
    blockedBots.push("OAI-SearchBot");
  }

  const crawlerEvidence: Record<string, unknown> = {
    targetUrl: finalUrl,
    robotsUrl: outcome.url,
    googlebot: {
      allowed: googlebotAllowed,
      matchingLine: googlebotLine > 0 ? googlebotLine : null,
    },
    oaiSearchBot: {
      allowed: oaiAllowed,
      matchingLine: oaiLine > 0 ? oaiLine : null,
    },
  };

  const crawlerCheck: CheckResult =
    blockedBots.length > 0
      ? {
          id: "crawler-access",
          title: "Crawler access (Googlebot & OAI-SearchBot)",
          category: "crawlability",
          status: "fail",
          summary: `${blockedBots.join(" and ")} disallowed for target path by /robots.txt.`,
          evidence: crawlerEvidence,
          suggestion:
            "Review Disallow rules affecting Googlebot or OAI-SearchBot if this page is intended for search discovery; note that search crawlers are separate from model-training bots (such as GPTBot) and Allow does not override noindex.",
        }
      : {
          id: "crawler-access",
          title: "Crawler access (Googlebot & OAI-SearchBot)",
          category: "crawlability",
          status: "pass",
          summary:
            "Target path is allowed for both Googlebot and OAI-SearchBot under /robots.txt rules.",
          evidence: crawlerEvidence,
          suggestion:
            "Remember that robots.txt permission alone does not guarantee crawling, indexing, or AI citations.",
        };

  return { summary, robotsCheck, crawlerCheck, declaredSitemaps };
}

function analyzeSitemapProbe(
  outcome: RawProbeOutcome,
  finalUrl: string,
  declaredSitemaps: string[]
): { summary: ProbeSummary; check: CheckResult } {
  if (!outcome.response) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: null,
      status: null,
      contentType: null,
      classification: "fetch-error",
      bytesRead: 0,
      error: outcome.error ?? "Unknown fetch error",
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "warn",
        summary: `Failed to fetch ${outcome.url}: ${summary.error}.`,
        evidence: {
          url: outcome.url,
          classification: summary.classification,
          error: summary.error,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Check server availability for /sitemap.xml or verify the sitemap location declared in /robots.txt.",
      },
    };
  }

  const res = outcome.response;

  if (res.status === 404 || res.status === 410) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "not-found",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "info",
        summary:
          declaredSitemaps.length > 0
            ? `/sitemap.xml returned HTTP ${res.status}; robots.txt declares ${declaredSitemaps.length} sitemap URL(s).`
            : `/sitemap.xml returned HTTP ${res.status}.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          declaredSitemaps.length > 0
            ? "Confirm the sitemap URL(s) declared in /robots.txt return valid XML and list only canonical public URLs."
            : "Publish an XML sitemap listing canonical public URLs (and reference it in /robots.txt) if you want clearer URL discovery.",
      },
    };
  }

  if (res.status < 200 || res.status >= 300) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "http-error",
      bytesRead: res.bytesRead,
      error: `HTTP ${res.status}`,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "warn",
        summary: `/sitemap.xml returned HTTP ${res.status}.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Fix the error response on /sitemap.xml or serve a clean 404 if the sitemap is hosted at another path declared in /robots.txt.",
      },
    };
  }

  if (isHtmlFallbackResponse(res.contentType, res.body)) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "html-fallback",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "warn",
        summary:
          "/sitemap.xml returned HTTP 200 with HTML content instead of XML (likely an SPA or router fallback).",
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          bytesRead: res.bytesRead,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Serve a real application/xml sitemap at /sitemap.xml or return HTTP 404 instead of an HTML catch-all page.",
      },
    };
  }

  const trimmedBody = res.body.replace(/^\uFEFF/, "").trim();
  if (trimmedBody.length === 0) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: "Empty sitemap body",
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "fail",
        summary: "/sitemap.xml returned HTTP 200 with an empty body instead of valid XML.",
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Serve a valid XML <urlset> or <sitemapindex> at /sitemap.xml or return HTTP 404.",
      },
    };
  }

  let validation: ReturnType<typeof XMLValidator.validate>;
  try {
    validation = XMLValidator.validate(trimmedBody);
  } catch (err) {
    const validationMessage = err instanceof Error ? err.message : String(err);
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: validationMessage,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "fail",
        summary: `/sitemap.xml failed XML validation: ${validationMessage}.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          parseError: validationMessage,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Fix the XML syntax errors in /sitemap.xml so parsers can read <urlset> or <sitemapindex> cleanly.",
      },
    };
  }

  if (validation !== true) {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: validation.err.msg,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "fail",
        summary: `/sitemap.xml is not well-formed XML (line ${validation.err.line}, col ${validation.err.col}: ${validation.err.msg}).`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          xmlError: validation.err,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Fix the XML syntax errors in /sitemap.xml so parsers can read <urlset> or <sitemapindex> cleanly.",
      },
    };
  }

  let parsed: Record<string, unknown>;
  try {
    // Disable entity expansion to prevent entity amplification attacks from untrusted XML, and safely decode standard XML references separately when extracting <loc>.
    const parser = new XMLParser({
      ignoreAttributes: false,
      removeNSPrefix: true,
      processEntities: false,
      parseTagValue: false,
    });
    const rawParsed: unknown = parser.parse(trimmedBody);
    if (rawParsed === null || typeof rawParsed !== "object") {
      throw new Error("Parsed XML did not produce an element tree");
    }
    parsed = rawParsed as Record<string, unknown>;
  } catch (err) {
    const parseMessage = err instanceof Error ? err.message : String(err);
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: parseMessage,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "fail",
        summary: `/sitemap.xml failed XML parsing: ${parseMessage}.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          parseError: parseMessage,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion:
          "Fix the XML syntax or unsafe DOCTYPE/nesting structure in /sitemap.xml so parsers can read <urlset> or <sitemapindex> cleanly.",
      },
    };
  }
  const rootKeys = Object.keys(parsed).filter(
    (key) => !key.startsWith("?") && !key.startsWith("#")
  );
  const rootElement = rootKeys[0] ?? null;

  if (rootElement && rootElement.toLowerCase() === "html") {
    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "html-fallback",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "warn",
        summary:
          "/sitemap.xml returned HTTP 200 with an XHTML/HTML root element instead of a sitemap XML document.",
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          rootElement,
          classification: summary.classification,
        },
        suggestion:
          "Configure /sitemap.xml to serve a valid <urlset> or <sitemapindex> XML document or return 404.",
      },
    };
  }

  if (rootElement === "urlset") {
    const urlset = parsed["urlset"];
    const rawUrls =
      urlset !== null && typeof urlset === "object"
        ? toArray((urlset as Record<string, unknown>)["url"])
        : [];

    const locs: string[] = [];
    for (const entry of rawUrls) {
      if (entry !== null && typeof entry === "object") {
        const loc = extractLocText((entry as Record<string, unknown>)["loc"]);
        if (loc) {
          locs.push(loc);
        }
      }
    }

    const normalizedTarget = normalizeUrlForComparison(finalUrl) ?? finalUrl;
    const includesTargetUrl = locs.some(
      (loc) => normalizeUrlForComparison(loc) === normalizedTarget
    );

    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "valid",
      bytesRead: res.bytesRead,
      error: null,
    };

    if (locs.length === 0) {
      return {
        summary,
        check: {
          id: "sitemap-xml",
          title: "Origin /sitemap.xml",
          category: "discovery",
          status: "warn",
          summary: "Well-formed XML <urlset> found at /sitemap.xml, but it contains 0 <loc> entries.",
          evidence: {
            url: outcome.url,
            finalUrl: res.finalUrl,
            status: res.status,
            contentType: res.contentType,
            sitemapType: "urlset",
            urlCount: 0,
            includesTargetUrl: false,
          },
          suggestion:
            "Populate /sitemap.xml with canonical public URLs that should be discovered.",
        },
      };
    }

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: "pass",
        summary: `Well-formed XML <urlset> sitemap found with ${locs.length} URL(s) (target URL ${includesTargetUrl ? "listed" : "not listed"}).`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          sitemapType: "urlset",
          urlCount: locs.length,
          includesTargetUrl,
          robotsDeclaredSitemaps: declaredSitemaps,
        },
        suggestion: includesTargetUrl
          ? "Keep sitemap URLs canonical and updated with accurate lastmod values."
          : "Verify whether the audited target URL should be included in /sitemap.xml (or in a separate child sitemap).",
      },
    };
  }

  if (rootElement === "sitemapindex") {
    const indexObj = parsed["sitemapindex"];
    const rawSitemaps =
      indexObj !== null && typeof indexObj === "object"
        ? toArray((indexObj as Record<string, unknown>)["sitemap"])
        : [];

    const childLocs: string[] = [];
    for (const entry of rawSitemaps) {
      if (entry !== null && typeof entry === "object") {
        const loc = extractLocText((entry as Record<string, unknown>)["loc"]);
        if (loc) {
          childLocs.push(loc);
        }
      }
    }

    const summary: ProbeSummary = {
      kind: "sitemap",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "valid",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "sitemap-xml",
        title: "Origin /sitemap.xml",
        category: "discovery",
        status: childLocs.length > 0 ? "pass" : "warn",
        summary:
          childLocs.length > 0
            ? `Well-formed XML <sitemapindex> found referencing ${childLocs.length} child sitemap(s) (child sitemaps not crawled).`
            : "Well-formed XML <sitemapindex> found, but it references 0 child sitemaps.",
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          sitemapType: "sitemapindex",
          childSitemapCount: childLocs.length,
          childSitemapSamples: childLocs.slice(0, 5),
          childSitemapsFetched: false,
        },
        suggestion:
          childLocs.length > 0
            ? "Separately verify child sitemaps return valid XML and list canonical URLs."
            : "Add child <sitemap><loc>...</loc></sitemap> entries to /sitemap.xml.",
      },
    };
  }

  const summary: ProbeSummary = {
    kind: "sitemap",
    url: outcome.url,
    finalUrl: res.finalUrl,
    status: res.status,
    contentType: res.contentType,
    classification: "invalid-format",
    bytesRead: res.bytesRead,
    error: `Unexpected root element: ${rootElement ?? "(none)"}`,
  };

  return {
    summary,
    check: {
      id: "sitemap-xml",
      title: "Origin /sitemap.xml",
      category: "discovery",
      status: "warn",
      summary: `/sitemap.xml is well-formed XML, but its root element <${rootElement ?? "unknown"}> is neither <urlset> nor <sitemapindex>.`,
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        rootElement,
        classification: summary.classification,
      },
      suggestion:
        "Use a standard Sitemaps protocol <urlset> or <sitemapindex> root element for /sitemap.xml.",
    },
  };
}

function analyzeLlmsProbe(outcome: RawProbeOutcome): {
  summary: ProbeSummary;
  check: CheckResult;
} {
  if (!outcome.response) {
    const summary: ProbeSummary = {
      kind: "llms",
      url: outcome.url,
      finalUrl: null,
      status: null,
      contentType: null,
      classification: "fetch-error",
      bytesRead: 0,
      error: outcome.error ?? "Unknown fetch error",
    };

    return {
      summary,
      check: {
        id: "llms-txt",
        title: "Optional /llms.txt",
        category: "discovery",
        status: "info",
        summary: `Optional /llms.txt probe did not succeed (${summary.error}); missing or unreachable llms.txt is informational.`,
        evidence: {
          url: outcome.url,
          classification: summary.classification,
          error: summary.error,
        },
        suggestion:
          "No action is required unless you intentionally maintain an llms.txt documentation index.",
      },
    };
  }

  const res = outcome.response;

  if (res.status === 404 || res.status === 410) {
    const summary: ProbeSummary = {
      kind: "llms",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "not-found",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "llms-txt",
        title: "Optional /llms.txt",
        category: "discovery",
        status: "info",
        summary: `Optional /llms.txt not found (HTTP ${res.status}); absence is informational.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
        },
        suggestion:
          "Only add /llms.txt if you have a clear documentation navigation use case and a maintenance workflow; missing llms.txt is not an error.",
      },
    };
  }

  if (res.status < 200 || res.status >= 300) {
    const summary: ProbeSummary = {
      kind: "llms",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "http-error",
      bytesRead: res.bytesRead,
      error: `HTTP ${res.status}`,
    };

    return {
      summary,
      check: {
        id: "llms-txt",
        title: "Optional /llms.txt",
        category: "discovery",
        status: "info",
        summary: `Optional /llms.txt returned HTTP ${res.status}.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
        },
        suggestion:
          "Return a clean 404 if you do not serve /llms.txt, or serve plain text/Markdown if you maintain one.",
      },
    };
  }

  if (isHtmlFallbackResponse(res.contentType, res.body)) {
    const summary: ProbeSummary = {
      kind: "llms",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "html-fallback",
      bytesRead: res.bytesRead,
      error: null,
    };

    return {
      summary,
      check: {
        id: "llms-txt",
        title: "Optional /llms.txt",
        category: "discovery",
        status: "warn",
        summary:
          "/llms.txt returned HTTP 200 with HTML content instead of plain text or Markdown (likely an SPA fallback route).",
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          bytesRead: res.bytesRead,
        },
        suggestion:
          "Configure your router to return HTTP 404 for /llms.txt if unused, or serve plain text/Markdown if you intentionally publish one.",
      },
    };
  }

  const llmsFormat = inspectLlmsFormat(res.contentType, res.body);
  if (!llmsFormat.valid) {
    const invalidReason = llmsFormat.reason ?? "Unrecognized /llms.txt format";
    const summary: ProbeSummary = {
      kind: "llms",
      url: outcome.url,
      finalUrl: res.finalUrl,
      status: res.status,
      contentType: res.contentType,
      classification: "invalid-format",
      bytesRead: res.bytesRead,
      error: invalidReason,
    };

    return {
      summary,
      check: {
        id: "llms-txt",
        title: "Optional /llms.txt",
        category: "discovery",
        status: "info",
        summary: `Optional /llms.txt returned HTTP ${res.status} with non-Markdown or unrecognized content (${invalidReason}); optional file issues are informational.`,
        evidence: {
          url: outcome.url,
          finalUrl: res.finalUrl,
          status: res.status,
          contentType: res.contentType,
          classification: summary.classification,
          bytesRead: res.bytesRead,
          reason: invalidReason,
        },
        suggestion:
          "Return a clean HTTP 404 if you do not publish /llms.txt, or serve UTF-8 plain text/Markdown if you intentionally maintain one.",
      },
    };
  }

  const summary: ProbeSummary = {
    kind: "llms",
    url: outcome.url,
    finalUrl: res.finalUrl,
    status: res.status,
    contentType: res.contentType,
    classification: "valid",
    bytesRead: res.bytesRead,
    error: null,
  };

  return {
    summary,
    check: {
      id: "llms-txt",
      title: "Optional /llms.txt",
      category: "discovery",
      status: "pass",
      summary: `Optional /llms.txt returned plain text/Markdown (${llmsFormat.trimmed.length} chars, ${llmsFormat.markdownLinkMatches.length} HTTP(S) Markdown link(s)).`,
      evidence: {
        url: outcome.url,
        finalUrl: res.finalUrl,
        status: res.status,
        contentType: res.contentType,
        classification: summary.classification,
        charCount: llmsFormat.trimmed.length,
        lineCount: llmsFormat.lines.length,
        hasH1Heading: llmsFormat.headingLine !== null,
        heading: llmsFormat.headingLine,
        markdownLinkCount: llmsFormat.markdownLinkMatches.length,
      },
      suggestion:
        "Keep /llms.txt synchronized with canonical site docs; publishing llms.txt does not guarantee AI crawling, indexing, or recommendations.",
    },
  };
}

export function analyzeOriginProbes(
  finalUrl: string,
  outcomes: {
    robots: RawProbeOutcome;
    sitemap: RawProbeOutcome;
    llms: RawProbeOutcome;
  }
): ProbesAnalysisResult {
  const robots = analyzeRobotsProbe(outcomes.robots, finalUrl);
  const sitemap = analyzeSitemapProbe(
    outcomes.sitemap,
    finalUrl,
    robots.declaredSitemaps
  );
  const llms = analyzeLlmsProbe(outcomes.llms);

  return {
    probes: {
      robots: robots.summary,
      sitemap: sitemap.summary,
      llms: llms.summary,
    },
    checks: [
      robots.robotsCheck,
      robots.crawlerCheck,
      sitemap.check,
      llms.check,
    ],
  };
}
