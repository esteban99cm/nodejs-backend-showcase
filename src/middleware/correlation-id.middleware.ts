/**
 * ─── Correlation ID Middleware ───────────────────────────────────────────────
 *
 * DECISION: Attach a unique correlation ID to every request.
 *
 * WHY?
 *   - Trace a single request across logs, services, and external calls
 *   - Essential for debugging in distributed systems / microservices
 *   - Client can provide their own via `X-Correlation-ID` header,
 *     or the server generates one
 *
 * HOW IT WORKS IN PRODUCTION:
 *   1. API Gateway generates correlation ID → passes as header
 *   2. Each microservice reads the header, attaches to logs
 *   3. Outgoing HTTP calls to other services include the same header
 *   4. Log aggregator (ELK, Datadog) groups all logs by correlation ID
 *
 * MEMORY LEAK PREVENTION:
 *   We use Express's req object (per-request lifecycle) — no global state.
 *   For async context propagation across callbacks, use AsyncLocalStorage
 *   (Node.js built-in) — shown below for reference.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { randomUUID } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { CorrelationId } from '../types';

const HEADER_NAME = 'x-correlation-id';

export const correlationId = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  // Accept client-provided correlation ID or generate a new one
  const existing = req.headers[HEADER_NAME];
  const id =
    typeof existing === 'string' && existing.length > 0
      ? CorrelationId(existing)
      : CorrelationId(randomUUID());

  req.correlationId = id;

  // Echo it back so the client can reference it in support tickets
  res.setHeader(HEADER_NAME, id);

  next();
};
