/**
 * ─── Types Barrel Export ────────────────────────────────────────────────────
 *
 * DECISION: Single entry point for all shared types.
 * In a monorepo, this file (or a `@org/types` package) is the contract between
 * frontend and backend. Both import from the same source of truth.
 *
 * This pattern answers: "How do you share types between frontend and backend?"
 * ─────────────────────────────────────────────────────────────────────────────
 */

export * from './common.types';
export * from './user.types';
export * from './auth.types';
