import test from "node:test";
import assert from "node:assert/strict";
import { commentaryRetry } from "../services/commentary-retry.js";
import { configuredProviders, ProviderError } from "../services/llm-provider.js";

test("transient failures back off exponentially and cap local delay", () => {
  const timeout = Object.assign(new Error(), { name: "TimeoutError" });
  assert.equal(commentaryRetry(timeout, 1, 30000, () => 0).delay, 30000);
  assert.equal(commentaryRetry(timeout, 3, 30000, () => 0).delay, 120000);
  assert.equal(commentaryRetry(timeout, 30, 30000, () => 0).delay, 1800000);
  assert.equal(commentaryRetry(timeout, 1, 30000).code, "TIMEOUT");
});

test("rate limits respect Retry-After and permanent errors open the circuit", () => {
  const limited = commentaryRetry(new ProviderError("HTTP_429", 180000), 1, 30000, () => 0);
  assert.equal(limited.delay, 180000);
  assert.equal(limited.blockProvider, true);
  assert.equal(commentaryRetry(new ProviderError("HTTP_401"), 1, 30000).blockProvider, true);
  assert.equal(commentaryRetry(new ProviderError("HTTP_503"), 1, 30000).blockProvider, true);
});

test("invalid batches fail visibly after three attempts", () => {
  assert.equal(commentaryRetry(new SyntaxError(), 2, 30000).failed, false);
  assert.equal(commentaryRetry(new Error("INVALID_BATCH"), 3, 30000).failed, true);
});

test("Gemini requests structured commentary without making a network call", async () => {
  const [provider] = configuredProviders({ GEMINI_KEY: "test-only" });
  await provider.generate("system", "prompt", async (_, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.generationConfig.responseMimeType, "application/json");
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [
      { thought: true, text: "internal" }, { text: '{"lines":[]}' },
    ] } }] }) };
  }, { json: true }).then(result => assert.equal(result, '{"lines":[]}'));
});

test("Groq is registered as the first fallback after Gemini", () => {
  const providers = configuredProviders({
    GEMINI_KEY: "gemini-test",
    GROQ_API_KEY: "groq-test",
    OPENAI_API_KEY: "openai-test",
  });

  assert.deepEqual(
    providers.map((provider) => provider.name),
    ["gemini", "groq", "openai"]
  );
});

test("Groq sends JSON-mode requests to its API", async () => {
  const [provider] = configuredProviders({
    GROQ_API_KEY: "groq-test",
    GROQ_MODEL: "openai/gpt-oss-20b",
  });

  assert.equal(provider.name, "groq");

  const result = await provider.generate(
    "system instructions",
    "commentary prompt",
    async (url, options) => {
      assert.equal(
        url,
        "https://api.groq.com/openai/v1/chat/completions"
      );

      assert.equal(options.method, "POST");
      assert.equal(
        options.headers.Authorization,
        "Bearer groq-test"
      );

      const body = JSON.parse(options.body);

      assert.equal(body.model, "openai/gpt-oss-20b");
      assert.deepEqual(body.response_format, {
        type: "json_object",
      });

      return {
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: '{"lines":[]}',
              },
            },
          ],
        }),
      };
    },
    { json: true }
  );

  assert.equal(result, '{"lines":[]}');
});
