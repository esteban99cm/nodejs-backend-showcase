/**
 * ─── Express Augmentation ───────────────────────────────────────────────────
 *
 * DECISION: We augment Express's Request interface via declaration merging.
 * This is the idiomatic TS way to add custom properties (user, correlationId,
 * tenantId) set by middleware and consumed downstream.
 *
 * WHY declaration merging over a custom interface?
 *   - Works seamlessly with the Express ecosystem
 *   - No wrapper types or casting required in route handlers
 *   - Every handler function automatically sees the extra properties
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { AccessTokenPayload } from './auth.types';
import type { CorrelationId, TenantId } from './common.types';

declare global {
  namespace Express {
    interface Request {
      /** Populated by authenticate middleware */
      user?: AccessTokenPayload;
      /** Populated by correlationId middleware — traces a request through logs */
      correlationId?: CorrelationId;
      /** Populated by tenant middleware — scopes data access in multi-tenant mode */
      tenantId?: TenantId;
    }
  }
}
