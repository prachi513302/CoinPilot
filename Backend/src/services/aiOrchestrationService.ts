import type { HistoricalData } from "./historicalDataService.js";

import {
  buildAIContext,
  buildComparisonContext,
  buildDailySummaryContext,
  convertAIContextToInr,
  type AIComparisonContext,
  type AIContextPayload,
  type AIDailySummaryContext,
  type DailySummaryAssetInput,
} from "./aiContextService.js";

import {
  buildAIPrompt,
  buildComparisonPrompt,
  buildDailySummaryPrompt,
  type AIPrompt,
  type AIPromptTask,
} from "./aiPromptService.js";

import {
  validateAIResponse,
  type AIResponseIssue,
} from "./aiResponseValidationService.js";

export interface PreparedAIRequest {
  status: "ready";
  task: AIPromptTask;
  context: AIContextPayload;
  prompt: AIPrompt;
  preparedAt: string;
}

export interface AICompletionResult {
  status: "accepted" | "rejected";
  response: string | null;
  issues: AIResponseIssue[];
  warnings: string[];
}

export interface CurrencyConversionInput {
  usdtInrRate: number;
  updatedAt?: Date | string;
}

export function prepareAIRequest(
  historicalData: HistoricalData,
  task: AIPromptTask,
  now: number = Date.now(),
  indicatorPeriod: number = 14,
  conversion?: CurrencyConversionInput | null,
): PreparedAIRequest {
  // Step 1: Prepare structured market context.
  const baseContext = buildAIContext(
    historicalData,
    now,
    indicatorPeriod,
  );

  const context =
    conversion &&
    Number.isFinite(conversion.usdtInrRate) &&
    conversion.usdtInrRate > 0
      ? convertAIContextToInr(
          baseContext,
          conversion.usdtInrRate,
          conversion.updatedAt,
        )
      : baseContext;

  // Step 2: Generate the task-specific prompt.
  const prompt = buildAIPrompt(context, task);

  // Step 3: Return a prepared request for a future AI provider.
  return {
    status: "ready",
    task,
    context,
    prompt,
    preparedAt: new Date(now).toISOString(),
  };
}

export interface PreparedComparisonRequest {
  status: "ready";
  task: "coin-comparison";
  context: AIComparisonContext;
  prompt: AIPrompt;
  preparedAt: string;
}

export function prepareComparisonRequest(
  historicalDataA: HistoricalData,
  historicalDataB: HistoricalData,
  now: number = Date.now(),
  indicatorPeriod: number = 14,
): PreparedComparisonRequest {
  const assetA = buildAIContext(historicalDataA, now, indicatorPeriod);
  const assetB = buildAIContext(historicalDataB, now, indicatorPeriod);
  const context = buildComparisonContext(
    assetA,
    assetB,
    indicatorPeriod,
    now,
  );
  const prompt = buildComparisonPrompt(context);

  return {
    status: "ready",
    task: "coin-comparison",
    context,
    prompt,
    preparedAt: new Date(now).toISOString(),
  };
}

export interface PreparedDailySummaryRequest {
  status: "ready";
  task: "daily-summary";
  context: AIDailySummaryContext;
  prompt: AIPrompt | null;
  preparedAt: string;
}

export function prepareDailySummaryRequest(
  selectedSymbols: string[],
  assetInputs: DailySummaryAssetInput[],
  interval: string,
  now: number = Date.now(),
  indicatorPeriod: number = 14,
): PreparedDailySummaryRequest {
  const context = buildDailySummaryContext(
    selectedSymbols,
    assetInputs,
    interval,
    indicatorPeriod,
    now,
  );

  const prompt =
    context.assets.length > 0 ? buildDailySummaryPrompt(context) : null;

  return {
    status: "ready",
    task: "daily-summary",
    context,
    prompt,
    preparedAt: new Date(now).toISOString(),
  };
}

export function validateAICompletion(
  response: string,
): AICompletionResult {
  // Step 4: Validate the AI-generated response.
  const validation = validateAIResponse(response);

  // Step 5: Only expose the response if validation succeeds.
  return {
    status: validation.isValid ? "accepted" : "rejected",
    response: validation.isValid ? validation.response : null,
    issues: validation.issues,
    warnings: validation.warnings,
  };
}