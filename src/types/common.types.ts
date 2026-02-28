/**
 * ─── Common Types ────────────────────────────────────────────────────────────
 *
 * DECISION: Centralized shared types demonstrate several TypeScript concepts:
 *
 * 1. **Branded Types** — Prevent ID mix-ups at compile time (UserId vs TenantId).
 *    This is a pattern senior TS devs use to catch "stringly typed" bugs.
 *
 * 2. **Utility Types** — We create project-specific utilities beyond Pick/Omit.
 *
 * 3. **Generic Constraints** — Show how to build reusable, type-safe abstractions.
 *
 * WHY NOT `any`?
 *   `any` disables the type checker entirely. We use `unknown` when the type is
 *   genuinely unknown and narrow it explicitly. tsconfig `strict: true` +
 *   `noUncheckedIndexedAccess` enforce this project-wide.
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ────────────────────────────────────────────────────────────────────────────
// Branded / Nominal Types
// ────────────────────────────────────────────────────────────────────────────
// TypeScript uses structural typing — two identical shapes are interchangeable.
// Branded types add a phantom property that makes each type unique at compile
// time while keeping runtime as a plain string.

declare const __brand: unique symbol;

/**
 * Generic brand wrapper — reusable for any nominal type.
 *
 * @example
 *   type UserId = Brand<string, 'UserId'>;
 *   type OrderId = Brand<string, 'OrderId'>;
 *   // UserId and OrderId are NOT assignable to each other ✅
 */
export type Brand<T, B extends string> = T & { readonly [__brand]: B };

export type UserId = Brand<string, 'UserId'>;
export type TenantId = Brand<string, 'TenantId'>;
export type CorrelationId = Brand<string, 'CorrelationId'>;

// Factory functions — the only way to create branded values
export const UserId = (id: string): UserId => id as UserId;
export const TenantId = (id: string): TenantId => id as TenantId;
export const CorrelationId = (id: string): CorrelationId => id as CorrelationId;

// ────────────────────────────────────────────────────────────────────────────
// Custom Utility Types
// ────────────────────────────────────────────────────────────────────────────

/** Make specific properties optional while keeping the rest required */
export type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/** Make specific properties required while keeping the rest unchanged */
export type RequiredBy<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>;

/** Extract the resolved type from a Promise */
export type Awaited<T> = T extends Promise<infer U> ? U : T;

/** Create a strictly typed dictionary */
export type Dictionary<T> = Record<string, T>;

/**
 * DeepReadonly — recursively marks all properties as readonly.
 * Useful for config objects that should never be mutated at runtime.
 */
export type DeepReadonly<T> = {
  readonly [K in keyof T]: T[K] extends object ? DeepReadonly<T[K]> : T[K];
};

// ────────────────────────────────────────────────────────────────────────────
// Pagination
// ────────────────────────────────────────────────────────────────────────────

export interface PaginationParams {
  page: number;
  limit: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// ────────────────────────────────────────────────────────────────────────────
// API Envelope — consistent response shape across all endpoints
// ────────────────────────────────────────────────────────────────────────────

export interface ApiSuccessResponse<T> {
  status: 'success';
  message?: string;
  data: T;
}

export interface ApiErrorResponse {
  status: 'error';
  message: string;
  errors?: Array<{ field: string; message: string }>;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

// ────────────────────────────────────────────────────────────────────────────
// Base Entity — every domain entity extends this
// ────────────────────────────────────────────────────────────────────────────

export interface BaseEntity {
  createdAt: string;
  updatedAt: string;
}

// ────────────────────────────────────────────────────────────────────────────
// Role-based access
// ────────────────────────────────────────────────────────────────────────────

export const Roles = {
  USER: 'user',
  ADMIN: 'admin',
} as const;

/** Union type derived from object values — easily extensible without maintaining a separate enum */
export type Role = (typeof Roles)[keyof typeof Roles];
