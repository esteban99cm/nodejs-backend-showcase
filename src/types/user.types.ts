/**
 * ─── User Domain Types ──────────────────────────────────────────────────────
 *
 * DECISION: We model domain objects with SEPARATE types for each lifecycle stage:
 *   - UserEntity         — full DB row (includes password hash)
 *   - User               — safe public projection (no password)
 *   - CreateUserDTO       — input for creation
 *   - UpdateUserDTO       — input for partial updates
 *
 * WHY?
 *   Prevents accidentally leaking password hashes to the API layer.
 *   TypeScript enforces this at compile time — if a controller tries to
 *   return a UserEntity, the type checker will flag the password field.
 *
 * INTERFACE vs TYPE:
 *   We use `interface` for object shapes (they support declaration merging
 *   and produce clearer error messages). We use `type` for unions, mapped
 *   types, and aliases.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { BaseEntity, Role, UserId } from './common.types';

// ────────────────────────────────────────────────────────────────────────────
// Entity — full DB row, NEVER returned from API
// ────────────────────────────────────────────────────────────────────────────

export interface UserEntity extends BaseEntity {
  id: UserId;
  name: string;
  email: string;
  password: string; // bcrypt hash — never leaves the service layer
  role: Role;
}

// ────────────────────────────────────────────────────────────────────────────
// Public projection — safe to serialize over the wire
// ────────────────────────────────────────────────────────────────────────────

export type User = Omit<UserEntity, 'password'>;

// ────────────────────────────────────────────────────────────────────────────
// DTOs — strict shapes for write operations
// ────────────────────────────────────────────────────────────────────────────

export interface CreateUserDTO {
  name: string;
  email: string;
  password: string;
  role?: Role;
}

/** Partial update — at least one field required (enforced at validation layer) */
export interface UpdateUserDTO {
  name?: string;
  email?: string;
}

// ────────────────────────────────────────────────────────────────────────────
// Repository contracts — interface-based so swapping DB is a config change
// ────────────────────────────────────────────────────────────────────────────

export interface UserFilters {
  page: number;
  limit: number;
}

export interface UserListResult {
  data: UserEntity[];
  total: number;
}
