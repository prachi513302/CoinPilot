import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";

import { createApp } from "../app.js";
import Report from "../models/Report.js";
import {
  sanitizeSnapshotData,
  validateReportInput,
} from "../services/reportService.js";

function signToken(userId: string): string {
  process.env.JWT_SECRET = "coinpilot-report-test-secret";
  return jwt.sign(
    {
      userId,
      role: "user",
      fullName: "Report Tester",
      email: "tester@coinpilot.io",
    },
    process.env.JWT_SECRET,
    { expiresIn: "1h" },
  );
}

function buildValidReportPayload() {
  return {
    reportType: "coin-explanation",
    symbols: ["BTCUSDT"],
    timeframe: "1h",
    indicatorPeriod: 14,
    marketDataSnapshot: {
      source: "binance-rest",
      candleCount: 100,
      apiKey: "should-be-stripped",
      nested: { secret: "should-also-be-stripped", ok: true },
    },
    metricsAndIndicators: [
      {
        symbol: "BTCUSDT",
        candleCount: 100,
        metrics: {
          firstClose: 90000,
          latestClose: 92000,
          highestPrice: 93000,
          lowestPrice: 89500,
          totalVolume: 12000,
          percentageChange: 2.22,
        },
        indicators: {
          sma: 91000,
          ema: 91250,
          rsi: 58.4,
        },
      },
    ],
    aiResponse: "Bitcoin closed at $92,000 in the supplied 1h dataset.",
    provider: "google-gemini",
    modelName: "gemini-3-flash-preview",
    generatedAt: "2026-12-15T05:00:00.000Z",
    warnings: [],
  };
}

test("Saved Reports Service & API", async (t) => {
  await t.test("strips sensitive credential keys from marketDataSnapshot", () => {
    const sanitized = sanitizeSnapshotData({
      source: "binance-rest",
      apiKey: "secret-key",
      GEMINI_API_KEY: "gem-123",
      nested: { token: "tok", authorization: "Bearer x", candleCount: 50 },
    }) as Record<string, unknown>;

    assert.equal("apiKey" in sanitized, false);
    assert.equal("GEMINI_API_KEY" in sanitized, false);
    assert.equal(sanitized.source, "binance-rest");
    const nested = sanitized.nested as Record<string, unknown>;
    assert.equal("token" in nested, false);
    assert.equal("authorization" in nested, false);
    assert.equal(nested.candleCount, 50);
  });

  await t.test("validates report payload and rejects malformed comparison", () => {
    const bad = validateReportInput({
      ...buildValidReportPayload(),
      reportType: "coin-comparison",
      symbols: ["BTCUSDT"],
    });
    assert.ok(bad.error);
    assert.match(bad.error, /exactly two unique symbols/i);

    const good = validateReportInput(buildValidReportPayload());
    assert.equal(good.error, undefined);
    assert.ok(good.data);
    assert.equal(
      "apiKey" in good.data.marketDataSnapshot,
      false,
    );
  });

  await t.test("enforces authentication on /api/reports endpoints", async () => {
    const app = createApp();
    const resList = await request(app).get("/api/reports");
    assert.equal(resList.status, 401);

    const resSave = await request(app).post("/api/reports").send({});
    assert.equal(resSave.status, 401);
  });

  await t.test("saves report for authenticated user and rejects invalid body", async (tMock) => {
    const app = createApp();
    const token = signToken("507f1f77bcf86cd799439011");

    const invalidRes = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${token}`)
      .send({ reportType: "invalid-type" });
    assert.equal(invalidRes.status, 400);

    const fakeStored = {
      _id: "65f000000000000000000001",
      userId: "507f1f77bcf86cd799439011",
      ...buildValidReportPayload(),
    };

    const createStub = tMock.mock.method(
      Report,
      "create",
      async () => fakeStored as never,
    );

    const saveRes = await request(app)
      .post("/api/reports")
      .set("Authorization", `Bearer ${token}`)
      .send(buildValidReportPayload());

    assert.equal(saveRes.status, 201);
    assert.equal(saveRes.body.success, true);
    assert.equal(saveRes.body.data._id, "65f000000000000000000001");
    assert.equal(createStub.mock.callCount(), 1);
  });

  await t.test("lists only authenticated user's reports and enforces ownership on :id", async (tMock) => {
    const app = createApp();
    const userAToken = signToken("507f1f77bcf86cd799439011");
    const userBToken = signToken("507f1f77bcf86cd799439022");

    const reportId = "65f000000000000000000002";
    const storedForUserA = {
      _id: reportId,
      userId: "507f1f77bcf86cd799439011",
      ...buildValidReportPayload(),
    };

    tMock.mock.method(Report, "find", (filter: { userId?: string }) => ({
      sort: async () =>
        filter.userId === "507f1f77bcf86cd799439011" ? [storedForUserA] : [],
    }) as never);

    tMock.mock.method(
      Report,
      "findOne",
      async (filter: { _id?: string; userId?: string }) => {
        if (
          filter._id === reportId &&
          filter.userId === "507f1f77bcf86cd799439011"
        ) {
          return storedForUserA as never;
        }
        return null;
      },
    );

    const listA = await request(app)
      .get("/api/reports")
      .set("Authorization", `Bearer ${userAToken}`);
    assert.equal(listA.status, 200);
    assert.equal(listA.body.data.length, 1);

    const getA = await request(app)
      .get(`/api/reports/${reportId}`)
      .set("Authorization", `Bearer ${userAToken}`);
    assert.equal(getA.status, 200);
    assert.equal(getA.body.data._id, reportId);

    const getB = await request(app)
      .get(`/api/reports/${reportId}`)
      .set("Authorization", `Bearer ${userBToken}`);
    assert.equal(getB.status, 404);

    const badId = await request(app)
      .get("/api/reports/not-an-object-id")
      .set("Authorization", `Bearer ${userAToken}`);
    assert.equal(badId.status, 400);
  });
});
