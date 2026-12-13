import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  providerEvidence,
  providerRequest,
  validateProvider,
} from "../dist/providers.js";
import { UsageError } from "../dist/types.js";

describe("validateProvider", () => {
  it("accepts all 11 explicit providers and enforces boolean search", () => {
    const searchCapable = [
      "openai",
      "xai",
      "deepseek",
      "qwen",
      "perplexity",
      "doubao",
      "hunyuan",
      "gemini",
      "anthropic",
      "kimi",
    ];
    for (const p of searchCapable) {
      assert.equal(validateProvider(p, false), p);
      assert.equal(validateProvider(p, true), p);
    }

    assert.equal(validateProvider("chat", false), "chat");
  });

  it("rejects search=true for chat with UsageError", () => {
    assert.throws(() => validateProvider("chat", true), UsageError);
  });

  it("rejects invalid provider or non-boolean search without leaking raw values", () => {
    const secret = "sk-secret-provider-xyz";
    assert.throws(
      () => validateProvider(secret, false),
      (err) => err instanceof UsageError && !err.message.includes(secret)
    );
    assert.throws(() => validateProvider(undefined, false), UsageError);
    assert.throws(() => validateProvider("OpenAI", false), UsageError);
    assert.throws(() => validateProvider("", false), UsageError);
    assert.throws(() => validateProvider("openai", undefined), UsageError);
    assert.throws(() => validateProvider("openai", "true"), UsageError);
    assert.throws(() => validateProvider("openai", 1), UsageError);
  });
});

describe("providerRequest", () => {
  it("builds Responses API requests for openai, xai, qwen, perplexity, kimi and deepseek", () => {
    for (const p of ["openai", "xai", "qwen", "perplexity", "kimi"]) {
      const noSearch = providerRequest(p, "m-1", "hello", false, "k-1");
      assert.equal(noSearch.headers["content-type"], "application/json");
      assert.equal(noSearch.headers.authorization, "Bearer k-1");
      assert.deepEqual(noSearch.body, { model: "m-1", input: "hello" });
      assert.equal("tools" in noSearch.body, false);

      const withSearch = providerRequest(p, "m-1", "hello", true, "k-1");
      assert.deepEqual(withSearch.body, {
        model: "m-1",
        input: "hello",
        tools: [{ type: "web_search" }],
        ...(p === "openai" || p === "kimi" ? { include: ["web_search_call.action.sources"] } : {}),
      });
    }

    const dsNoSearch = providerRequest("deepseek", "deepseek-chat", "hi", false);
    assert.equal("authorization" in dsNoSearch.headers, false);
    assert.deepEqual(dsNoSearch.body, { model: "deepseek-chat", input: "hi" });

    const dsSearch = providerRequest("deepseek", "deepseek-chat", "hi", true, "k-ds");
    assert.equal(dsSearch.headers.authorization, "Bearer k-ds");
    assert.deepEqual(dsSearch.body, {
      model: "deepseek-chat",
      input: "hi",
      tools: [{ type: "deepseek_web_search" }],
    });
  });

  it("builds Chat Completions requests for doubao, hunyuan, and chat", () => {
    const doubaoOff = providerRequest("doubao", "doubao-pro", "q", false, "k-d");
    assert.equal(doubaoOff.headers.authorization, "Bearer k-d");
    assert.deepEqual(doubaoOff.body, {
      model: "doubao-pro",
      messages: [{ role: "user", content: "q" }],
    });
    assert.equal("web_search_options" in doubaoOff.body, false);

    const doubaoOn = providerRequest("doubao", "doubao-pro", "q", true, "k-d");
    assert.deepEqual(doubaoOn.body, {
      model: "doubao-pro",
      messages: [{ role: "user", content: "q" }],
      web_search_options: {},
    });

    const hunyuanOff = providerRequest("hunyuan", "hunyuan-turbo", "q", false, "k-h");
    assert.deepEqual(hunyuanOff.body, {
      model: "hunyuan-turbo",
      messages: [{ role: "user", content: "q" }],
    });
    assert.equal("enable_enhancement" in hunyuanOff.body, false);

    const hunyuanOn = providerRequest("hunyuan", "hunyuan-turbo", "q", true, "k-h");
    assert.deepEqual(hunyuanOn.body, {
      model: "hunyuan-turbo",
      messages: [{ role: "user", content: "q" }],
      enable_enhancement: true,
      search_info: true,
      citation: true,
    });

    for (const p of ["chat"]) {
      const req = providerRequest(p, "plain-model", "q", false, "k-p");
      assert.equal(req.headers.authorization, "Bearer k-p");
      assert.deepEqual(req.body, {
        model: "plain-model",
        messages: [{ role: "user", content: "q" }],
      });
      assert.throws(() => providerRequest(p, "plain-model", "q", true, "k-p"), UsageError);
    }
  });

  it("builds Gemini GenerateContent requests using x-goog-api-key only", () => {
    const off = providerRequest("gemini", "gemini-2.5-flash", "hello", false, "k-g");
    assert.equal(off.headers["content-type"], "application/json");
    assert.equal(off.headers["x-goog-api-key"], "k-g");
    assert.equal("authorization" in off.headers, false);
    assert.deepEqual(off.body, {
      contents: [{ role: "user", parts: [{ text: "hello" }] }],
    });
    assert.equal("tools" in off.body, false);

    const on = providerRequest("gemini", "gemini-2.5-flash", "hello", true, "k-g");
    assert.deepEqual(on.body, {
      contents: [{ role: "user", parts: [{ text: "hello" }] }],
      tools: [{ google_search: {} }],
    });

    const noKey = providerRequest("gemini", "gemini-2.5-flash", "hello", false);
    assert.equal("x-goog-api-key" in noKey.headers, false);
  });

  it("builds Anthropic Messages requests with x-api-key and anthropic-version", () => {
    const off = providerRequest("anthropic", "claude-sonnet-4-5", "hello", false, "k-a");
    assert.equal(off.headers["content-type"], "application/json");
    assert.equal(off.headers["x-api-key"], "k-a");
    assert.equal(off.headers["anthropic-version"], "2023-06-01");
    assert.equal("authorization" in off.headers, false);
    assert.deepEqual(off.body, {
      model: "claude-sonnet-4-5",
      max_tokens: 4096,
      messages: [{ role: "user", content: "hello" }],
    });
    assert.equal("tools" in off.body, false);

    const on = providerRequest("anthropic", "claude-sonnet-4-5", "hello", true, "k-a");
    assert.deepEqual(on.body, {
      model: "claude-sonnet-4-5",
      max_tokens: 4096,
      messages: [{ role: "user", content: "hello" }],
      tools: [{ type: "web_search_20250305", name: "web_search" }],
    });
  });

  it("rejects invalid apiKey without echoing secret", () => {
    assert.throws(() => providerRequest("openai", "gpt-5", "hi", false, ""), UsageError);
    assert.throws(
      () => providerRequest("openai", "gpt-5", "hi", false, "sk-bad\r\nkey"),
      (err) => err instanceof UsageError && !err.message.includes("sk-bad")
    );
  });
});

describe("providerEvidence — Responses API", () => {
  it("extracts output_text, direct/nested annotations, root citations, and retrieved sources separately", () => {
    const payload = {
      model: "gpt-5.2-2026-01-01",
      status: "completed",
      output: [
        {
          type: "reasoning",
          summary: [{ type: "summary_text", text: "Internal thought https://thought.example/a" }],
        },
        {
          type: "web_search_call",
          status: "completed",
          action: {
            type: "search",
            sources: [
              { type: "url", url: "https://source.example/one" },
              { type: "url", url: "https://cited.example/direct" },
            ],
          },
        },
        {
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "  Leading and trailing whitespace\n",
              annotations: [
                { type: "url_citation", url: "https://cited.example/direct" },
                {
                  type: "url_citation",
                  url_citation: { url: "https://cited.example/nested" },
                },
                { type: "file_citation", file_id: "file_1" },
              ],
            },
          ],
        },
      ],
      citations: ["https://cited.example/direct", "https://cited.example/root"],
      usage: { input_tokens: 120, output_tokens: 45 },
    };

    const ev = providerEvidence("openai", payload);
    assert.deepEqual(ev, {
      answer: "  Leading and trailing whitespace\n",
      providerModel: "gpt-5.2-2026-01-01",
      citationUrls: [
        "https://cited.example/direct",
        "https://cited.example/nested",
        "https://cited.example/root",
      ],
      sourceUrls: [
        "https://source.example/one",
        "https://cited.example/direct",
      ],
      searchTriggered: "yes",
      inputTokens: 120,
      outputTokens: 45,
    });
  });

  it("handles Perplexity Agent API search_results as sources only", () => {
    const payload = {
      model: "perplexity/sonar-agent",
      status: "completed",
      output: [
        {
          type: "search_results",
          queries: ["acme docs"],
          results: [
            { title: "Acme", url: "https://acme.example/docs" },
            { title: "Blog", url: "https://blog.example/post" },
          ],
        },
        {
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "Acme builds tools.",
              annotations: [{ type: "url_citation", url: "https://acme.example/docs" }],
            },
          ],
        },
      ],
      usage: { input_tokens: 80, output_tokens: 20 },
    };

    const ev = providerEvidence("perplexity", payload);
    assert.deepEqual(ev.citationUrls, ["https://acme.example/docs"]);
    assert.deepEqual(ev.sourceUrls, [
      "https://acme.example/docs",
      "https://blog.example/post",
    ]);
    assert.equal(ev.searchTriggered, "yes");
  });

  it("marks searchTriggered unknown when no search events or zero counters exist", () => {
    const payload = {
      model: "grok-4",
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "See https://inline-untrusted.example/page for info.",
            },
          ],
        },
      ],
      usage: { input_tokens: 10, output_tokens: 12 },
    };

    const ev = providerEvidence("xai", payload);
    assert.deepEqual(ev.citationUrls, []);
    assert.deepEqual(ev.sourceUrls, []);
    assert.equal(ev.searchTriggered, "unknown");
  });

  it("rejects incomplete/failed status, failed web_search_call, and reasoning-only output", () => {
    assert.throws(
      () =>
        providerEvidence("openai", {
          status: "incomplete",
          output: [
            { type: "message", content: [{ type: "output_text", text: "partial" }] },
          ],
        }),
      /incomplete/i
    );

    assert.throws(
      () =>
        providerEvidence("deepseek", {
          status: "completed",
          output: [
            { type: "web_search_call", status: "failed" },
            { type: "message", content: [{ type: "output_text", text: "answer" }] },
          ],
        }),
      /failed/i
    );

    assert.throws(
      () =>
        providerEvidence("qwen", {
          status: "completed",
          output: [{ type: "reasoning", summary: [{ type: "summary_text", text: "only thought" }] }],
        }),
      /answer/i
    );

    const rawSecret = "secret_status_token_999";
    assert.throws(
      () =>
        providerEvidence("openai", {
          status: rawSecret,
          output: [{ type: "message", content: [{ type: "output_text", text: "ok" }] }],
        }),
      (err) => err instanceof Error && !err.message.includes(rawSecret)
    );
  });
});

describe("providerEvidence — Chat Completions (doubao, hunyuan, chat)", () => {
  it("parses doubao annotations and explicit web_search usage counter (positive and zero)", () => {
    const withSearch = providerEvidence("doubao", {
      model: "doubao-1-5-pro",
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: "  Doubao answer with https://ignored.example/in-body  ",
            reasoning_content: "secret chain of thought",
            annotations: [
              {
                type: "url_citation",
                url_citation: { url: "https://cited.example/doubao" },
              },
            ],
          },
        },
      ],
      usage: {
        prompt_tokens: 50,
        completion_tokens: 25,
        tool_usage: { web_search: 2 },
      },
    });
    assert.deepEqual(withSearch, {
      answer: "  Doubao answer with https://ignored.example/in-body  ",
      providerModel: "doubao-1-5-pro",
      citationUrls: ["https://cited.example/doubao"],
      sourceUrls: [],
      searchTriggered: "yes",
      inputTokens: 50,
      outputTokens: 25,
    });

    const zeroSearch = providerEvidence("doubao", {
      model: "doubao-1-5-pro",
      choices: [{ finish_reason: "stop", message: { content: "No search needed." } }],
      usage: {
        prompt_tokens: 20,
        completion_tokens: 10,
        tool_usage: { web_search: 0 },
      },
    });
    assert.equal(zeroSearch.searchTriggered, "no");
    assert.deepEqual(zeroSearch.citationUrls, []);
  });

  it("treats hunyuan search_info lists as sourceUrls only and separates explicit citations", () => {
    const ev = providerEvidence("hunyuan", {
      model: "hunyuan-turbo",
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: "Hunyuan answer mentioning https://text-only.example/x",
          },
        },
      ],
      search_info: {
        search_results: [
          { index: 1, title: "Doc 1", url: "https://source.example/1" },
          { index: 2, title: "Doc 2", url: "https://source.example/2" },
        ],
      },
      citations: ["https://source.example/1"],
      usage: { prompt_tokens: 30, completion_tokens: 15 },
    });

    assert.deepEqual(ev.citationUrls, ["https://source.example/1"]);
    assert.deepEqual(ev.sourceUrls, [
      "https://source.example/1",
      "https://source.example/2",
    ]);
    assert.equal(ev.searchTriggered, "yes");
  });

  it("handles generic chat with unknown searchTriggered and rejects bad finish_reason", () => {
    const ev = providerEvidence("chat", {
      model: "moonshot-v1-8k",
      choices: [
        {
          finish_reason: "stop",
          message: {
            content: "Plain answer https://body.example/not-a-citation",
            reasoning_content: "ignored",
          },
        },
      ],
      usage: { prompt_tokens: 11, completion_tokens: 7 },
    });
    assert.deepEqual(ev.citationUrls, []);
    assert.deepEqual(ev.sourceUrls, []);
    assert.equal(ev.searchTriggered, "unknown");

    assert.throws(
      () =>
        providerEvidence("chat", {
          choices: [{ finish_reason: "length", message: { content: "cut off" } }],
        }),
      /truncated/i
    );

    assert.throws(
      () =>
        providerEvidence("chat", {
          choices: [{ finish_reason: "stop", message: { content: "   \n  " } }],
        }),
      /answer/i
    );
  });
});

describe("providerEvidence — Gemini", () => {
  it("excludes thought parts, maps groundingChunks to sourceUrls, and cites only referenced indices", () => {
    const payload = {
      modelVersion: "gemini-2.5-flash-001",
      candidates: [
        {
          finishReason: "STOP",
          content: {
            parts: [
              { thought: true, text: "Thinking about https://thought.example/1" },
              { text: "  Hello " },
              { text: "world  " },
            ],
          },
          groundingMetadata: {
            webSearchQueries: ["acme corp"],
            groundingChunks: [
              { web: { uri: "https://user:pass@bad.example/cred" } },
              { web: { uri: "https://source.example/cited" } },
              { web: { uri: "https://source.example/uncited" } },
            ],
            groundingSupports: [
              { groundingChunkIndices: [0, 1, 99, -1] },
              { groundingChunkIndices: [1] },
            ],
          },
        },
      ],
      usageMetadata: {
        promptTokenCount: 64,
        candidatesTokenCount: 32,
      },
    };

    const ev = providerEvidence("gemini", payload);
    assert.deepEqual(ev, {
      answer: "  Hello world  ",
      providerModel: "gemini-2.5-flash-001",
      citationUrls: ["https://source.example/cited"],
      sourceUrls: [
        "https://source.example/cited",
        "https://source.example/uncited",
      ],
      searchTriggered: "yes",
      inputTokens: 64,
      outputTokens: 32,
    });
  });

  it("returns searchTriggered unknown without groundingMetadata and rejects truncated or thought-only responses", () => {
    const ev = providerEvidence("gemini", {
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: "Direct answer" }] },
        },
      ],
    });
    assert.equal(ev.searchTriggered, "unknown");
    assert.equal(ev.inputTokens, null);
    assert.equal(ev.outputTokens, null);
    assert.equal("providerModel" in ev, false);

    assert.throws(
      () =>
        providerEvidence("gemini", {
          candidates: [
            { finishReason: "MAX_TOKENS", content: { parts: [{ text: "cut" }] } },
          ],
        }),
      /truncated/i
    );

    assert.throws(
      () =>
        providerEvidence("gemini", {
          candidates: [
            { finishReason: "STOP", content: { parts: [{ thought: true, text: "only thought" }] } },
          ],
        }),
      /answer/i
    );

    assert.throws(
      () =>
        providerEvidence("gemini", {
          promptFeedback: { blockReason: "SAFETY" },
          candidates: [],
        }),
      /blocked/i
    );
  });
});

describe("providerEvidence — Anthropic", () => {
  it("parses text blocks, web_search_result_location citations, web_search_tool_result sources, and counters", () => {
    const payload = {
      type: "message",
      model: "claude-sonnet-4-5-20250929",
      stop_reason: "end_turn",
      content: [
        { type: "thinking", thinking: "Internal thinking..." },
        { type: "server_tool_use", id: "srv_1", name: "web_search", input: { query: "acme" } },
        {
          type: "web_search_tool_result",
          tool_use_id: "srv_1",
          content: [
            { type: "web_search_result", url: "https://acme.example/about", title: "About" },
            { type: "web_search_result", url: "https://other.example/review", title: "Review" },
          ],
        },
        { type: "text", text: "Acme " },
        {
          type: "text",
          text: "builds widgets.",
          citations: [
            { type: "web_search_result_location", url: "https://acme.example/about" },
            { type: "char_location", document_index: 0 },
          ],
        },
      ],
      usage: {
        input_tokens: 200,
        output_tokens: 55,
        server_tool_use: { web_search_requests: 1 },
      },
    };

    const ev = providerEvidence("anthropic", payload);
    assert.deepEqual(ev, {
      answer: "Acme builds widgets.",
      providerModel: "claude-sonnet-4-5-20250929",
      citationUrls: ["https://acme.example/about"],
      sourceUrls: [
        "https://acme.example/about",
        "https://other.example/review",
      ],
      searchTriggered: "yes",
      inputTokens: 200,
      outputTokens: 55,
    });

    const zeroCounter = providerEvidence("anthropic", {
      type: "message",
      model: "claude-sonnet-4-5-20250929",
      stop_reason: "end_turn",
      content: [{ type: "text", text: "No search." }],
      usage: {
        input_tokens: 20,
        output_tokens: 5,
        server_tool_use: { web_search_requests: 0 },
      },
    });
    assert.equal(zeroCounter.searchTriggered, "no");
  });

  it("rejects web_search_tool_result_error, pause_turn, max_tokens, and error payloads", () => {
    assert.throws(
      () =>
        providerEvidence("anthropic", {
          type: "message",
          stop_reason: "end_turn",
          content: [
            {
              type: "web_search_tool_result",
              tool_use_id: "srv_1",
              content: {
                type: "web_search_tool_result_error",
                error_code: "max_uses_exceeded",
              },
            },
            { type: "text", text: "Could not search." },
          ],
        }),
      /error/i
    );

    assert.throws(
      () =>
        providerEvidence("anthropic", {
          type: "message",
          stop_reason: "pause_turn",
          content: [{ type: "text", text: "partial" }],
        }),
      /incomplete/i
    );

    assert.throws(
      () =>
        providerEvidence("anthropic", {
          type: "message",
          stop_reason: "max_tokens",
          content: [{ type: "text", text: "truncated" }],
        }),
      /truncated/i
    );

    const secretMsg = "invalid_key_sk_live_secret_123";
    assert.throws(
      () =>
        providerEvidence("anthropic", {
          type: "error",
          error: { type: "authentication_error", message: secretMsg },
        }),
      (err) => err instanceof Error && !err.message.includes(secretMsg)
    );
  });
});

describe("URL sanitization and deduplication", () => {
  it("keeps only valid http(s) URLs without credentials, pipes, or control chars and preserves @ in path", () => {
    const ev = providerEvidence("openai", {
      status: "completed",
      output: [
        {
          type: "message",
          status: "completed",
          content: [
            {
              type: "output_text",
              text: "Answer",
              annotations: [
                { type: "url_citation", url: "https://EXAMPLE.com/docs" },
                { type: "url_citation", url: "https://example.com/docs" },
                { type: "url_citation", url: "https://example.com/@author/post" },
                { type: "url_citation", url: "http://example.com/plain?a=1#s" },
                { type: "url_citation", url: "https://user:pass@example.com/secret" },
                { type: "url_citation", url: "https://@example.com/empty-user" },
                { type: "url_citation", url: "https://example.com/a|b" },
                { type: "url_citation", url: "https://example.com/a\nb" },
                { type: "url_citation", url: "https://example.com/a b" },
                { type: "url_citation", url: "javascript:alert(1)" },
                { type: "url_citation", url: "ftp://example.com/file" },
                { type: "url_citation", url: "/relative/path" },
              ],
            },
          ],
        },
      ],
    });

    assert.deepEqual(ev.citationUrls, [
      "https://example.com/docs",
      "https://example.com/@author/post",
      "http://example.com/plain?a=1#s",
    ]);
  });
});
