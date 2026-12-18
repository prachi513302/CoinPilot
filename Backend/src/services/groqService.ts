
import Groq from "groq-sdk";
import type { AIPrompt } from "./aiPromptService.js";

const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_TIMEOUT_MS = 30_000;

let cachedClient: { apiKey: string; client: Groq } | null = null;

function getGroqModel(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
}

function getGroqClient(): Groq {
  const apiKey = process.env.GROQ_API_KEY?.trim();

  if (!apiKey) {
    throw new GroqServiceError(
      "GROQ_API_KEY is missing from environment variables.",
      500
    );
  }

  if (!cachedClient || cachedClient.apiKey !== apiKey) {
    cachedClient = {
      apiKey,
      client: new Groq({
        apiKey,
        timeout: GROQ_TIMEOUT_MS,
        maxRetries: 0,
      }),
    };
  }

  return cachedClient.client;
}

export interface GroqGenerationResult {
  response: string;
  model: string;
  generatedAt: string;
}

export class GroqServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = "GroqServiceError";
    this.statusCode = statusCode;

    Object.setPrototypeOf(this, GroqServiceError.prototype);
  }
}

export const generateGroqExplanation = async (
  prompt: AIPrompt,
): Promise<GroqGenerationResult> => {
  if (!prompt?.systemPrompt || !prompt?.userPrompt) {
    throw new GroqServiceError(
      "A valid AI prompt is required.",
      400
    );
  }

  const client = getGroqClient();
  const model = getGroqModel();

  // Maximum two attempts
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const completion = await client.chat.completions.create({
        model,
        messages: [
          {
            role: "system",
            content: prompt.systemPrompt,
          },
          {
            role: "user",
            content: prompt.userPrompt,
          },
        ],
        temperature: 0.2,
        max_completion_tokens: 1200,
      });

      const choice = completion.choices?.[0];

      const response = choice?.message?.content?.trim();

      if (response) {
        return {
          response,
          model: completion.model,
          generatedAt: new Date().toISOString(),
        };
      }

      console.error("Groq returned empty content:", {
        attempt,
        model: completion.model,
        finishReason: choice?.finish_reason,
      });

      if (attempt === 2) {
        throw new GroqServiceError(
          "Groq returned an empty response after retry.",
          502
        );
      }

    } catch (error: unknown) {
      if (error instanceof GroqServiceError) {
        throw error;
      }

      console.error("Actual Groq API error:", error);

      const message =
        error instanceof Error
          ? error.message
          : "Unknown Groq API error";

      const statusCode =
        typeof error === "object" &&
        error !== null &&
        "status" in error &&
        typeof error.status === "number"
          ? error.status
          : 502;

      // Retry temporary server errors and rate limits
      if (
        attempt === 1 &&
        (statusCode === 429 || statusCode >= 500)
      ) {
        continue;
      }

      throw new GroqServiceError(message, statusCode);
    }
  }

  throw new GroqServiceError(
    "Unable to generate coin explanation.",
    502
  );
};
