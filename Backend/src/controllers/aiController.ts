
import type { Request, Response } from "express";

import Watchlist from "../models/Watchlist.js";

import {
  getPreparedHistoricalData,
} from "../services/historicalDataService.js";

import type { DailySummaryAssetInput } from "../services/aiContextService.js";

import {
  prepareAIRequest,
  prepareComparisonRequest,
  prepareDailySummaryRequest,
  validateAICompletion,
} from "../services/aiOrchestrationService.js";

import type {
  AIPrompt,
  AIPromptTask,
} from "../services/aiPromptService.js";

import {
  GroqServiceError,
  generateGroqExplanation,
  type GroqGenerationResult,
} from "../services/groqService.js";

import { getUsdtToInrRate } from "../services/currencyConversionService.js";
import {
  isSupportedBinanceInterval,
  isValidSymbolFormat,
} from "../config/supportedSymbols.js";

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

const VALID_TASKS: AIPromptTask[] = [
  "market-explanation",
  "indicator-comparison",
  "historical-summary",
];

// --------------------------------------------------
// INPUT VALIDATION HELPERS
// --------------------------------------------------

const isValidSymbolInput = isValidSymbolFormat;

const isValidIntervalInput = isSupportedBinanceInterval;

const isValidPeriodInput = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 2 &&
  value <= 200;

// --------------------------------------------------
// GENERATE AND VALIDATE GROQ RESPONSE
// --------------------------------------------------

async function executeValidatedGroqPrompt(
  prompt: AIPrompt,
  res: Response,
  generator: (
    p: AIPrompt,
  ) => Promise<GroqGenerationResult> = generateGroqExplanation,
): Promise<{
  groqResult: GroqGenerationResult;
  response: string;
  warnings: string[];
} | null> {
  let groqResult: GroqGenerationResult;

  // Step 1: Generate response using Groq.
  try {
    groqResult = await generator(prompt);
  } catch (error: unknown) {
    console.error("Groq generation error:", error);

    let statusCode = 502;
    let message = "Groq AI could not generate the explanation.";

    if (error instanceof GroqServiceError) {
      statusCode = error.statusCode;
      message = error.message;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });

    return null;
  }

  // Step 2: Validate the generated response.
  const validation = validateAICompletion(groqResult.response);

  if (validation.status === "rejected" || !validation.response) {
    res.status(422).json({
      success: false,
      message: "Groq response failed validation.",
      data: {
        status: validation.status,
        issues: validation.issues,
        warnings: validation.warnings,
      },
    });

    return null;
  }

  // Step 3: Return validated response.
  return {
    groqResult,
    response: validation.response,
    warnings: validation.warnings,
  };
}

// --------------------------------------------------
// AI REQUEST INPUT INTERFACE
// --------------------------------------------------

interface AIRequestInput {
  symbol: string;
  interval: string;
  task: AIPromptTask;
  indicatorPeriod: number;
}

// --------------------------------------------------
// VALIDATE AI REQUEST
// --------------------------------------------------

const validateAIRequest = (
  req: Request,
  res: Response,
): AIRequestInput | null => {
  const {
    symbol,
    interval = "1h",
    task = "market-explanation",
    indicatorPeriod = 14,
  } = req.body ?? {};

  if (!isValidSymbolInput(symbol)) {
    res.status(400).json({
      success: false,
      message: "Please provide a valid cryptocurrency symbol.",
    });

    return null;
  }

  if (!isValidIntervalInput(interval)) {
    res.status(400).json({
      success: false,
      message: "Invalid historical data interval.",
    });

    return null;
  }

  if (
    typeof task !== "string" ||
    !VALID_TASKS.includes(task as AIPromptTask)
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid AI analysis task.",
    });

    return null;
  }

  if (
    !Number.isInteger(indicatorPeriod) ||
    indicatorPeriod < 2 ||
    indicatorPeriod > 200
  ) {
    res.status(400).json({
      success: false,
      message: "Indicator period must be between 2 and 200.",
    });

    return null;
  }

  return {
    symbol: symbol.trim().toUpperCase(),
    interval,
    task: task as AIPromptTask,
    indicatorPeriod,
  };
};

// --------------------------------------------------
// PREPARE AI INSIGHTS
// POST /api/ai/prepare
// --------------------------------------------------

export const prepareAIInsights = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const input = validateAIRequest(req, res);

    if (!input) return;

    const historicalData = await getPreparedHistoricalData(
      input.symbol,
      input.interval,
      100,
    );

    const preparedRequest = prepareAIRequest(
      historicalData,
      input.task,
      Date.now(),
      input.indicatorPeriod,
    );

    res.status(200).json({
      success: true,
      message: "AI market analysis request prepared successfully.",
      data: preparedRequest,
    });
  } catch (error: unknown) {
    console.error("AI preparation error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to prepare AI market analysis.",
    });
  }
};

// --------------------------------------------------
// GENERATE AI INSIGHTS USING GROQ
// POST /api/ai/generate
// --------------------------------------------------

export const generateAIInsights = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const input = validateAIRequest(req, res);

    if (!input) return;

    // Step 1: Fetch historical Binance data and USDT-to-INR conversion rate.
    const [historicalResult, rateResult] = await Promise.allSettled([
      getPreparedHistoricalData(input.symbol, input.interval, 100),
      getUsdtToInrRate(),
    ]);

    if (historicalResult.status === "rejected") {
      throw historicalResult.reason;
    }

    const historicalData = historicalResult.value;
    const conversion =
      rateResult.status === "fulfilled"
        ? {
            usdtInrRate: rateResult.value.rate,
            updatedAt: rateResult.value.updatedAt,
          }
        : null;

    if (rateResult.status === "rejected") {
      console.error("AI currency conversion error:", rateResult.reason);
    }

    // Step 2: Prepare structured AI context and prompt.
    const preparedRequest = prepareAIRequest(
      historicalData,
      input.task,
      Date.now(),
      input.indicatorPeriod,
      conversion,
    );

    if (!conversion) {
      preparedRequest.context.contextWarnings.push(
        "Live USDT-to-INR conversion rate is unavailable; values are shown in USD (USDT).",
      );
    }

    // Step 3: Generate and validate explanation using Groq.
    const completed = await executeValidatedGroqPrompt(
      preparedRequest.prompt,
      res,
    );

    if (!completed) return;

    // Step 4: Return accepted AI explanation.
    res.status(200).json({
      success: true,
      message: "AI market explanation generated successfully.",
      data: {
        status: "accepted",
        symbol: input.symbol,
        interval: input.interval,
        task: input.task,
        provider: "groq",
        model: completed.groqResult.model,
        response: completed.response,
        context: preparedRequest.context,
        generatedAt: completed.groqResult.generatedAt,
        warnings: [
          ...completed.warnings,
          ...preparedRequest.context.contextWarnings,
        ],
      },
    });
  } catch (error: unknown) {
    console.error("AI generation error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate AI market explanation.",
    });
  }
};

// --------------------------------------------------
// COMPARE TWO CRYPTOCURRENCIES USING GROQ
// POST /api/ai/compare
// --------------------------------------------------

export const compareCoins = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      symbolA,
      symbolB,
      interval = "1h",
      indicatorPeriod = 14,
    } = req.body ?? {};

    if (
      !isValidSymbolInput(symbolA) ||
      !isValidSymbolInput(symbolB)
    ) {
      res.status(400).json({
        success: false,
        message: "Please provide two valid cryptocurrency symbols.",
      });

      return;
    }

    const normalizedA = symbolA.trim().toUpperCase();
    const normalizedB = symbolB.trim().toUpperCase();

    if (normalizedA === normalizedB) {
      res.status(400).json({
        success: false,
        message: "Please select two different cryptocurrencies to compare.",
      });

      return;
    }

    if (!isValidIntervalInput(interval)) {
      res.status(400).json({
        success: false,
        message: "Invalid historical data interval.",
      });

      return;
    }

    if (!isValidPeriodInput(indicatorPeriod)) {
      res.status(400).json({
        success: false,
        message: "Indicator period must be between 2 and 200.",
      });

      return;
    }

    const now = Date.now();

    const [historicalA, historicalB] = await Promise.all([
      getPreparedHistoricalData(normalizedA, interval, 100),
      getPreparedHistoricalData(normalizedB, interval, 100),
    ]);

    const prepared = prepareComparisonRequest(
      historicalA,
      historicalB,
      now,
      indicatorPeriod,
    );

    if (!prepared.context.hasSufficientData) {
      res.status(422).json({
        success: false,
        message:
          prepared.context.insufficientReasons.join(" ") ||
          "Insufficient market data to compare the selected cryptocurrencies.",
        data: {
          context: prepared.context,
          warnings: prepared.context.contextWarnings,
        },
      });

      return;
    }

    // Generate comparison using Groq.
    const completed = await executeValidatedGroqPrompt(
      prepared.prompt,
      res,
    );

    if (!completed) return;

    res.status(200).json({
      success: true,
      message: "AI cryptocurrency comparison generated successfully.",
      data: {
        status: "accepted",
        timeframe: interval,
        indicatorPeriod,
        provider: "groq",
        model: completed.groqResult.model,
        response: completed.response,
        context: prepared.context,
        generatedAt: completed.groqResult.generatedAt,
        warnings: [
          ...completed.warnings,
          ...prepared.context.contextWarnings,
        ],
      },
    });
  } catch (error: unknown) {
    console.error("AI comparison error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate AI cryptocurrency comparison.",
    });
  }
};

// --------------------------------------------------
// GENERATE DAILY MARKET SUMMARY USING GROQ
// POST /api/ai/daily-summary
// --------------------------------------------------

export const generateDailySummary = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    const {
      symbols,
      useWatchlist = false,
      interval = "1d",
      indicatorPeriod = 14,
    } = req.body ?? {};

    if (!isValidIntervalInput(interval)) {
      res.status(400).json({
        success: false,
        message: "Invalid historical data interval.",
      });

      return;
    }

    if (!isValidPeriodInput(indicatorPeriod)) {
      res.status(400).json({
        success: false,
        message: "Indicator period must be between 2 and 200.",
      });

      return;
    }

    let rawSymbols: unknown[] = [];

    if (
      useWatchlist === true &&
      (!Array.isArray(symbols) || symbols.length === 0)
    ) {
      const watchlist = await Watchlist.findOne({
        userId: req.user!.userId,
      }).lean();

      rawSymbols = watchlist?.symbols ?? [];

      if (rawSymbols.length === 0) {
        res.status(400).json({
          success: false,
          message:
            "Your watchlist is empty. Select cryptocurrencies or add symbols to your watchlist first.",
        });

        return;
      }
    } else if (Array.isArray(symbols)) {
      rawSymbols = symbols;
    } else {
      res.status(400).json({
        success: false,
        message: "Please select at least one cryptocurrency symbol.",
      });

      return;
    }

    if (rawSymbols.length === 0) {
      res.status(400).json({
        success: false,
        message: "Please select at least one cryptocurrency symbol.",
      });

      return;
    }

    const normalizedSymbols: string[] = [];

    for (const item of rawSymbols) {
      if (!isValidSymbolInput(item)) {
        res.status(400).json({
          success: false,
          message: `Invalid cryptocurrency symbol: ${String(item)}`,
        });

        return;
      }

      const upper = item.trim().toUpperCase();

      if (!normalizedSymbols.includes(upper)) {
        normalizedSymbols.push(upper);
      }
    }

    if (normalizedSymbols.length > 10) {
      res.status(400).json({
        success: false,
        message: "Please select at most 10 cryptocurrencies per summary.",
      });

      return;
    }

    const now = Date.now();

    const settled = await Promise.allSettled(
      normalizedSymbols.map((sym) =>
        getPreparedHistoricalData(sym, interval, 100),
      ),
    );

    const assetInputs: DailySummaryAssetInput[] = settled.map(
      (outcome, idx) => {
        const sym = normalizedSymbols[idx];

        if (outcome.status === "fulfilled") {
          return {
            symbol: sym,
            status: "ok",
            historicalData: outcome.value,
          };
        }

        return {
          symbol: sym,
          status: "error",
          reason:
            outcome.reason instanceof Error
              ? outcome.reason.message
              : "Unable to fetch historical market data.",
        };
      },
    );

    const prepared = prepareDailySummaryRequest(
      normalizedSymbols,
      assetInputs,
      interval,
      now,
      indicatorPeriod,
    );

    if (
      prepared.context.sampleCoverage.processedCount === 0 ||
      !prepared.prompt
    ) {
      res.status(422).json({
        success: false,
        message:
          "None of the selected cryptocurrencies had sufficient historical data to generate a daily summary.",
        data: {
          context: prepared.context,
          warnings: prepared.context.contextWarnings,
        },
      });

      return;
    }

    // Generate daily summary using Groq.
    const completed = await executeValidatedGroqPrompt(
      prepared.prompt,
      res,
    );

    if (!completed) return;

    res.status(200).json({
      success: true,
      message: "Daily market summary generated successfully.",
      data: {
        status: "accepted",
        timeframe: interval,
        reportingPeriod: prepared.context.reportingPeriod,
        indicatorPeriod,
        provider: "groq",
        model: completed.groqResult.model,
        response: completed.response,
        context: prepared.context,
        generatedAt: completed.groqResult.generatedAt,
        warnings: [
          ...completed.warnings,
          ...prepared.context.contextWarnings,
        ],
      },
    });
  } catch (error: unknown) {
    console.error("Daily summary generation error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to generate daily market summary.",
    });
  }
};
