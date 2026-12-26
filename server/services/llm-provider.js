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
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

export function configuredProviders(config = process.env) {
  const providers = [];
  if (config.GEMINI_KEY) providers.push({
    name: "gemini",
    async generate(system, prompt, fetcher = fetch, options = {}) {
      const model = config.GEMINI_MODEL || "gemini-3.5-flash-lite";
      const response = await fetcher(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json", "x-goog-api-key": config.GEMINI_KEY },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: options.json ? 4096 : 1600,
            ...(options.json ? { responseMimeType: "application/json" } : {}) } }),
      });
      if (!response.ok) throw new ProviderError(`HTTP_${response.status}`, retryDelay(response.headers.get("retry-after")));
      const data = await response.json();
      return data.candidates?.[0]?.content?.parts?.filter(p => !p.thought).map(p => p.text || "").join("").trim() || "";
    },
  });
  if (config.OPENAI_API_KEY) providers.push({
    name: "openai",
    async generate(system, prompt, fetcher = fetch, options = {}) {
      const response = await fetcher("https://api.openai.com/v1/chat/completions", {
        method: "POST", signal: AbortSignal.timeout(20000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${config.OPENAI_API_KEY}` },
        body: JSON.stringify({ model: config.OPENAI_MODEL || "gpt-4o-mini",
          messages: [{ role: "system", content: system }, { role: "user", content: prompt }], max_tokens: 4096,
          ...(options.json ? { response_format: { type: "json_object" } } : {}) }),
      });
      if (!response.ok) throw new ProviderError(`HTTP_${response.status}`, retryDelay(response.headers.get("retry-after")));
      return (await response.json()).choices?.[0]?.message?.content || "";
    },
  });
  return providers;
}
