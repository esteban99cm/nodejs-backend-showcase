/**
 * ─── Auth Types ─────────────────────────────────────────────────────────────
 *
 * Typed JWT payloads prevent "trust the any" bugs.
 * The token payload is a strict interface — adding a field means updating it
 * here so every consumer is aware of the change.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Role, UserId, TenantId } from './common.types';

export interface AccessTokenPayload {
  userId: UserId;
  email: string;
  role: Role;
  tenantId?: TenantId; // Multi-tenant: included when tenant context is set
}

export interface RefreshTokenPayload {
  userId: UserId;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: {
    id: UserId;
    name: string;
    email: string;
    role: Role;
  };
}
