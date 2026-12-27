
export class ProviderError extends Error {
  constructor(code, retryAfter = null) {
    super(code);
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function retryDelay(value) {
  if (!value) return null;

  const seconds = Number(value);

  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000);
  }

  const date = Date.parse(value);

  return Number.isFinite(date)
    ? Math.max(0, date - Date.now())
    : null;
}

async function openAICompatibleRequest({
  endpoint,
  apiKey,
  model,
  system,
  prompt,
  fetcher,
  options,
}) {
  const response = await fetcher(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      max_tokens: 4096,
      ...(options.json
        ? { response_format: { type: "json_object" } }
        : {}),
    }),
  });

  if (!response.ok) {
    throw new ProviderError(
      `HTTP_${response.status}`,
      retryDelay(response.headers.get("retry-after"))
    );
  }

  const data = await response.json();

  return data.choices?.[0]?.message?.content || "";
}

export function configuredProviders(config = process.env) {
  const providers = [];

  // PRIMARY: Gemini
  if (config.GEMINI_KEY) {
    providers.push({
      name: "gemini",

      async generate(system, prompt, fetcher = fetch, options = {}) {
        const model =
          config.GEMINI_MODEL || "gemini-3.5-flash-lite";

        const response = await fetcher(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
          {
            method: "POST",
            signal: AbortSignal.timeout(20000),
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": config.GEMINI_KEY,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: system }],
              },
              contents: [
                {
                  role: "user",
                  parts: [{ text: prompt }],
                },
              ],
              generationConfig: {
                temperature: 0.3,
                maxOutputTokens: options.json ? 4096 : 1600,
                ...(options.json
                  ? { responseMimeType: "application/json" }
                  : {}),
              },
            }),
          }
        );

        if (!response.ok) {
          throw new ProviderError(
            `HTTP_${response.status}`,
            retryDelay(response.headers.get("retry-after"))
          );
        }

        const data = await response.json();

        return (
          data.candidates?.[0]?.content?.parts
            ?.filter((part) => !part.thought)
            .map((part) => part.text || "")
            .join("")
            .trim() || ""
        );
      },
    });
  }

  // FALLBACK 1: Groq
  if (config.GROQ_API_KEY) {
    providers.push({
      name: "groq",

      async generate(system, prompt, fetcher = fetch, options = {}) {
        return openAICompatibleRequest({
          endpoint: "https://api.groq.com/openai/v1/chat/completions",
          apiKey: config.GROQ_API_KEY,
          model: config.GROQ_MODEL || "openai/gpt-oss-20b",
          system,
          prompt,
          fetcher,
          options,
        });
      },
    });
  }

  // FALLBACK 2: OpenAI
  if (config.OPENAI_API_KEY) {
    providers.push({
      name: "openai",

      async generate(system, prompt, fetcher = fetch, options = {}) {
        return openAICompatibleRequest({
          endpoint: "https://api.openai.com/v1/chat/completions",
          apiKey: config.OPENAI_API_KEY,
          model: config.OPENAI_MODEL || "gpt-4o-mini",
          system,
          prompt,
          fetcher,
          options,
        });
      },
    });
  }

  return providers;
}
