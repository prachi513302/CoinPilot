import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAIPrompt,
  type AIPromptTask,
} from "../services/aiPromptService.js";

import type { AIContextPayload } from "../services/aiContextService.js";

function createAIContext(): AIContextPayload {
  return {
    symbol: "BTCUSDT",
    timeframe: "1h",
    generatedAt: new Date().toISOString(),
    source: "binance-rest",

    metrics: {
      firstClose: 60000,
      latestClose: 62000,
      highestPrice: 63000,
      lowestPrice: 59000,
      totalVolume: 1500,
      percentageChange: 3.33,
    },

    indicators: {
      sma: 61000,
      ema: 61500,
      rsi: 58,
    },

    dataQuality: {
      totalCandles: 20,
      invalidTimestamps: 0,
      futureCandles: 0,
      incompleteCandles: 0,
      duplicates: 0,
      isChronological: true,
      missingGaps: [],
      totalMissingCandles: 0,
      isValid: true,
      warnings: [],
    },

    candleCount: 20,
    recentCandles: [],
    contextWarnings: [],
    instructions: [
      "Explain only supplied data.",
      "Do not predict future prices.",
      "Do not provide personalized trading recommendations.",
    ],
  };
}

test("AI Prompt Service", async (t) => {
  await t.test("should generate a market explanation prompt", () => {
    const context = createAIContext();

    const result = buildAIPrompt(context, "market-explanation");

    assert.equal(result.task, "market-explanation");
    assert.ok(result.systemPrompt.length > 0);
    assert.ok(result.userPrompt.includes("Explain the supplied market metrics"));
    assert.ok(result.userPrompt.includes("BTCUSDT"));
    assert.ok(result.userPrompt.includes("62000"));
  });

  await t.test("should generate an indicator comparison prompt", () => {
    const context = createAIContext();

    const result = buildAIPrompt(context, "indicator-comparison");

    assert.equal(result.task, "indicator-comparison");
    assert.ok(result.userPrompt.includes("SMA"));
    assert.ok(result.userPrompt.includes("EMA"));
    assert.ok(result.userPrompt.includes("RSI"));
    assert.ok(result.userPrompt.includes("61500"));
  });

  await t.test("should generate a historical summary prompt", () => {
    const context = createAIContext();

    const result = buildAIPrompt(context, "historical-summary");

    assert.equal(result.task, "historical-summary");
    assert.ok(result.userPrompt.includes("historical market data"));
    assert.ok(result.userPrompt.includes("20"));
    assert.ok(result.userPrompt.includes("BTCUSDT"));
  });

  await t.test("should include context warnings in the prompt", () => {
    const context = createAIContext();

    context.contextWarnings = [
      "Incomplete candles detected.",
      "Some indicators are unavailable.",
    ];

    const result = buildAIPrompt(context, "market-explanation");

    assert.ok(result.userPrompt.includes("Incomplete candles detected."));
    assert.ok(result.userPrompt.includes("Some indicators are unavailable."));
  });

  await t.test("should include safe AI instructions", () => {
    const context = createAIContext();

    const result = buildAIPrompt(context, "market-explanation");

    assert.ok(result.systemPrompt.includes("Never predict future prices"));
    assert.ok(
      result.systemPrompt.includes(
        "Never provide personalized trading or investment recommendations",
      ),
    );
    assert.ok(result.userPrompt.includes("Do not make predictions"));
  });

  await t.test("should reject an unsupported prompt task", () => {
    const context = createAIContext();

    assert.throws(
      () =>
        buildAIPrompt(
          context,
          "price-prediction" as AIPromptTask,
        ),
      /Unsupported AI prompt task/,
    );
  });

  await t.test("should reject an invalid cryptocurrency symbol", () => {
    const context = createAIContext();
    context.symbol = "";

    assert.throws(
      () => buildAIPrompt(context, "market-explanation"),
      /valid cryptocurrency symbol/,
    );
  });

  await t.test("should reject an invalid timeframe", () => {
    const context = createAIContext();
    context.timeframe = "";

    assert.throws(
      () => buildAIPrompt(context, "market-explanation"),
      /valid timeframe/,
    );
  });

  await t.test("should include INR currency instructions when context currency is INR", () => {
    const context = createAIContext();
    context.currency = "INR";
    context.usdtInrRate = 85.5;

    const result = buildAIPrompt(context, "market-explanation");

    assert.ok(result.userPrompt.includes("Indian Rupees (INR, ₹)"));
    assert.ok(result.userPrompt.includes("1 USDT = ₹85.5"));
  });

  await t.test("should reject a missing AI context", () => {
    assert.throws(
      () =>
        buildAIPrompt(
          null as unknown as AIContextPayload,
          "market-explanation",
        ),
      /valid AI context/,
    );
  });
});