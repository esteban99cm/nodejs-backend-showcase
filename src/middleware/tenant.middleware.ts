/**
 * ─── Multi-Tenant Middleware ────────────────────────────────────────────────
 *
 * DECISION: Header-based tenant identification with opt-in activation.
 *
 * MULTI-TENANT ARCHITECTURE APPROACHES:
 *
 *   ┌──────────────────┬───────────────────────────────────────────────┐
 *   │ Strategy         │ Description                                   │
 *   ├──────────────────┼───────────────────────────────────────────────┤
 *   │ Shared DB        │ Single DB, tenant_id column on every table   │
 *   │ Schema per tenant│ Single DB, one schema per tenant             │
 *   │ DB per tenant    │ Complete isolation, highest cost              │
 *   └──────────────────┴───────────────────────────────────────────────┘
 *
 * THIS IMPLEMENTATION:
 *   - Uses `X-Tenant-ID` header (set by API gateway or client)
 *   - Attaches tenantId to req for downstream use
 *   - Repository layer would add `WHERE tenant_id = ?` to every query
 *   - Toggled via `MULTI_TENANT_ENABLED` env var
 *
 * WHY HEADER-BASED?
 *   - Clean: no URL pollution (`/api/v1/users` vs `/api/v1/tenants/:id/users`)
 *   - Gateway-friendly: API gateway extracts tenant from subdomain/token
 *   - Easy to test: just set a header
 *
 * SECURITY:
 *   - In production, the gateway MUST set the header — clients cannot forge it
 *   - Validate tenant exists (cache tenant list in Redis)
 *   - Every DB query MUST include tenant scope — enforce at repository layer
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { UnauthorizedError } from '../utils/errors';
import { TenantId } from '../types';

const TENANT_HEADER = 'x-tenant-id';

export const tenantContext = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  // Skip tenant resolution when multi-tenancy is disabled
  if (!config.multiTenant.enabled) {
    next();
    return;
  }

  const tenantHeader = req.headers[TENANT_HEADER];

  if (typeof tenantHeader !== 'string' || tenantHeader.length === 0) {
    next(new UnauthorizedError('Missing X-Tenant-ID header'));
    return;
  }

  // In production: validate tenant exists (Redis lookup)
  // For now: trust the gateway
  req.tenantId = TenantId(tenantHeader);
  next();
};
