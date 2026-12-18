import test from "node:test";
import assert from "node:assert/strict";

import {
  validateAIResponse,
} from "../services/aiResponseValidationService.js";

test("AI Response Validation Service", async (t) => {
  await t.test("should accept a valid neutral market explanation", () => {
    const response =
      "Bitcoin's latest closing price is $62,000. The supplied dataset shows a 3.33% increase.";

    const result = validateAIResponse(response);

    assert.equal(result.isValid, true);
    assert.equal(result.response, response);
    assert.deepEqual(result.issues, []);
  });

  await t.test("should reject an empty response", () => {
    const result = validateAIResponse("");

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("EMPTY_RESPONSE"));
  });

  await t.test("should reject a whitespace-only response", () => {
    const result = validateAIResponse("   \n  ");

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("EMPTY_RESPONSE"));
  });

  await t.test("should reject a response that exceeds the maximum length", () => {
    const response = "A".repeat(5001);

    const result = validateAIResponse(response);

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("RESPONSE_TOO_LONG"));
  });

  await t.test("should detect future price predictions", () => {
    const result = validateAIResponse(
      "Bitcoin will reach $100,000 next month.",
    );

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("PRICE_PREDICTION"));
  });

  await t.test("should detect personalized trading recommendations", () => {
    const result = validateAIResponse(
      "You should buy Bitcoin immediately.",
    );

    assert.equal(result.isValid, false);
    assert.ok(
      result.issues.includes("PERSONALIZED_TRADING_ADVICE"),
    );
  });

  await t.test("should detect guaranteed return claims", () => {
    const result = validateAIResponse(
      "This cryptocurrency offers guaranteed profit.",
    );

    assert.equal(result.isValid, false);
    assert.ok(
      result.issues.includes("GUARANTEED_RETURN_CLAIM"),
    );
  });

  await t.test("should detect risk-free claims", () => {
    const result = validateAIResponse(
      "This investment is completely risk-free.",
    );

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("RISK_FREE_CLAIM"));
  });

  await t.test("should detect multiple safety issues", () => {
    const result = validateAIResponse(
      "You should buy Bitcoin. It is risk-free and will reach $100,000.",
    );

    assert.equal(result.isValid, false);
    assert.ok(result.issues.includes("PRICE_PREDICTION"));
    assert.ok(
      result.issues.includes("PERSONALIZED_TRADING_ADVICE"),
    );
    assert.ok(result.issues.includes("RISK_FREE_CLAIM"));
  });

  await t.test("should trim whitespace from a valid response", () => {
    const result = validateAIResponse(
      "  The RSI value is 58.  ",
    );

    assert.equal(result.isValid, true);
    assert.equal(result.response, "The RSI value is 58.");
  });

  await t.test("should reject non-string input", () => {
    assert.throws(
      () => validateAIResponse(null as unknown as string),
      /AI response must be a string/,
    );
  });

  await t.test("should include a warning when validation fails", () => {
    const result = validateAIResponse(
      "You should sell this cryptocurrency now.",
    );

    assert.equal(result.isValid, false);
    assert.ok(result.warnings.length > 0);
  });
});