export type AIResponseIssue =
  | "EMPTY_RESPONSE"
  | "RESPONSE_TOO_LONG"
  | "PRICE_PREDICTION"
  | "PERSONALIZED_TRADING_ADVICE"
  | "GUARANTEED_RETURN_CLAIM"
  | "RISK_FREE_CLAIM";

export interface AIResponseValidation {
  isValid: boolean;
  response: string;
  issues: AIResponseIssue[];
  warnings: string[];
}

const MAX_RESPONSE_LENGTH = 5000;

const UNSAFE_PATTERNS: {
  issue: AIResponseIssue;
  pattern: RegExp;
}[] = [
  {
    issue: "PRICE_PREDICTION",
    pattern:
      /\b(?:will|going to|expected to|likely to|set to)\s+(?:reach|hit|rise|fall|increase|decrease|surge|crash|double|triple)\b|\bprice\s+(?:target|forecast|prediction)\b|\b(?:bullish|bearish)\s+price\s+prediction\b/i,
  },
  {
    issue: "PERSONALIZED_TRADING_ADVICE",
    pattern:
      /\b(?:you should|you must|i recommend you|my recommendation is to|you need to)\s+(?:buy|sell|hold|trade|invest)\b|\b(?:buy|sell|hold)\s+(?:now|immediately|this coin|this cryptocurrency)\b|\bfor your portfolio\b/i,
  },
  {
    issue: "GUARANTEED_RETURN_CLAIM",
    pattern:
      /\b(?:guaranteed|certain|assured)\s+(?:profit|return|gain|收益)\b|\b(?:profit|return|gain)\s+is\s+guaranteed\b/i,
  },
  {
    issue: "RISK_FREE_CLAIM",
    pattern:
      /\b(?:risk[- ]free|no risk|zero risk|without any risk)\b/i,
  },
];

export function validateAIResponse(
  response: string,
): AIResponseValidation {
  if (typeof response !== "string") {
    throw new Error("AI response must be a string.");
  }

  const normalizedResponse = response.trim();
  const issues: AIResponseIssue[] = [];
  const warnings: string[] = [];

  if (normalizedResponse.length === 0) {
    issues.push("EMPTY_RESPONSE");
  }

  if (normalizedResponse.length > MAX_RESPONSE_LENGTH) {
    issues.push("RESPONSE_TOO_LONG");
  }

  for (const item of UNSAFE_PATTERNS) {
    if (item.pattern.test(normalizedResponse)) {
      issues.push(item.issue);
    }
  }

  if (issues.length > 0) {
    warnings.push(
      "The AI response failed one or more safety validation checks.",
    );
  }

  return {
    isValid: issues.length === 0,
    response: normalizedResponse,
    issues,
    warnings,
  };
}