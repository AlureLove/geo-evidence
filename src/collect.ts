import { lstat, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseRuns, serializeRuns } from "./runs.js";
import type { RunRow } from "./runs.js";
import { UsageError } from "./types.js";

const DEFAULT_TIMEOUT_MS = 60_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024; // 2 MiB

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

  if (typeof options.outputDir !== "string" || options.outputDir.trim().length === 0) {
    throw new UsageError("Output directory is required.");
  }

  let apiKey: string | undefined;
  if (options.apiKey !== undefined) {
    if (typeof options.apiKey !== "string" || options.apiKey.trim().length === 0) {
      throw new UsageError("API key must be a non-empty string when provided.");
    }
    if (options.apiKey.includes("\r") || options.apiKey.includes("\n")) {
      throw new UsageError("API key must not contain newline characters.");
    }
    apiKey = options.apiKey;
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new UsageError("timeoutMs must be a positive finite number.");
  }

  return {
    endpointUrl,
    resolvedOutputDir: path.resolve(options.outputDir),
    apiKey,
    timeoutMs,
  };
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

export async function collectRuns(
  csv: string,
  options: CollectOptions
): Promise<CollectSummary> {
  const { endpointUrl, resolvedOutputDir, apiKey, timeoutMs } = validateOptions(options);

  // 发起任何网络请求或创建目录前，先完整校验整份计划表
  const parsedRows = parseRuns(csv, "plan");
  for (let i = 0; i < parsedRows.length; i++) {
    const row = parsedRows[i];
    if (row === undefined) {
      continue;
    }
    const newSession = row.new_session ?? "";
    if (newSession !== "yes") {
      throw new UsageError(
        `Row ${i + 2} (run_id="${row.run_id ?? ""}"): collect requires new_session="yes", got "${newSession}".`
      );
    }
  }

  const answersDir = await createExclusiveOutputDir(resolvedOutputDir, options.outputDir);
  const runsCsvPath = path.join(resolvedOutputDir, "runs.csv");

  const rows: RunRow[] = parsedRows.map((row) => ({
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
    if (row === undefined) {
      continue;
    }

    const model = row.model ?? "";
    const promptText = row.prompt_text ?? "";
    const result = await executeSingleRun(endpointUrl, model, promptText, apiKey, timeoutMs);
    const timestamp = new Date().toISOString();

    if (result.ok) {
      const fileName = `${String(i + 1).padStart(4, "0")}.json`;
      const relativeEvidencePath = `answers/${fileName}`;

      const artifact: Record<string, unknown> = {
        run_id: row.run_id ?? "",
        prompt_id: row.prompt_id ?? "",
        model,
      };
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
