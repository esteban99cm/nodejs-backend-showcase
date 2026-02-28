/**
 * ─── Zod Validation Schemas ─────────────────────────────────────────────────
 *
 * DECISION: Zod for runtime validation + TypeScript inference.
 *
 * WHY ZOD over alternatives?
 *   - TypeScript-first: `z.infer<typeof schema>` gives you the type for free
 *   - Single source of truth: schema IS the type definition
 *   - Composable: schemas can extend / merge / intersect
 *   - Tree-shakeable in v4+ via Valibot-style architecture
 *
 * VALIDATION PHILOSOPHY:
 *   - Validate at the BOUNDARY (API entry point) — this is the middleware
 *   - Coerce where appropriate (query params are always strings)
 *   - Give clear error messages — users shouldn't have to guess the format
 *   - Never trust, even "internal" data
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { z } from 'zod';

// ── User Schemas ────────────────────────────────────────────────────────────

export const createUserSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required').max(100),
    email: z.string().email('Invalid email format'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    role: z.enum(['user', 'admin']).optional().default('user'),
  }),
});

export const updateUserSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid user ID'),
  }),
  body: z
    .object({
      name: z.string().min(1).max(100).optional(),
      email: z.string().email('Invalid email format').optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    id: z.string().uuid('Invalid user ID'),
  }),
});

// ── Auth Schemas ────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email('Invalid email format'),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
});

// ── Pagination ──────────────────────────────────────────────────────────────

export const paginationSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  }),
});

// ── Inferred Types ──────────────────────────────────────────────────────────
// These are derived FROM the schemas, not maintained separately.
// Single source of truth: change the schema, the type updates automatically.

export type CreateUserInput = z.infer<typeof createUserSchema>['body'];
export type UpdateUserInput = z.infer<typeof updateUserSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type PaginationInput = z.infer<typeof paginationSchema>['query'];
