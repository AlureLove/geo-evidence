import { lstat, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseRuns, serializeRuns } from "./runs.js";
import type { RunRow } from "./runs.js";
import { UsageError } from "./types.js";

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB
const MATRIX_KEY_ENV_PATTERN = /^GEO_[A-Z0-9_]+_API_KEY$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
const ALLOWED_MATRIX_TARGET_KEYS = new Set(["platform", "model", "endpoint", "keyEnv"]);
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
}

export interface MatrixTargetPreview {
  platform: string;
  model: string;
  requests: number;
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

interface ValidatedMatrixTarget {
  platform: string;
  model: string;
  endpointUrl: URL;
  keyEnv: string | undefined;
}

interface PlannedExecution {
  row: RunRow;
  endpointUrl: URL;
  apiKey: string | undefined;
}

interface CallSuccess {
  ok: true;
  answer: string;
  providerModel?: string;
  annotations?: unknown;
  citations?: unknown;
}

interface CallFailure {
  ok: false;
  reason: string;
}

type CallResult = CallSuccess | CallFailure;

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

  // 先检查原始串中的 authority、query 和 fragment，避免在错误信息中回显凭据或 token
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

function parseMatrixTargets(targetsJson: string): ValidatedMatrixTarget[] {
  if (typeof targetsJson !== "string") {
    throw new UsageError("Targets JSON must be a string.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(targetsJson);
  } catch {
    // 不透传 JSON.parse 原始错误信息，避免回显包含凭据或 URL 的文本片段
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

    targets.push({ platform, model, endpointUrl, keyEnv });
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

function resolveTargetApiKeys(
  targets: ValidatedMatrixTarget[],
  env: NodeJS.ProcessEnv
): (string | undefined)[] {
  return targets.map((target, index) => {
    if (target.keyEnv === undefined) {
      // 未配置 keyEnv 明确表示无鉴权请求，绝不回退读取 GEO_API_KEY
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
      executions.push({
        row: {
          ...planRow,
          platform: target.platform,
          model: target.model,
          run_id: `${runPrefix}${planRow.run_id ?? ""}`,
        },
        endpointUrl: target.endpointUrl,
        apiKey,
      });
    }
  }

  return executions;
}

async function createExclusiveOutputDir(
  resolvedOutputDir: string,
  displayOutputDir: string
): Promise<string> {
  // 先用 lstat 捕获已有目录、文件或悬空软链接，避免任何覆盖行为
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

  // 非递归创建目标目录作为原子占位，防止并发竞态覆盖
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

function extractCompletionEvidence(bodyText: string): CallResult {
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

  const result: CallSuccess = { ok: true, answer: content };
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

async function executeSingleRun(
  endpointUrl: URL,
  model: string,
  promptText: string,
  apiKey: string | undefined,
  timeoutMs: number
): Promise<CallResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  try {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json",
    };
    if (apiKey !== undefined) {
      headers.authorization = `Bearer ${apiKey}`;
    }

    // 严格只发送 model 与单条 user message，不附加任何其他参数，也不自动重试
    const requestBody = JSON.stringify({
      model,
      messages: [{ role: "user", content: promptText }],
    });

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
      // 丢弃错误响应体，避免将服务端返回内容或回显的凭据写入产物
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

    return extractCompletionEvidence(bodyResult.text);
  } finally {
    clearTimeout(timer);
  }
}

async function executeCollection(
  executions: PlannedExecution[],
  resolvedOutputDir: string,
  displayOutputDir: string,
  timeoutMs: number,
  includePlatformInEvidence: boolean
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

  // 首次请求前先落盘初始 not_run 计划表，确保中途中断也可追溯
  await writeRunsCsv(runsCsvPath, rows);

  let succeeded = 0;
  let failed = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const execution = executions[i];
    if (row === undefined || execution === undefined) {
      continue;
    }

    const model = row.model ?? "";
    const promptText = row.prompt_text ?? "";
    const result = await executeSingleRun(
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

      // 保持人工复核列为空，强制经过人工复核后才能通过 measure
      row.run_at = timestamp;
      row.run_status = "valid";
      row.answer_evidence_path = relativeEvidencePath;
      row.review_notes = "";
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

  return {
    total: rows.length,
    succeeded,
    failed,
  };
}

export async function collectRuns(
  csv: string,
  options: CollectOptions
): Promise<CollectSummary> {
  const { endpointUrl, resolvedOutputDir, apiKey, timeoutMs } = validateOptions(options);

  // 发起任何网络请求或创建目录前，先完整校验整份计划表
  const parsedRows = parseRuns(csv, "plan");
  validateNewSessionYes(parsedRows, "collect");

  const executions: PlannedExecution[] = parsedRows.map((row) => ({
    row,
    endpointUrl,
    apiKey,
  }));

  return executeCollection(executions, resolvedOutputDir, options.outputDir, timeoutMs, false);
}

export function previewMatrix(csv: string, targetsJson: string): MatrixPreview {
  const planRows = parseMatrixPlan(csv);
  const targets = parseMatrixTargets(targetsJson);

  return {
    total: planRows.length * targets.length,
    targets: targets.map((target) => ({
      platform: target.platform,
      model: target.model,
      requests: planRows.length,
    })),
  };
}

export async function collectMatrix(
  csv: string,
  targetsJson: string,
  options: CollectMatrixOptions
): Promise<CollectSummary> {
  const { resolvedOutputDir, env, timeoutMs } = validateMatrixOptions(options);

  // 发起任何网络请求或创建目录前，完整校验计划表、目标配置以及全部鉴权密钥
  const planRows = parseMatrixPlan(csv);
  const targets = parseMatrixTargets(targetsJson);
  const apiKeys = resolveTargetApiKeys(targets, env);
  const executions = expandMatrixExecutions(planRows, targets, apiKeys);

  return executeCollection(executions, resolvedOutputDir, options.outputDir, timeoutMs, true);
}
