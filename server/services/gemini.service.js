
import "dotenv/config";

const GEMINI_MODEL = "gemini-3.5-flash-lite";

const delay = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const generateGeminiText = async ({
  systemInstruction,
  userPrompt,
  maxOutputTokens = 180,
}) => {
  const apiKey = process.env.GEMINI_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_KEY is missing from server environment");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

  const requestBody = {
    systemInstruction: {
      parts: [{ text: systemInstruction }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens,
    },
  };

  // Initial attempt + maximum 2 retries.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(60000),
      });

      const data = await response.json();

      if (response.ok) {
        const generatedText = data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text || "")
          .join("")
          .trim();

        if (!generatedText) {
          throw new Error("Gemini returned an empty response");
        }

        return generatedText;
      }

      const retryable = [408, 429, 500, 502, 503, 504].includes(
        response.status
      );

      if (!retryable || attempt === 2) {
        console.error(
          "Gemini API error:",
          response.status,
          data.error?.message || "Unknown error"
        );
        throw new Error("Gemini generation failed");
      }

      const waitTime = 1000 * Math.pow(2, attempt);

      console.log(
        `Gemini temporarily unavailable. Retry ${attempt + 1}/2 in ${waitTime}ms`
      );

      await delay(waitTime);
    } catch (error) {
      if (error.name === "AbortError" || error.name === "TimeoutError") {
        if (attempt < 2) {
          await delay(1000 * Math.pow(2, attempt));
          continue;
        }
      }

      throw error;
    }
  }

  throw new Error("Gemini generation failed after retries");
};
