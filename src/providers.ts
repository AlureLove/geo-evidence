import { UsageError } from "./types.js";

export type Provider =
  | "openai"
  | "xai"
  | "deepseek"
  | "qwen"
  | "perplexity"
  | "doubao"
  | "hunyuan"
  | "gemini"
  | "anthropic"
  | "kimi"
  | "chat";

export type ProviderEvidence = {
  answer: string;
  providerModel?: string;
  citationUrls: string[];
  sourceUrls: string[];
  searchTriggered: "yes" | "no" | "unknown";
  inputTokens: number | null;
  outputTokens: number | null;
};

const PROVIDERS: readonly Provider[] = [
  "openai", "xai", "deepseek", "qwen", "perplexity",
  "doubao", "hunyuan", "gemini", "anthropic", "kimi", "chat",
];
const PROVIDER_SET: ReadonlySet<string> = new Set(PROVIDERS);
const RESPONSES_PROVIDERS: ReadonlySet<Provider> = new Set([
  "openai", "xai", "deepseek", "qwen", "perplexity", "kimi",
]);
const CHAT_PROVIDERS: ReadonlySet<Provider> = new Set([
  "doubao", "hunyuan", "chat",
]);
const HUNYUAN_SEARCH_LIST_KEYS = [
  "search_results", "SearchResults", "results", "search_result", "web_results",
] as const;

const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
const ANTHROPIC_VERSION = "2023-06-01";
const ANTHROPIC_MAX_TOKENS = 4096;

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function ownProp(obj: Record<string, unknown>, key: string): unknown {
  return hasOwn(obj, key) ? obj[key] : undefined;
}

function readNonEmptyString(obj: Record<string, unknown>, key: string): string | undefined {
  const value = ownProp(obj, key);
  return typeof value === "string" && value.trim().length > 0 ? value : undefined;
}

function readNonNegativeInt(obj: Record<string, unknown>, key: string): number | null {
  const value = ownProp(obj, key);
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string" || CONTROL_CHAR_PATTERN.test(raw)) {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0 || /\s/.test(trimmed) || trimmed.includes("|")) {
    return null;
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return null;
  }

  // Check the raw authority for @ first to reject empty-credential forms such as https://@host.
  const schemeIdx = trimmed.indexOf("://");
  if (schemeIdx <= 0) {
    return null;
  }
  const authority = trimmed.slice(schemeIdx + 3).split(/[/?#\\]/, 1)[0] ?? "";
  if (authority.includes("@")) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.hostname.length === 0 ||
    parsed.username !== "" ||
    parsed.password !== "" ||
    parsed.href.includes("|") ||
    CONTROL_CHAR_PATTERN.test(parsed.href)
  ) {
    return null;
  }

  return parsed.href;
}

function addUrl(target: string[], seen: Set<string>, raw: unknown): boolean {
  const url = sanitizeHttpUrl(raw);
  if (url === null) {
    return false;
  }
  if (!seen.has(url)) {
    seen.add(url);
    target.push(url);
  }
  return true;
}

function extractAnnotationUrls(annotations: unknown[], target: string[], seen: Set<string>): boolean {
  let found = false;
  for (const ann of annotations) {
    if (!isPlainObject(ann)) {
      continue;
    }
    const annType = ownProp(ann, "type");
    if (annType === "url_citation" && addUrl(target, seen, ownProp(ann, "url"))) {
      found = true;
    }
    const nested = ownProp(ann, "url_citation");
    if (
      (annType === undefined || annType === "url_citation") &&
      isPlainObject(nested) &&
      addUrl(target, seen, ownProp(nested, "url"))
    ) {
      found = true;
    }
  }
  return found;
}

function extractUrlList(entries: unknown[], target: string[], seen: Set<string>): boolean {
  let found = false;
  for (const entry of entries) {
    if (typeof entry === "string") {
      if (addUrl(target, seen, entry)) {
        found = true;
      }
      continue;
    }
    if (!isPlainObject(entry)) {
      continue;
    }
    if (addUrl(target, seen, ownProp(entry, "url"))) {
      found = true;
    }
    const nested = ownProp(entry, "url_citation");
    if (isPlainObject(nested) && addUrl(target, seen, ownProp(nested, "url"))) {
      found = true;
    }
  }
  return found;
}

function extractSearchResultObjects(
  entries: unknown[],
  sourceUrls: string[],
  seenSources: Set<string>,
  allowCapitalUrl = false
): boolean {
  let hasEntry = false;
  for (const entry of entries) {
    if (!isPlainObject(entry)) {
      continue;
    }
    hasEntry = true;
    const rawUrl = hasOwn(entry, "url")
      ? entry.url
      : allowCapitalUrl && hasOwn(entry, "Url")
        ? entry.Url
        : undefined;
    addUrl(sourceUrls, seenSources, rawUrl);
  }
  return hasEntry;
}

function readTokenUsage(usage: unknown): { inputTokens: number | null; outputTokens: number | null } {
  if (!isPlainObject(usage)) {
    return { inputTokens: null, outputTokens: null };
  }
  return {
    inputTokens: readNonNegativeInt(usage, "input_tokens") ?? readNonNegativeInt(usage, "prompt_tokens"),
    outputTokens: readNonNegativeInt(usage, "output_tokens") ?? readNonNegativeInt(usage, "completion_tokens"),
  };
}

function readExplicitSearchCount(usage: unknown): number | null {
  if (!isPlainObject(usage)) {
    return null;
  }
  const serverToolUse = ownProp(usage, "server_tool_use");
  if (isPlainObject(serverToolUse)) {
    const count = readNonNegativeInt(serverToolUse, "web_search_requests");
    if (count !== null) {
      return count;
    }
  }
  const toolUsage = ownProp(usage, "tool_usage");
  if (isPlainObject(toolUsage)) {
    const count = readNonNegativeInt(toolUsage, "web_search");
    if (count !== null) {
      return count;
    }
  }
  return null;
}

function resolveSearchTriggered(
  hasSearchEvidence: boolean,
  explicitSearchCount: number | null
): "yes" | "no" | "unknown" {
  if (hasSearchEvidence || (explicitSearchCount !== null && explicitSearchCount > 0)) {
    return "yes";
  }
  if (explicitSearchCount === 0) {
    return "no";
  }
  return "unknown";
}

function buildEvidence(
  answer: string,
  providerModel: string | undefined,
  citationUrls: string[],
  sourceUrls: string[],
  searchTriggered: "yes" | "no" | "unknown",
  inputTokens: number | null,
  outputTokens: number | null
): ProviderEvidence {
  const result: ProviderEvidence = {
    answer,
    citationUrls,
    sourceUrls,
    searchTriggered,
    inputTokens,
    outputTokens,
  };
  if (providerModel !== undefined) {
    result.providerModel = providerModel;
  }
  return result;
}

function validateApiKey(apiKey: string): string {
  if (typeof apiKey !== "string" || apiKey.trim().length === 0) {
    throw new UsageError("API key must be a non-empty string.");
  }
  if (CONTROL_CHAR_PATTERN.test(apiKey)) {
    throw new UsageError("API key must not contain control characters.");
  }
  return apiKey;
}

export function validateProvider(value: unknown, search: unknown): Provider {
  if (typeof value !== "string" || !PROVIDER_SET.has(value)) {
    throw new UsageError(`Provider must be one of: ${PROVIDERS.join(", ")}.`);
  }
  if (typeof search !== "boolean") {
    throw new UsageError('"search" must be a boolean.');
  }
  const provider = value as Provider;
  if (provider === "chat" && search) {
    throw new UsageError(`Provider "${provider}" does not support search=true.`);
  }
  return provider;
}

export function usesResponsesApi(provider: Provider): boolean {
  return RESPONSES_PROVIDERS.has(provider);
}

export function providerRequest(
  provider: Provider,
  model: string,
  prompt: string,
  search: boolean,
  apiKey?: string
): { headers: Record<string, string>; body: Record<string, unknown> } {
  const validProvider = validateProvider(provider, search);
  if (typeof model !== "string" || (validProvider !== "gemini" && model.trim().length === 0)) {
    throw new UsageError("Model must be a non-empty string.");
  }
  if (typeof prompt !== "string") {
    throw new UsageError("Prompt must be a string.");
  }
  const validKey = apiKey !== undefined ? validateApiKey(apiKey) : undefined;

  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };

  if (validProvider === "gemini") {
    if (validKey !== undefined) {
      headers["x-goog-api-key"] = validKey;
    }
    const body: Record<string, unknown> = {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
    };
    if (search) {
      body.tools = [{ google_search: {} }];
    }
    return { headers, body };
  }

  if (validProvider === "anthropic") {
    headers["anthropic-version"] = ANTHROPIC_VERSION;
    if (validKey !== undefined) {
      headers["x-api-key"] = validKey;
    }
    const body: Record<string, unknown> = {
      model,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      messages: [{ role: "user", content: prompt }],
    };
    if (search) {
      body.tools = [{ type: "web_search_20250305", name: "web_search" }];
    }
    return { headers, body };
  }

  if (validKey !== undefined) {
    headers.authorization = `Bearer ${validKey}`;
  }

  if (RESPONSES_PROVIDERS.has(validProvider)) {
    const body: Record<string, unknown> = { model, input: prompt };
    if (search) {
      body.tools = [{ type: validProvider === "deepseek" ? "deepseek_web_search" : "web_search" }];
      if (validProvider === "kimi" || validProvider === "openai") {
        body.include = ["web_search_call.action.sources"];
      }
    }
    return { headers, body };
  }

  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "user", content: prompt }],
  };
  if (validProvider === "doubao" && search) {
    body.web_search_options = {};
  } else if (validProvider === "hunyuan" && search) {
    body.enable_enhancement = true;
    body.search_info = true;
    body.citation = true;
  }
  return { headers, body };
}

function classifyChatFinishReason(finishReason: unknown): string | null {
  if (finishReason === undefined || finishReason === "stop") {
    return null;
  }
  if (finishReason === null) {
    return "Response incomplete (finish_reason: null).";
  }
  if (finishReason === "length" || finishReason === "max_tokens") {
    return `Response truncated (finish_reason: ${finishReason}).`;
  }
  if (finishReason === "content_filter") {
    return "Response blocked (finish_reason: content_filter).";
  }
  if (finishReason === "tool_calls" || finishReason === "function_call" || finishReason === "incomplete") {
    return `Response incomplete (finish_reason: ${finishReason}).`;
  }
  if (finishReason === "error") {
    return "Response failed (finish_reason: error).";
  }
  return "Response did not finish normally.";
}

function parseResponsesEvidence(provider: Provider, payload: Record<string, unknown>): ProviderEvidence {
  const status = ownProp(payload, "status");
  if (status !== undefined && status !== "completed") {
    if (status === "incomplete" || status === "in_progress" || status === "queued") {
      throw new Error(`Response incomplete (status: ${status}).`);
    }
    if (status === "failed") {
      throw new Error("Response failed (status: failed).");
    }
    if (status === "cancelled") {
      throw new Error("Response cancelled (status: cancelled).");
    }
    throw new Error("Response did not complete.");
  }

  const incompleteDetails = ownProp(payload, "incomplete_details");
  if (incompleteDetails !== null && incompleteDetails !== undefined) {
    throw new Error("Response incomplete.");
  }

  const output = ownProp(payload, "output");
  if (!Array.isArray(output) || output.length === 0) {
    throw new Error("Response missing output array.");
  }

  const answerParts: string[] = [];
  const resultIds = new Map<number, string>();
  const citationUrls: string[] = [];
  const seenCitations = new Set<string>();
  const sourceUrls: string[] = [];
  const seenSources = new Set<string>();
  let hasSearchEvidence = false;

  for (const item of output) {
    if (!isPlainObject(item)) {
      continue;
    }
    const itemType = ownProp(item, "type");
    if (itemType === "reasoning" || itemType === "thinking") {
      continue;
    }

    if (itemType === "web_search_call" || itemType === "deepseek_web_search_call") {
      const itemError = ownProp(item, "error");
      if (itemError !== null && itemError !== undefined) {
        throw new Error("Web search tool call failed.");
      }
      const itemStatus = ownProp(item, "status");
      if (itemStatus !== undefined) {
        if (itemStatus === "completed") {
          hasSearchEvidence = true;
        } else if (itemStatus === "failed") {
          throw new Error("Web search tool call failed.");
        } else {
          throw new Error("Web search tool call did not complete.");
        }
      }
      const action = ownProp(item, "action");
      if (isPlainObject(action)) {
        const sources = ownProp(action, "sources");
        if (Array.isArray(sources)) {
          for (const src of sources) {
            if (isPlainObject(src) && addUrl(sourceUrls, seenSources, ownProp(src, "url"))) {
              hasSearchEvidence = true;
            }
          }
        }
      }
      continue;
    }

    if (itemType === "search_results") {
      const itemError = ownProp(item, "error");
      if (itemError !== null && itemError !== undefined) {
        throw new Error("Web search results failed.");
      }
      const itemStatus = ownProp(item, "status");
      if (itemStatus !== undefined && itemStatus !== "completed") {
        throw new Error("Web search results did not complete.");
      }
      const results = ownProp(item, "results");
      if (Array.isArray(results) && extractSearchResultObjects(results, sourceUrls, seenSources)) {
        hasSearchEvidence = true;
      }
      if (provider === "perplexity" && Array.isArray(results)) {
        for (const entry of results) {
          if (!isPlainObject(entry)) continue;
          const id = readNonNegativeInt(entry, "id");
          const url = sanitizeHttpUrl(entry.url);
          if (id !== null && url) resultIds.set(id, url);
        }
      }
      const queries = ownProp(item, "queries");
      if (Array.isArray(queries) && queries.some((q) => typeof q === "string" && q.trim().length > 0)) {
        hasSearchEvidence = true;
      }
      continue;
    }

    if (itemType === "message") {
      const itemStatus = ownProp(item, "status");
      if (itemStatus !== undefined && itemStatus !== "completed") {
        throw new Error("Response message did not complete.");
      }
      const role = ownProp(item, "role");
      if (role !== undefined && role !== "assistant") {
        continue;
      }
      const content = ownProp(item, "content");
      if (!Array.isArray(content)) {
        continue;
      }
      for (const part of content) {
        if (!isPlainObject(part) || ownProp(part, "type") !== "output_text") {
          continue;
        }
        const text = ownProp(part, "text");
        if (typeof text === "string") {
          answerParts.push(text);
        }
        const annotations = ownProp(part, "annotations");
        if (Array.isArray(annotations)) extractAnnotationUrls(annotations, citationUrls, seenCitations);
      }
    }
  }

  const rootCitations = ownProp(payload, "citations");
  if (Array.isArray(rootCitations)) {
    // xAI lists all encountered pages here. Inline annotations identify citations.
    if (provider === "xai") {
      if (extractUrlList(rootCitations, sourceUrls, seenSources)) hasSearchEvidence = true;
    } else {
      extractUrlList(rootCitations, citationUrls, seenCitations);
    }
  }

  const rootSearchResults = ownProp(payload, "search_results");
  const rootResultList = Array.isArray(rootSearchResults)
    ? rootSearchResults
    : isPlainObject(rootSearchResults) && Array.isArray(ownProp(rootSearchResults, "results"))
      ? (ownProp(rootSearchResults, "results") as unknown[])
      : null;
  if (rootResultList !== null && extractSearchResultObjects(rootResultList, sourceUrls, seenSources)) {
    hasSearchEvidence = true;
  }

  const answer = answerParts.join("");
  if (answer.trim().length === 0) {
    throw new Error("Response missing non-empty answer text.");
  }

  // Perplexity numbers refer to result IDs, independent of their array positions.
  if (resultIds.size) {
    for (const ref of answer.matchAll(/\[([0-9]+)\](?!\()/g)) {
      addUrl(citationUrls, seenCitations, resultIds.get(Number(ref[1])));
    }
  }
  const usage = ownProp(payload, "usage");
  const searchUsage = isPlainObject(payload.tool_usage) ? payload.tool_usage.web_search : null;
  const requests = isPlainObject(searchUsage) ? readNonNegativeInt(searchUsage, "num_requests") : null;
  const { inputTokens, outputTokens } = readTokenUsage(usage);
  return buildEvidence(
    answer,
    readNonEmptyString(payload, "model"),
    citationUrls,
    sourceUrls,
    resolveSearchTriggered(hasSearchEvidence, requests ?? readExplicitSearchCount(usage)),
    inputTokens,
    outputTokens
  );
}

function collectHunyuanSearchInfo(
  searchInfo: unknown,
  sourceUrls: string[],
  seenSources: Set<string>
): boolean {
  if (Array.isArray(searchInfo)) {
    return extractSearchResultObjects(searchInfo, sourceUrls, seenSources, true);
  }
  if (!isPlainObject(searchInfo)) {
    return false;
  }
  let found = false;
  for (const key of HUNYUAN_SEARCH_LIST_KEYS) {
    const entryList = ownProp(searchInfo, key);
    if (Array.isArray(entryList) && extractSearchResultObjects(entryList, sourceUrls, seenSources, true)) {
      found = true;
    }
  }
  return found;
}

function parseChatEvidence(provider: Provider, payload: Record<string, unknown>): ProviderEvidence {
  const choices = ownProp(payload, "choices");
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error("Response missing choices[0].");
  }

  const firstChoice: unknown = choices[0];
  if (!isPlainObject(firstChoice)) {
    throw new Error("Response choices[0] is invalid.");
  }

  const finishError = classifyChatFinishReason(ownProp(firstChoice, "finish_reason"));
  if (finishError !== null) {
    throw new Error(finishError);
  }

  const message = ownProp(firstChoice, "message");
  if (!isPlainObject(message)) {
    throw new Error("Response missing choices[0].message.");
  }

  const rawContent = ownProp(message, "content");
  let answer = "";
  if (typeof rawContent === "string") {
    answer = rawContent;
  } else if (Array.isArray(rawContent)) {
    const parts: string[] = [];
    for (const part of rawContent) {
      if (!isPlainObject(part) || ownProp(part, "type") !== "text" || Boolean(ownProp(part, "thought"))) {
        continue;
      }
      const text = ownProp(part, "text");
      if (typeof text === "string") {
        parts.push(text);
      }
    }
    answer = parts.join("");
  } else {
    throw new Error("Response missing non-empty answer text.");
  }

  if (answer.trim().length === 0) {
    throw new Error("Response missing non-empty answer text.");
  }

  const citationUrls: string[] = [];
  const seenCitations = new Set<string>();
  const sourceUrls: string[] = [];
  const seenSources = new Set<string>();
  let hasSearchEvidence = false;

  for (const list of [ownProp(message, "annotations"), ownProp(payload, "annotations")]) {
    if (Array.isArray(list)) extractAnnotationUrls(list, citationUrls, seenCitations);
  }
  for (const list of [ownProp(payload, "citations"), ownProp(message, "citations")]) {
    if (Array.isArray(list)) extractUrlList(list, citationUrls, seenCitations);
  }

  // Treat the search results list in Hunyuan search_info only as retrieval sources, not formal citations.
  if (provider === "hunyuan") {
    for (const candidateInfo of [
      ownProp(payload, "search_info"),
      ownProp(firstChoice, "search_info"),
      ownProp(message, "search_info"),
    ]) {
      if (collectHunyuanSearchInfo(candidateInfo, sourceUrls, seenSources)) {
        hasSearchEvidence = true;
      }
    }
  }

  const usage = ownProp(payload, "usage");
  const { inputTokens, outputTokens } = readTokenUsage(usage);
  return buildEvidence(
    answer,
    readNonEmptyString(payload, "model"),
    citationUrls,
    sourceUrls,
    resolveSearchTriggered(hasSearchEvidence, readExplicitSearchCount(usage)),
    inputTokens,
    outputTokens
  );
}

function parseGeminiEvidence(payload: Record<string, unknown>): ProviderEvidence {
  const promptFeedback = ownProp(payload, "promptFeedback");
  if (isPlainObject(promptFeedback)) {
    const blockReason = ownProp(promptFeedback, "blockReason");
    if (
      blockReason !== undefined &&
      blockReason !== null &&
      blockReason !== "BLOCK_REASON_UNSPECIFIED"
    ) {
      throw new Error("Response blocked by prompt feedback.");
    }
  }

  const candidates = ownProp(payload, "candidates");
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new Error("Response missing candidates[0].");
  }

  const candidate: unknown = candidates[0];
  if (!isPlainObject(candidate)) {
    throw new Error("Response candidates[0] is invalid.");
  }

  const finishReason = ownProp(candidate, "finishReason");
  if (finishReason !== undefined && finishReason !== "STOP") {
    if (finishReason === "MAX_TOKENS") {
      throw new Error("Response truncated (finishReason: MAX_TOKENS).");
    }
    if (
      finishReason === "SAFETY" ||
      finishReason === "RECITATION" ||
      finishReason === "BLOCKLIST" ||
      finishReason === "PROHIBITED_CONTENT" ||
      finishReason === "SPII" ||
      finishReason === "IMAGE_SAFETY"
    ) {
      throw new Error("Response blocked.");
    }
    throw new Error("Response did not finish normally.");
  }

  const content = ownProp(candidate, "content");
  const parts = isPlainObject(content) ? ownProp(content, "parts") : undefined;
  if (!Array.isArray(parts)) {
    throw new Error("Response missing candidates[0].content.parts.");
  }

  const answerParts: string[] = [];
  for (const part of parts) {
    if (!isPlainObject(part) || Boolean(ownProp(part, "thought"))) {
      continue;
    }
    const text = ownProp(part, "text");
    if (typeof text === "string") {
      answerParts.push(text);
    }
  }

  const answer = answerParts.join("");
  if (answer.trim().length === 0) {
    throw new Error("Response missing non-empty answer text.");
  }

  const citationUrls: string[] = [];
  const seenCitations = new Set<string>();
  const sourceUrls: string[] = [];
  const seenSources = new Set<string>();
  let hasSearchEvidence = false;

  const gm = ownProp(candidate, "groundingMetadata");
  if (isPlainObject(gm)) {
    const queries = ownProp(gm, "webSearchQueries");
    if (Array.isArray(queries) && queries.some((q) => typeof q === "string" && q.trim().length > 0)) {
      hasSearchEvidence = true;
    }

    // Preserve the original chunk index mapping so groundingChunkIndices align accurately with citation entries.
    const chunkUrls: (string | null)[] = [];
    const chunks = ownProp(gm, "groundingChunks");
    if (Array.isArray(chunks)) {
      for (const chunk of chunks) {
        const web = isPlainObject(chunk) ? ownProp(chunk, "web") : undefined;
        const url = isPlainObject(web) ? sanitizeHttpUrl(ownProp(web, "uri")) : null;
        chunkUrls.push(url);
        if (url !== null) {
          addUrl(sourceUrls, seenSources, url);
          hasSearchEvidence = true;
        }
      }
    }

    const supports = ownProp(gm, "groundingSupports");
    if (Array.isArray(supports)) {
      for (const support of supports) {
        const indices = isPlainObject(support) ? ownProp(support, "groundingChunkIndices") : undefined;
        if (!Array.isArray(indices)) {
          continue;
        }
        for (const idx of indices) {
          if (typeof idx === "number" && Number.isInteger(idx) && idx >= 0 && idx < chunkUrls.length) {
            const url = chunkUrls[idx];
            if (url !== null && url !== undefined) {
              addUrl(citationUrls, seenCitations, url);
              hasSearchEvidence = true;
            }
          }
        }
      }
    }
  }

  const usageMetadata = ownProp(payload, "usageMetadata");
  const inputTokens = isPlainObject(usageMetadata)
    ? readNonNegativeInt(usageMetadata, "promptTokenCount")
    : null;
  const outputTokens = isPlainObject(usageMetadata)
    ? readNonNegativeInt(usageMetadata, "candidatesTokenCount")
    : null;

  return buildEvidence(
    answer,
    readNonEmptyString(payload, "modelVersion"),
    citationUrls,
    sourceUrls,
    resolveSearchTriggered(hasSearchEvidence, null),
    inputTokens,
    outputTokens
  );
}

function parseAnthropicEvidence(payload: Record<string, unknown>): ProviderEvidence {
  if (ownProp(payload, "type") === "error") {
    throw new Error("API returned an error payload.");
  }

  const stopReason = ownProp(payload, "stop_reason");
  if (stopReason !== undefined && stopReason !== "end_turn" && stopReason !== "stop_sequence") {
    if (stopReason === "max_tokens") {
      throw new Error("Response truncated (stop_reason: max_tokens).");
    }
    if (stopReason === "pause_turn" || stopReason === "tool_use") {
      throw new Error(`Response incomplete (stop_reason: ${stopReason}).`);
    }
    if (stopReason === "refusal") {
      throw new Error("Response blocked (stop_reason: refusal).");
    }
    throw new Error("Response did not finish normally.");
  }

  const content = ownProp(payload, "content");
  if (!Array.isArray(content) || content.length === 0) {
    throw new Error("Response missing content array.");
  }

  const answerParts: string[] = [];
  const citationUrls: string[] = [];
  const seenCitations = new Set<string>();
  const sourceUrls: string[] = [];
  const seenSources = new Set<string>();
  let hasSearchEvidence = false;

  for (const block of content) {
    if (!isPlainObject(block)) {
      continue;
    }
    const blockType = ownProp(block, "type");
    if (blockType === "thinking" || blockType === "redacted_thinking") {
      continue;
    }
    if (blockType === "web_search_tool_result_error") {
      throw new Error("Web search tool returned an error.");
    }
    if (blockType === "server_tool_use") {
      if (ownProp(block, "name") === "web_search") {
        hasSearchEvidence = true;
      }
      continue;
    }
    if (blockType === "web_search_tool_result") {
      if (ownProp(block, "is_error") === true) {
        throw new Error("Web search tool returned an error.");
      }
      const resultContent = ownProp(block, "content");
      if (isPlainObject(resultContent)) {
        if (
          ownProp(resultContent, "type") === "web_search_tool_result_error" ||
          hasOwn(resultContent, "error_code")
        ) {
          throw new Error("Web search tool returned an error.");
        }
      } else if (Array.isArray(resultContent)) {
        for (const item of resultContent) {
          if (!isPlainObject(item)) {
            continue;
          }
          if (
            ownProp(item, "type") === "web_search_tool_result_error" ||
            hasOwn(item, "error_code")
          ) {
            throw new Error("Web search tool returned an error.");
          }
          addUrl(sourceUrls, seenSources, ownProp(item, "url"));
        }
        hasSearchEvidence = true;
      }
      continue;
    }
    if (blockType === "text") {
      const text = ownProp(block, "text");
      if (typeof text === "string") {
        answerParts.push(text);
      }
      const citations = ownProp(block, "citations");
      if (Array.isArray(citations)) {
        for (const cit of citations) {
          if (
            isPlainObject(cit) &&
            ownProp(cit, "type") === "web_search_result_location" &&
            addUrl(citationUrls, seenCitations, ownProp(cit, "url"))
          ) {
            hasSearchEvidence = true;
          }
        }
      }
    }
  }

  const answer = answerParts.join("");
  if (answer.trim().length === 0) {
    throw new Error("Response missing non-empty answer text.");
  }

  const usage = ownProp(payload, "usage");
  const { inputTokens, outputTokens } = readTokenUsage(usage);
  return buildEvidence(
    answer,
    readNonEmptyString(payload, "model"),
    citationUrls,
    sourceUrls,
    resolveSearchTriggered(hasSearchEvidence, readExplicitSearchCount(usage)),
    inputTokens,
    outputTokens
  );
}

export function providerEvidence(provider: Provider, json: unknown): ProviderEvidence {
  const validProvider = validateProvider(provider, false);
  if (!isPlainObject(json)) {
    throw new Error("Invalid response payload: expected JSON object.");
  }
  const topError = ownProp(json, "error");
  if (topError !== null && topError !== undefined) {
    throw new Error("API returned an error payload.");
  }

  if (RESPONSES_PROVIDERS.has(validProvider)) {
    return parseResponsesEvidence(validProvider, json);
  }
  if (CHAT_PROVIDERS.has(validProvider)) {
    return parseChatEvidence(validProvider, json);
  }
  if (validProvider === "gemini") {
    return parseGeminiEvidence(json);
  }
  return parseAnthropicEvidence(json);
}
