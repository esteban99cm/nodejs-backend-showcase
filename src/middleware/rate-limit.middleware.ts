/**
 * ─── Rate Limiting ──────────────────────────────────────────────────────────
 *
 * DECISION: In-memory rate limiting for single-instance; Redis store for scale.
 *
 * HOW RATE LIMITING WORKS:
 *   - Track request count per IP within a sliding/fixed window
 *   - Return 429 Too Many Requests when threshold is exceeded
 *   - Include Retry-After and RateLimit-* headers (IETF draft standard)
 *
 * SCALING STRATEGY:
 *   Single server  → in-memory store (express-rate-limit default)
 *   Multiple servers → Redis store (rate-limit-redis) — shared state
 *   API Gateway     → rate limit at the gateway layer (Kong, AWS API GW)
 *
 * TIERED LIMITS:
 *   - General API: 100 req / 15 min per IP
 *   - Auth endpoints: 5 failed attempts / 15 min (brute-force protection)
 *   - Premium tiers: higher limits per API key (future: token-bucket)
 *
 * WHY `skipSuccessfulRequests` ON AUTH?
 *   Legitimate users who log in successfully shouldn't be penalized.
 *   Only failed attempts count — this specifically stops brute-force attacks.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import rateLimit from 'express-rate-limit';
import { config } from '../config';

/** General API rate limiter — applied to all /api routes */
export const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  standardHeaders: true, // RateLimit-* headers (draft-6)
  legacyHeaders: false, // Disable X-RateLimit-* headers
  message: {
    status: 'error',
    message: 'Too many requests from this IP, please try again later.',
  },
});

/** Stricter limiter for authentication endpoints */
export const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Only count failed attempts
  message: {
    status: 'error',
    message:
      'Too many failed authentication attempts, please try again later.',
  },
});
