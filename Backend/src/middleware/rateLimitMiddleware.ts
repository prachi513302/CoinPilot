import { rateLimit } from "express-rate-limit";

const isTestEnv = (): boolean => process.env.NODE_ENV === "test";

/**
 * Strict rate limiter for authentication and password-reset endpoints.
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again later.",
  },
});

/**
 * Rate limiter for AI generation endpoints backed by Groq.
 */
export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: isTestEnv,
  message: {
    success: false,
    message: "Too many AI requests. Please wait a moment and try again.",
  },
});
