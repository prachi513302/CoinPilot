import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import request from "supertest";

import { createApp } from "../app.js";
import { signAuthToken, verifyAuthToken } from "../utils/jwt.js";

test("Security headers, JWT verification, and input body validation", async (t) => {
  await t.test("sets Helmet security headers on API responses", async () => {
    const app = createApp();
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.headers["x-content-type-options"], "nosniff");
    assert.ok(res.headers["x-frame-options"]);
  });

  await t.test("signAuthToken and verifyAuthToken enforce HS256 and role schema", () => {
    process.env.JWT_SECRET = "coinpilot-security-test-secret";
    const token = signAuthToken({ userId: "507f1f77bcf86cd799439011", role: "user" });
    const decoded = verifyAuthToken(token);
    assert.deepEqual(decoded, {
      userId: "507f1f77bcf86cd799439011",
      role: "user",
    });

    const badRoleToken = jwt.sign(
      { userId: "507f1f77bcf86cd799439011", role: "superuser" },
      process.env.JWT_SECRET,
      { algorithm: "HS256" }
    );
    assert.throws(() => verifyAuthToken(badRoleToken), /Invalid token payload/);

    const noneAlgToken = jwt.sign(
      { userId: "507f1f77bcf86cd799439011", role: "user" },
      "",
      { algorithm: "none" }
    );
    assert.throws(() => verifyAuthToken(noneAlgToken));
  });

  await t.test("rejects array or malformed JSON bodies cleanly with 400", async () => {
    process.env.JWT_SECRET = "coinpilot-security-test-secret";
    const token = signAuthToken({ userId: "507f1f77bcf86cd799439011", role: "user" });
    const app = createApp();

    const alertRes = await request(app)
      .post("/api/alerts")
      .set("Authorization", `Bearer ${token}`)
      .send(["BTCUSDT"]);
    assert.equal(alertRes.status, 400);

    const watchlistRes = await request(app)
      .post("/api/watchlist")
      .set("Authorization", `Bearer ${token}`)
      .send(["BTCUSDT"]);
    assert.equal(watchlistRes.status, 400);

    const txRes = await request(app)
      .post("/api/transactions")
      .set("Authorization", `Bearer ${token}`)
      .send(["BTCUSDT"]);
    assert.equal(txRes.status, 400);
  });
});
