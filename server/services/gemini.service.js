import { configuredProviders } from "./llm-provider.js";

// Moderation uses one request and fails closed when the provider is unavailable.
export async function generateGeminiText({ systemInstruction, userPrompt }) {
  const provider = configuredProviders().find(p => p.name === "gemini");
  if (!provider) throw new Error("PROVIDER_UNAVAILABLE");
  return provider.generate(systemInstruction, userPrompt);
}
