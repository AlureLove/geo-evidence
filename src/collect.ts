import { lstat, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { providerEvidence, providerRequest, usesResponsesApi, validateProvider } from "./providers.js";
import type { Provider, ProviderEvidence } from "./providers.js";
import { parseRuns, serializeRuns } from "./runs.js";
import type { RunRow } from "./runs.js";
import { UsageError } from "./types.js";

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB
const MATRIX_KEY_ENV_PATTERN = /^GEO_[A-Z0-9_]+_API_KEY$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
const PROBE_BASIC_PROMPT = "Reply with OK.";
const PROBE_SEARCH_PROMPT =
  "Search the web for the official IANA example domains page and cite its URL.";
const ALLOWED_MATRIX_TARGET_KEYS = new Set([
  "platform",
  "model",
  "endpoint",
  "keyEnv",
  "provider",
  "search",
  "inputUsdPerMillion",
  "outputUsdPerMillion",
]);
const LITERAL_KEY_FIELD_NAMES = new Set([
  "apikey",
  "api_key",
  "api-key",
  "x-api-key",
  "key",
  "secret",
  "token",
  "access_token",
  "authorization",
  "bearer",
]);

export type UsageTotals = {
  inputTokens: number;
  outputTokens: number;
  reportedRuns: number;
  estimatedUsd: number | null;
  pricedRuns: number;
};

export interface CollectOptions {
  endpoint: string;
  outputDir: string;
  apiKey?: string;
  timeoutMs?: number;
}

export interface CollectSummary {
  total: number;
  succeeded: number;
  failed: number;
  usage?: UsageTotals;
}

export interface MatrixTargetPreview {
  platform: string;
  model: string;
  requests: number;
  provider?: string;
  search?: boolean;
}

export interface MatrixPreview {
  total: number;
  targets: MatrixTargetPreview[];
}

export interface CollectMatrixOptions {
  outputDir: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
}

export interface ProbeItem {
  platform: string;
  model: string;
  provider: string;
  search: boolean;
  keyStatus: "ready" | "missing" | "none";
  status: "offline" | "ok" | "error" | "skipped";
  searchTriggered: "yes" | "no" | "unknown";
  citations: number;
  error?: string;
}

interface ValidatedMatrixTarget {
  platform: string;
  model: string;
  endpointUrl: URL;
  keyEnv: string | undefined;
  provider: Provider | undefined;
  search: boolean;
  inputUsdPerMillion: number | undefined;
  outputUsdPerMillion: number | undefined;
}

interface PlannedExecution {
  row: RunRow;
  endpointUrl: URL;
  apiKey: string | undefined;
  provider: Provider | undefined;
  search: boolean;
  inputUsdPerMillion: number | undefined;
  outputUsdPerMillion: number | undefined;
}

interface LegacyCallSuccess {
  ok: true;
  kind: "legacy";
  answer: string;
  providerModel?: string;
  annotations?: unknown;
  citations?: unknown;
}

interface ProviderCallSuccess {
  ok: true;
  kind: "provider";
  provider: Provider;
  evidence: ProviderEvidence;
}

interface CallFailure {
  ok: false;
  reason: string;
}

type CallResult = LegacyCallSuccess | ProviderCallSuccess | CallFailure;
type TransportResult = { ok: true; bodyText: string } | CallFailure;

function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower === "[::1]") {
    return true;
  }
  return /^127\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)$/.test(
    lower
  );
}

function validateEndpointUrl(raw: string): URL {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new UsageError("Endpoint URL is required.");
  }
  if (CONTROL_CHAR_PATTERN.test(raw)) {
    throw new UsageError("Endpoint URL must not contain control characters.");
  }

  const trimmed = raw.trim();

  // Check authority, query, and fragment on the raw string first to avoid echoing credentials or tokens in error messages.
  const schemeIdx = trimmed.indexOf("://");
  if (schemeIdx > 0) {
    const authority = trimmed.slice(schemeIdx + 3).split(/[/?#]/, 1)[0] ?? "";
    if (authority.includes("@")) {
      throw new UsageError("Endpoint URL must not contain embedded credentials.");
    }
  }
  if (trimmed.includes("?") || trimmed.includes("#")) {
    throw new UsageError("Endpoint URL must not contain query parameters or fragments.");
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new UsageError("Endpoint URL is not a valid URL.");
  }

  if (parsed.username !== "" || parsed.password !== "") {
    throw new UsageError("Endpoint URL must not contain embedded credentials.");
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    throw new UsageError("Endpoint URL must not contain query parameters or fragments.");
  }
  if (parsed.hostname.length === 0) {
    throw new UsageError("Endpoint URL must include a hostname.");
  }

  if (parsed.protocol === "https:") {
    return parsed;
  }
  if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) {
    return parsed;
  }

  throw new UsageError(
    "Endpoint URL must use https:// (http:// is allowed only for local loopback hosts)."
  );
}

function validateOutputDir(outputDir: unknown): string {
  if (typeof outputDir !== "string" || outputDir.trim().length === 0) {
    throw new UsageError("Output directory is required.");
  }
  return path.resolve(outputDir);
}

function validateTimeoutMs(rawTimeoutMs: unknown): number {
  const timeoutMs = rawTimeoutMs === undefined ? DEFAULT_TIMEOUT_MS : rawTimeoutMs;
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new UsageError("timeoutMs must be a positive finite number.");
  }
  return timeoutMs;
}

function validateApiKeyValue(raw: unknown, label: string): string {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    throw new UsageError(`${label} must be a non-empty string.`);
  }
  if (raw.includes("\r") || raw.includes("\n")) {
    throw new UsageError(`${label} must not contain newline characters.`);
  }
  if (CONTROL_CHAR_PATTERN.test(raw)) {
    throw new UsageError(`${label} must not contain control characters.`);
  }
  return raw;
}

function validateOptions(options: CollectOptions): {
  endpointUrl: URL;
  resolvedOutputDir: string;
  apiKey: string | undefined;
  timeoutMs: number;
} {
  if (!isPlainObject(options)) {
    throw new UsageError("Collect options are required.");
  }

  const endpointUrl = validateEndpointUrl(options.endpoint);
  const resolvedOutputDir = validateOutputDir(options.outputDir);
  const apiKey =
    options.apiKey !== undefined ? validateApiKeyValue(options.apiKey, "API key") : undefined;
  const timeoutMs = validateTimeoutMs(options.timeoutMs);

  return {
    endpointUrl,
    resolvedOutputDir,
    apiKey,
    timeoutMs,
  };
}

function validateMatrixOptions(options: CollectMatrixOptions): {
  resolvedOutputDir: string;
  env: NodeJS.ProcessEnv;
  timeoutMs: number;
} {
  if (!isPlainObject(options)) {
    throw new UsageError("Matrix collect options are required.");
  }

  const resolvedOutputDir = validateOutputDir(options.outputDir);
  const timeoutMs = validateTimeoutMs(options.timeoutMs);

  let env: NodeJS.ProcessEnv;
  if (options.env === undefined) {
    env = process.env;
  } else {
    if (!isPlainObject(options.env)) {
      throw new UsageError("Environment map must be an object when provided.");
    }
    env = options.env;
  }

  return {
    resolvedOutputDir,
    env,
    timeoutMs,
  };
}

function validateNewSessionYes(rows: RunRow[], commandName: "collect" | "matrix"): void {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row === undefined) {
      continue;
    }
    const newSession = row.new_session ?? "";
    if (newSession !== "yes") {
      throw new UsageError(
        `Row ${i + 2} (run_id="${row.run_id ?? ""}"): ${commandName} requires new_session="yes", got "${newSession}".`
      );
    }
  }
}

function validateMatrixLabel(
  entry: Record<string, unknown>,
  field: "platform" | "model",
  targetLabel: string
): string {
  const raw = hasOwn(entry, field) ? entry[field] : undefined;
  if (typeof raw !== "string") {
    throw new UsageError(`${targetLabel}: "${field}" must be a non-empty string.`);
  }
  if (CONTROL_CHAR_PATTERN.test(raw)) {
    throw new UsageError(`${targetLabel}: "${field}" must not contain control characters.`);
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    throw new UsageError(`${targetLabel}: "${field}" must be a non-empty string.`);
  }
  return trimmed;
}

function validatePricePerMillion(
  raw: unknown,
  field: "inputUsdPerMillion" | "outputUsdPerMillion",
  targetLabel: string
): number {
  if (typeof raw !== "number" || !Number.isFinite(raw) || raw < 0) {
    throw new UsageError(`${targetLabel}: "${field}" must be a finite non-negative number.`);
  }
  return raw === 0 ? 0 : raw;
}

function validateGeminiEndpoint(endpointUrl: URL, model: string, targetLabel: string): void {
  const expectedSuffix = `/models/${model}:generateContent`;
  if (model.includes("/") || !endpointUrl.pathname.endsWith(expectedSuffix)) {
    throw new UsageError(
      `${targetLabel}: Gemini endpoint pathname must end with /models/<model>:generateContent matching "model".`
    );
  }
}

function parseMatrixTargets(targetsJson: string): ValidatedMatrixTarget[] {
  if (typeof targetsJson !== "string") {
    throw new UsageError("Targets JSON must be a string.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(targetsJson);
  } catch {
    // Do not forward raw JSON.parse error messages to avoid echoing text snippets that contain credentials or URLs.
    throw new UsageError("Targets JSON is not valid JSON.");
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new UsageError("Targets JSON must be a non-empty JSON array.");
  }

  const targets: ValidatedMatrixTarget[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < parsed.length; i++) {
    const entry: unknown = parsed[i];
    const targetLabel = `Target ${i + 1}`;
    if (!isPlainObject(entry)) {
      throw new UsageError(`${targetLabel} must be a JSON object.`);
    }

    for (const key of Object.keys(entry)) {
      if (!ALLOWED_MATRIX_TARGET_KEYS.has(key)) {
        if (LITERAL_KEY_FIELD_NAMES.has(key.toLowerCase())) {
          throw new UsageError(
            `${targetLabel}: literal API keys are not allowed; use "keyEnv" instead.`
          );
        }
        throw new UsageError(`${targetLabel}: contains an unsupported property.`);
      }
    }

    const platform = validateMatrixLabel(entry, "platform", targetLabel);
    const model = validateMatrixLabel(entry, "model", targetLabel);
    const pairKey = JSON.stringify([platform, model]);
    if (seenPairs.has(pairKey)) {
      throw new UsageError(`${targetLabel}: duplicate (platform, model) target.`);
    }
    seenPairs.add(pairKey);

    const rawEndpoint = hasOwn(entry, "endpoint") ? entry.endpoint : undefined;
    if (typeof rawEndpoint !== "string") {
      throw new UsageError(`${targetLabel}: Endpoint URL is required.`);
    }

    let endpointUrl: URL;
    try {
      endpointUrl = validateEndpointUrl(rawEndpoint);
    } catch (err) {
      if (err instanceof UsageError) {
        throw new UsageError(`${targetLabel}: ${err.message}`);
      }
      throw err;
    }

    let keyEnv: string | undefined;
    if (hasOwn(entry, "keyEnv") && entry.keyEnv !== undefined) {
      const rawKeyEnv = entry.keyEnv;
      if (typeof rawKeyEnv !== "string" || !MATRIX_KEY_ENV_PATTERN.test(rawKeyEnv)) {
        throw new UsageError(
          `${targetLabel}: "keyEnv" must match /^GEO_[A-Z0-9_]+_API_KEY$/.`
        );
      }
      keyEnv = rawKeyEnv;
    }

    const hasProvider = hasOwn(entry, "provider") && entry.provider !== undefined;
    const hasSearch = hasOwn(entry, "search") && entry.search !== undefined;
    const hasInputPrice =
      hasOwn(entry, "inputUsdPerMillion") && entry.inputUsdPerMillion !== undefined;
    const hasOutputPrice =
      hasOwn(entry, "outputUsdPerMillion") && entry.outputUsdPerMillion !== undefined;

    let provider: Provider | undefined;
    let search = false;
    let inputUsdPerMillion: number | undefined;
    let outputUsdPerMillion: number | undefined;

    if (!hasProvider) {
      // Keep v0.5 legacy compatibility when provider is omitted, disallowing standalone search or unit price fields.
      if (hasSearch) {
        throw new UsageError(`${targetLabel}: "search" requires an explicit "provider".`);
      }
      if (hasInputPrice || hasOutputPrice) {
        throw new UsageError(`${targetLabel}: pricing fields require an explicit "provider".`);
      }
    } else {
      if (hasSearch) {
        if (typeof entry.search !== "boolean") {
          throw new UsageError(`${targetLabel}: "search" must be a boolean.`);
        }
        search = entry.search;
      }

      try {
        provider = validateProvider(entry.provider, search);
      } catch (err) {
        if (err instanceof UsageError) {
          throw new UsageError(`${targetLabel}: ${err.message}`);
        }
        throw err;
      }

      if (provider === "gemini") {
        validateGeminiEndpoint(endpointUrl, model, targetLabel);
      }
      if (usesResponsesApi(provider) && /\/chat\/completions\/?$/.test(endpointUrl.pathname)) {
        throw new UsageError(`${targetLabel}: this provider requires a Responses endpoint. Use provider "chat" for plain Chat Completions.`);
      }

      if (hasInputPrice !== hasOutputPrice) {
        throw new UsageError(
          `${targetLabel}: "inputUsdPerMillion" and "outputUsdPerMillion" must both be provided or both be omitted.`
        );
      }
      if (hasInputPrice && hasOutputPrice) {
        inputUsdPerMillion = validatePricePerMillion(
          entry.inputUsdPerMillion,
          "inputUsdPerMillion",
          targetLabel
        );
        outputUsdPerMillion = validatePricePerMillion(
          entry.outputUsdPerMillion,
          "outputUsdPerMillion",
          targetLabel
        );
      }
    }

    targets.push({
      platform,
      model,
      endpointUrl,
      keyEnv,
      provider,
      search,
      inputUsdPerMillion,
      outputUsdPerMillion,
    });
  }

  return targets;
}

function parseMatrixPlan(csv: string): RunRow[] {
  const parsedRows = parseRuns(csv, "plan");
  validateNewSessionYes(parsedRows, "matrix");

  const firstRow = parsedRows[0];
  if (firstRow === undefined) {
    throw new UsageError("CSV contains a header row but no data rows.");
  }

  const expectedCampaign = firstRow.campaign_id ?? "";
  const expectedPromptSetVersion = firstRow.prompt_set_version ?? "";
  const expectedPlatform = firstRow.platform ?? "";
  const expectedModel = firstRow.model ?? "";

  for (let i = 0; i < parsedRows.length; i++) {
    const row = parsedRows[i];
    if (row === undefined) {
      continue;
    }
    const rowLabel = `Row ${i + 2} (run_id="${row.run_id ?? ""}")`;
    const productSurface = row.product_surface ?? "";
    if (productSurface !== "api") {
      throw new UsageError(
        `${rowLabel}: matrix requires product_surface="api", got "${productSurface}".`
      );
    }
    if ((row.campaign_id ?? "") !== expectedCampaign) {
      throw new UsageError(
        `${rowLabel}: matrix requires a single campaign_id across all plan rows.`
      );
    }
    if ((row.prompt_set_version ?? "") !== expectedPromptSetVersion) {
      throw new UsageError(
        `${rowLabel}: matrix requires a single prompt_set_version across all plan rows.`
      );
    }
    if (
      (row.platform ?? "") !== expectedPlatform ||
      (row.model ?? "") !== expectedModel
    ) {
      throw new UsageError(
        `${rowLabel}: matrix requires a single input (platform, model) pair across all plan rows.`
      );
    }
  }

  return parsedRows;
}

function inspectTargetApiKey(
  target: ValidatedMatrixTarget,
  env: NodeJS.ProcessEnv
): { keyStatus: "ready" | "missing" | "none"; apiKey: string | undefined } {
  if (target.keyEnv === undefined) {
    // Omitting keyEnv explicitly requests unauthenticated calls and never falls back to GEO_API_KEY.
    return { keyStatus: "none", apiKey: undefined };
  }
  const rawKey = hasOwn(env, target.keyEnv) ? env[target.keyEnv] : undefined;
  if (rawKey === undefined) {
    return { keyStatus: "missing", apiKey: undefined };
  }
  try {
    return { keyStatus: "ready", apiKey: validateApiKeyValue(rawKey, "API key") };
  } catch {
    return { keyStatus: "missing", apiKey: undefined };
  }
}

function resolveTargetApiKeys(
  targets: ValidatedMatrixTarget[],
  env: NodeJS.ProcessEnv
): (string | undefined)[] {
  return targets.map((target, index) => {
    if (target.keyEnv === undefined) {
      // Omitting keyEnv explicitly requests unauthenticated calls and never falls back to GEO_API_KEY.
      return undefined;
    }
    const targetLabel = `Target ${index + 1}`;
    const rawKey = hasOwn(env, target.keyEnv) ? env[target.keyEnv] : undefined;
    if (rawKey === undefined) {
      throw new UsageError(
        `${targetLabel}: required environment variable "${target.keyEnv}" is not set.`
      );
    }
    return validateApiKeyValue(rawKey, `${targetLabel}: API key in "${target.keyEnv}"`);
  });
}

function preflightProviderRequests(
  planRows: RunRow[],
  targets: ValidatedMatrixTarget[],
  apiKeys: (string | undefined)[]
): void {
  const samplePrompt = planRows[0]?.prompt_text ?? "";
  for (let i = 0; i < targets.length; i++) {
    const target = targets[i];
    if (target === undefined || target.provider === undefined) {
      continue;
    }
    const targetLabel = `Target ${i + 1}`;
    try {
      providerRequest(target.provider, target.model, samplePrompt, target.search, apiKeys[i]);
    } catch (err) {
      if (err instanceof UsageError) {
        throw new UsageError(`${targetLabel}: ${err.message}`);
      }
      throw new UsageError(`${targetLabel}: failed to build provider request.`);
    }
  }
}

function expandMatrixExecutions(
  planRows: RunRow[],
  targets: ValidatedMatrixTarget[],
  apiKeys: (string | undefined)[]
): PlannedExecution[] {
  const executions: PlannedExecution[] = [];

  for (let targetIdx = 0; targetIdx < targets.length; targetIdx++) {
    const target = targets[targetIdx];
    if (target === undefined) {
      continue;
    }
    const apiKey = apiKeys[targetIdx];
    const runPrefix = `t${targetIdx + 1}-`;

    for (const planRow of planRows) {
      const row: RunRow = {
        ...planRow,
        platform: target.platform,
        model: target.model,
        run_id: `${runPrefix}${planRow.run_id ?? ""}`,
      };
      if (target.provider !== undefined) {
        // Override search_mode with the target search setting for explicit provider targets so it stays aligned with actual request parameters.
        row.search_mode = target.search ? "on" : "off";
      }

      executions.push({
        row,
        endpointUrl: target.endpointUrl,
        apiKey,
        provider: target.provider,
        search: target.search,
        inputUsdPerMillion: target.inputUsdPerMillion,
        outputUsdPerMillion: target.outputUsdPerMillion,
      });
    }
  }

  return executions;
}

async function createExclusiveOutputDir(
  resolvedOutputDir: string,
  displayOutputDir: string
): Promise<string> {
  // Use lstat first to detect existing directories, files, or dangling symlinks and prevent any overwrite.
  let exists = true;
  try {
    await lstat(resolvedOutputDir);
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    if (code === "ENOENT") {
      exists = false;
    } else {
      throw new UsageError(`Cannot access output directory "${displayOutputDir}".`);
    }
  }

  if (exists) {
    throw new UsageError(
      `Output directory "${displayOutputDir}" already exists. Refusing to overwrite.`
    );
  }

  await mkdir(path.dirname(resolvedOutputDir), { recursive: true });

  // Create the target directory non-recursively as an atomic reservation to prevent concurrent overwrite races.
  try {
    await mkdir(resolvedOutputDir);
  } catch (err) {
    const code = (err as { code?: unknown })?.code;
    if (code === "EEXIST") {
      throw new UsageError(
        `Output directory "${displayOutputDir}" already exists. Refusing to overwrite.`
      );
    }
    throw err;
  }

  const answersDir = path.join(resolvedOutputDir, "answers");
  await mkdir(answersDir);
  return answersDir;
}

async function writeRunsCsv(runsCsvPath: string, rows: RunRow[]): Promise<void> {
  const tmpPath = `${runsCsvPath}.tmp`;
  const serialized = serializeRuns(rows);
  try {
    await writeFile(tmpPath, serialized, "utf8");
    await rename(tmpPath, runsCsvPath);
  } catch (err) {
    await rm(tmpPath, { force: true }).catch(() => {});
    throw err;
  }
}

function classifyNetworkError(err: unknown): string {
  if (typeof err === "object" && err !== null) {
    const cause = (err as { cause?: unknown }).cause;
    if (typeof cause === "object" && cause !== null) {
      const code = (cause as { code?: unknown }).code;
      if (typeof code === "string" && /^[A-Z0-9_]{2,40}$/.test(code)) {
        return `Network error (${code})`;
      }
    }
    const directCode = (err as { code?: unknown }).code;
    if (typeof directCode === "string" && /^[A-Z0-9_]{2,40}$/.test(directCode)) {
      return `Network error (${directCode})`;
    }
  }
  return "Network request failed";
}

function classifyFinishReason(finishReason: unknown): string | null {
  if (finishReason === undefined || finishReason === "stop") {
    return null;
  }
  if (finishReason === null) {
    return "Response incomplete (finish_reason: null)";
  }
  if (finishReason === "length" || finishReason === "max_tokens") {
    return `Response truncated (finish_reason: ${finishReason})`;
  }
  if (finishReason === "content_filter") {
    return "Response blocked (finish_reason: content_filter)";
  }
  if (
    finishReason === "tool_calls" ||
    finishReason === "function_call" ||
    finishReason === "incomplete"
  ) {
    return `Response incomplete (finish_reason: ${finishReason})`;
  }
  if (finishReason === "error") {
    return "Response failed (finish_reason: error)";
  }
  return "Response did not finish normally";
}

function extractCompletionEvidence(bodyText: string): LegacyCallSuccess | CallFailure {
  let payload: unknown;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    return { ok: false, reason: "Invalid JSON response" };
  }

  if (!isPlainObject(payload)) {
    return { ok: false, reason: "Invalid response payload: expected JSON object" };
  }

  if (hasOwn(payload, "error") && payload.error !== null && payload.error !== undefined) {
    return { ok: false, reason: "API returned an error payload" };
  }

  const choices = hasOwn(payload, "choices") ? payload.choices : undefined;
  if (!Array.isArray(choices) || choices.length === 0) {
    return { ok: false, reason: "Response missing choices[0]" };
  }

  const firstChoice: unknown = choices[0];
  if (!isPlainObject(firstChoice)) {
    return { ok: false, reason: "Response choices[0] is invalid" };
  }

  const finishReason = hasOwn(firstChoice, "finish_reason")
    ? firstChoice.finish_reason
    : undefined;
  const finishError = classifyFinishReason(finishReason);
  if (finishError !== null) {
    return { ok: false, reason: finishError };
  }

  const message = hasOwn(firstChoice, "message") ? firstChoice.message : undefined;
  if (!isPlainObject(message)) {
    return { ok: false, reason: "Response missing choices[0].message" };
  }

  const content = hasOwn(message, "content") ? message.content : undefined;
  if (typeof content !== "string" || content.trim().length === 0) {
    return { ok: false, reason: "Response missing non-empty message content" };
  }

  const providerModel =
    hasOwn(payload, "model") && typeof payload.model === "string" && payload.model.trim().length > 0
      ? payload.model
      : undefined;

  const annotations =
    hasOwn(message, "annotations") && message.annotations !== undefined && message.annotations !== null
      ? message.annotations
      : hasOwn(payload, "annotations") &&
          payload.annotations !== undefined &&
          payload.annotations !== null
        ? payload.annotations
        : undefined;

  const citations =
    hasOwn(payload, "citations") && payload.citations !== undefined && payload.citations !== null
      ? payload.citations
      : hasOwn(message, "citations") && message.citations !== undefined && message.citations !== null
        ? message.citations
        : undefined;

  const result: LegacyCallSuccess = { ok: true, kind: "legacy", answer: content };
  if (providerModel !== undefined) {
    result.providerModel = providerModel;
  }
  if (annotations !== undefined) {
    result.annotations = annotations;
  }
  if (citations !== undefined) {
    result.citations = citations;
  }
  return result;
}

async function readBoundedBody(
  response: Response,
  signal: AbortSignal
): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const declaredLengthHeader = response.headers.get("content-length");
  if (declaredLengthHeader !== null) {
    const declaredLength = Number.parseInt(declaredLengthHeader, 10);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_RESPONSE_BYTES) {
      await response.body?.cancel().catch(() => {});
      return { ok: false, reason: "Response body exceeded 2 MiB limit" };
    }
  }

  if (!response.body) {
    return { ok: true, text: "" };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      if (!value) {
        continue;
      }
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: "Response body exceeded 2 MiB limit" };
      }
      chunks.push(value);
    }
  } catch {
    if (signal.aborted) {
      return { ok: false, reason: "Request timed out" };
    }
    return { ok: false, reason: "Response stream terminated unexpectedly" };
  } finally {
    reader.releaseLock();
  }

  return { ok: true, text: Buffer.concat(chunks).toString("utf8") };
}

function normalizeRequestHeaders(headers: Record<string, string>): Record<string, string> {
  const normalized: Record<string, string> = { ...headers };
  const hasAccept = Object.keys(normalized).some((key) => key.toLowerCase() === "accept");
  if (!hasAccept) {
    normalized.accept = "application/json";
  }
  return normalized;
}

function sanitizeProviderError(
  err: unknown,
  fallback: string,
  sensitiveValues: readonly string[]
): string {
  if (!(err instanceof Error)) {
    return fallback;
  }
  const message = err.message.trim();
  if (message.length === 0 || message.length > 200 || CONTROL_CHAR_PATTERN.test(message)) {
    return fallback;
  }
  for (const sensitive of sensitiveValues) {
    if (sensitive.length > 0 && message.includes(sensitive)) {
      return fallback;
    }
  }
  return message;
}

function normalizeTokenCount(value: number | null): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value === 0 ? 0 : value;
}

function roundUsd(value: number): number {
  if (value === 0) {
    return 0;
  }
  return Math.abs(value) < 1e15 ? Number(value.toFixed(12)) : value;
}

function computeEstimatedUsd(
  inputTokens: number | null,
  outputTokens: number | null,
  inputUsdPerMillion: number | undefined,
  outputUsdPerMillion: number | undefined
): number | null {
  if (
    inputTokens === null ||
    outputTokens === null ||
    inputUsdPerMillion === undefined ||
    outputUsdPerMillion === undefined
  ) {
    return null;
  }
  return roundUsd(
    (inputTokens * inputUsdPerMillion + outputTokens * outputUsdPerMillion) / 1_000_000
  );
}

async function postJsonRequest(
  endpointUrl: URL,
  headers: Record<string, string>,
  body: Record<string, unknown>,
  timeoutMs: number
): Promise<TransportResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const requestBody = JSON.stringify(body);

    let response: Response;
    try {
      response = await fetch(endpointUrl.href, {
        method: "POST",
        headers,
        body: requestBody,
        redirect: "manual",
        signal: controller.signal,
      });
    } catch (err) {
      if (controller.signal.aborted) {
        return { ok: false, reason: "Request timed out" };
      }
      return { ok: false, reason: classifyNetworkError(err) };
    }

    if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400)) {
      await response.body?.cancel().catch(() => {});
      return {
        ok: false,
        reason: `Redirect response rejected (HTTP ${response.status})`,
      };
    }

    if (response.status < 200 || response.status >= 300) {
      // Discard error response bodies to avoid writing server output or echoed credentials into artifacts.
      await response.body?.cancel().catch(() => {});
      return { ok: false, reason: `HTTP ${response.status} error` };
    }

    const contentType = response.headers.get("content-type") ?? "";
    const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    if (mediaType === "text/event-stream") {
      await response.body?.cancel().catch(() => {});
      return { ok: false, reason: "Streaming response not supported" };
    }

    const bodyResult = await readBoundedBody(response, controller.signal);
    if (!bodyResult.ok) {
      return bodyResult;
    }

    return { ok: true, bodyText: bodyResult.text };
  } finally {
    clearTimeout(timer);
  }
}

async function executeLegacyRun(
  endpointUrl: URL,
  model: string,
  promptText: string,
  apiKey: string | undefined,
  timeoutMs: number
): Promise<LegacyCallSuccess | CallFailure> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json",
  };
  if (apiKey !== undefined) {
    headers.authorization = `Bearer ${apiKey}`;
  }

  // Send strictly model and a single user message with no extra parameters and no automatic retries.
  const transport = await postJsonRequest(
    endpointUrl,
    headers,
    {
      model,
      messages: [{ role: "user", content: promptText }],
    },
    timeoutMs
  );
  if (!transport.ok) {
    return transport;
  }

  return extractCompletionEvidence(transport.bodyText);
}

async function executeProviderRun(
  provider: Provider,
  endpointUrl: URL,
  model: string,
  promptText: string,
  search: boolean,
  apiKey: string | undefined,
  timeoutMs: number
): Promise<ProviderCallSuccess | CallFailure> {
  const sensitiveValues: string[] = [endpointUrl.href, endpointUrl.hostname];
  if (apiKey !== undefined) {
    sensitiveValues.push(apiKey);
  }
  if (promptText.length >= 8) {
    sensitiveValues.push(promptText);
  }

  let builtRequest: { headers: Record<string, string>; body: Record<string, unknown> };
  try {
    builtRequest = providerRequest(provider, model, promptText, search, apiKey);
  } catch (err) {
    return {
      ok: false,
      reason: sanitizeProviderError(err, "Provider request configuration error", sensitiveValues),
    };
  }

  const transport = await postJsonRequest(
    endpointUrl,
    normalizeRequestHeaders(builtRequest.headers),
    builtRequest.body,
    timeoutMs
  );
  if (!transport.ok) {
    return transport;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(transport.bodyText);
  } catch {
    return { ok: false, reason: "Invalid JSON response" };
  }

  try {
    const evidence = providerEvidence(provider, payload);
    return { ok: true, kind: "provider", provider, evidence };
  } catch (err) {
    return {
      ok: false,
      reason: sanitizeProviderError(err, "Invalid provider response", sensitiveValues),
    };
  }
}

async function executeCollection(
  executions: PlannedExecution[],
  resolvedOutputDir: string,
  displayOutputDir: string,
  timeoutMs: number,
  includePlatformInEvidence: boolean,
  trackExplicitUsage: boolean
): Promise<CollectSummary> {
  const answersDir = await createExclusiveOutputDir(resolvedOutputDir, displayOutputDir);
  const runsCsvPath = path.join(resolvedOutputDir, "runs.csv");

  const rows: RunRow[] = executions.map(({ row }) => ({
    ...row,
    run_at: "",
    run_status: "not_run",
    answer_evidence_path: "",
    review_notes: "",
  }));

  // Write the initial not_run plan sheet to disk before the first request so interrupted runs remain traceable.
  await writeRunsCsv(runsCsvPath, rows);

  let succeeded = 0;
  let failed = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let reportedRuns = 0;
  let totalEstimatedUsd = 0;
  let pricedRuns = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const execution = executions[i];
    if (row === undefined || execution === undefined) {
      continue;
    }

    const model = row.model ?? "";
    const promptText = row.prompt_text ?? "";
    const result: CallResult =
      execution.provider !== undefined
        ? await executeProviderRun(
            execution.provider,
            execution.endpointUrl,
            model,
            promptText,
            execution.search,
            execution.apiKey,
            timeoutMs
          )
        : await executeLegacyRun(
            execution.endpointUrl,
            model,
            promptText,
            execution.apiKey,
            timeoutMs
          );
    const timestamp = new Date().toISOString();

    if (result.ok) {
      const fileName = `${String(i + 1).padStart(4, "0")}.json`;
      const relativeEvidencePath = `answers/${fileName}`;

      if (result.kind === "legacy") {
        const artifact: Record<string, unknown> = {
          run_id: row.run_id ?? "",
          prompt_id: row.prompt_id ?? "",
        };
        if (includePlatformInEvidence) {
          artifact.platform = row.platform ?? "";
        }
        artifact.model = model;
        if (result.providerModel !== undefined) {
          artifact.provider_model = result.providerModel;
        }
        artifact.timestamp = timestamp;
        artifact.answer = result.answer;
        if (result.annotations !== undefined) {
          artifact.annotations = result.annotations;
        }
        if (result.citations !== undefined) {
          artifact.citations = result.citations;
        }

        await writeFile(
          path.join(answersDir, fileName),
          `${JSON.stringify(artifact, null, 2)}\n`,
          "utf8"
        );

        // Keep manual review columns blank so measure requires human review first.
        row.run_at = timestamp;
        row.run_status = "valid";
        row.answer_evidence_path = relativeEvidencePath;
        row.review_notes = "";
      } else {
        const { evidence } = result;
        const inputTokens = normalizeTokenCount(evidence.inputTokens);
        const outputTokens = normalizeTokenCount(evidence.outputTokens);
        const estimatedUsd = computeEstimatedUsd(
          inputTokens,
          outputTokens,
          execution.inputUsdPerMillion,
          execution.outputUsdPerMillion
        );

        const artifact: Record<string, unknown> = {
          run_id: row.run_id ?? "",
          prompt_id: row.prompt_id ?? "",
        };
        if (includePlatformInEvidence) {
          artifact.platform = row.platform ?? "";
        }
        artifact.model = model;
        if (evidence.providerModel !== undefined) {
          artifact.provider_model = evidence.providerModel;
        }
        artifact.provider = result.provider;
        artifact.search_requested = execution.search;
        artifact.search_triggered = evidence.searchTriggered;
        artifact.timestamp = timestamp;
        artifact.answer = evidence.answer;
        artifact.citation_urls = [...evidence.citationUrls];
        artifact.source_urls = [...evidence.sourceUrls];
        artifact.usage = {
          inputTokens,
          outputTokens,
          estimatedUsd,
        };

        await writeFile(
          path.join(answersDir, fileName),
          `${JSON.stringify(artifact, null, 2)}\n`,
          "utf8"
        );

        // Auto-populate only objective API evidence (search trigger state and citation links) while leaving manual review columns blank.
        row.run_at = timestamp;
        row.run_status = "valid";
        row.search_or_ai_triggered = evidence.searchTriggered;
        row.citation_urls = evidence.citationUrls.join("|");
        row.answer_evidence_path = relativeEvidencePath;
        row.review_notes = "";

        if (inputTokens !== null && outputTokens !== null) {
          totalInputTokens += inputTokens;
          totalOutputTokens += outputTokens;
          reportedRuns++;
          if (estimatedUsd !== null) {
            totalEstimatedUsd += estimatedUsd;
            pricedRuns++;
          }
        }
      }

      succeeded++;
    } else {
      row.run_at = timestamp;
      row.run_status = "error";
      row.answer_evidence_path = "";
      row.review_notes = result.reason;
      failed++;
    }

    await writeRunsCsv(runsCsvPath, rows);
  }

  const summary: CollectSummary = {
    total: rows.length,
    succeeded,
    failed,
  };
  if (trackExplicitUsage) {
    summary.usage = {
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      reportedRuns,
      estimatedUsd: pricedRuns > 0 ? roundUsd(totalEstimatedUsd) : null,
      pricedRuns,
    };
  }
  return summary;
}

export async function collectRuns(
  csv: string,
  options: CollectOptions
): Promise<CollectSummary> {
  const { endpointUrl, resolvedOutputDir, apiKey, timeoutMs } = validateOptions(options);

  // Validate the entire plan sheet before making any network request or creating directories.
  const parsedRows = parseRuns(csv, "plan");
  validateNewSessionYes(parsedRows, "collect");

  const executions: PlannedExecution[] = parsedRows.map((row) => ({
    row,
    endpointUrl,
    apiKey,
    provider: undefined,
    search: false,
    inputUsdPerMillion: undefined,
    outputUsdPerMillion: undefined,
  }));

  return executeCollection(
    executions,
    resolvedOutputDir,
    options.outputDir,
    timeoutMs,
    false,
    false
  );
}

export function previewMatrix(csv: string, targetsJson: string): MatrixPreview {
  const planRows = parseMatrixPlan(csv);
  const targets = parseMatrixTargets(targetsJson);

  return {
    total: planRows.length * targets.length,
    targets: targets.map((target) => {
      const item: MatrixTargetPreview = {
        platform: target.platform,
        model: target.model,
        requests: planRows.length,
      };
      if (target.provider !== undefined) {
        item.provider = target.provider;
        item.search = target.search;
      }
      return item;
    }),
  };
}

export async function collectMatrix(
  csv: string,
  targetsJson: string,
  options: CollectMatrixOptions
): Promise<CollectSummary> {
  const { resolvedOutputDir, env, timeoutMs } = validateMatrixOptions(options);

  // Validate the plan sheet, target config, and all auth keys before making any network request or creating directories.
  const planRows = parseMatrixPlan(csv);
  const targets = parseMatrixTargets(targetsJson);
  const apiKeys = resolveTargetApiKeys(targets, env);
  preflightProviderRequests(planRows, targets, apiKeys);
  const executions = expandMatrixExecutions(planRows, targets, apiKeys);
  const hasExplicitTargets = targets.some((target) => target.provider !== undefined);

  return executeCollection(
    executions,
    resolvedOutputDir,
    options.outputDir,
    timeoutMs,
    true,
    hasExplicitTargets
  );
}

export async function probeTargets(
  targetsJson: string,
  options?: { live?: boolean; env?: NodeJS.ProcessEnv; timeoutMs?: number }
): Promise<ProbeItem[]> {
  let live = false;
  let env: NodeJS.ProcessEnv = process.env;
  let rawTimeoutMs: unknown;

  if (options !== undefined) {
    if (!isPlainObject(options)) {
      throw new UsageError("Probe options must be an object when provided.");
    }
    if (options.live !== undefined) {
      if (typeof options.live !== "boolean") {
        throw new UsageError('Probe option "live" must be a boolean.');
      }
      live = options.live;
    }
    if (options.env !== undefined) {
      if (!isPlainObject(options.env)) {
        throw new UsageError("Environment map must be an object when provided.");
      }
      env = options.env;
    }
    rawTimeoutMs = options.timeoutMs;
  }

  const timeoutMs = validateTimeoutMs(rawTimeoutMs);

  // Validate all target configs before sending any probe request.
  const targets = parseMatrixTargets(targetsJson);
  const items: ProbeItem[] = [];

  for (const target of targets) {
    const effectiveProvider: Provider = target.provider ?? "chat";
    const { keyStatus, apiKey } = inspectTargetApiKey(target, env);

    if (!live) {
      items.push({
        platform: target.platform,
        model: target.model,
        provider: effectiveProvider,
        search: target.search,
        keyStatus,
        status: "offline",
        searchTriggered: "unknown",
        citations: 0,
      });
      continue;
    }

    if (keyStatus === "missing") {
      items.push({
        platform: target.platform,
        model: target.model,
        provider: effectiveProvider,
        search: target.search,
        keyStatus,
        status: "skipped",
        searchTriggered: "unknown",
        citations: 0,
      });
      continue;
    }

    // Send only a fixed minimal prompt during probing without relying on a customer plan sheet or writing any files to disk.
    const promptText = target.search ? PROBE_SEARCH_PROMPT : PROBE_BASIC_PROMPT;
    const result = await executeProviderRun(
      effectiveProvider,
      target.endpointUrl,
      target.model,
      promptText,
      target.search,
      apiKey,
      timeoutMs
    );

    if (result.ok) {
      items.push({
        platform: target.platform,
        model: target.model,
        provider: effectiveProvider,
        search: target.search,
        keyStatus,
        status: "ok",
        searchTriggered: result.evidence.searchTriggered,
        citations: result.evidence.citationUrls.length,
      });
    } else {
      items.push({
        platform: target.platform,
        model: target.model,
        provider: effectiveProvider,
        search: target.search,
        keyStatus,
        status: "error",
        searchTriggered: "unknown",
        citations: 0,
        error: result.reason,
      });
    }
  }

  return items;
}
