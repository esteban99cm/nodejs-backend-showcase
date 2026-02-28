/**
 * ─── Express App Factory ────────────────────────────────────────────────────
 *
 * DECISION: Factory function that creates and configures the Express app.
 *
 * WHY A FACTORY?
 *   - Testable: tests can create fresh instances without port binding
 *   - Clean: middleware order is explicit and documented
 *   - Configurable: can pass options for different test scenarios
 *
 * MIDDLEWARE ORDER MATTERS:
 *   1. Correlation ID (first — so all subsequent logs include it)
 *   2. Security headers (Helmet)
 *   3. CORS
 *   4. Compression
 *   5. Body parsing
 *   6. Tenant context (multi-tenant)
 *   7. Request logging
 *   8. Rate limiting
 *   9. Routes
 *   10. 404 handler
 *   11. Error handler (MUST be last)
 *
 * SECURITY LAYERS (defense in depth):
 *   - Helmet: sets secure headers (CSP, HSTS, X-Frame-Options, etc.)
 *   - CORS: restricts which origins can call the API
 *   - Rate limiting: prevents abuse and DDoS
 *   - Input validation: Zod schemas on every endpoint
 *   - Auth: JWT verification + role-based authorization
 *   - Error handler: never leaks internal details in production
 * ─────────────────────────────────────────────────────────────────────────────
 */

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { config } from './config';
import { correlationId } from './middleware/correlation-id.middleware';
import { tenantContext } from './middleware/tenant.middleware';
import { requestLogger } from './middleware/logger.middleware';
import { apiLimiter } from './middleware/rate-limit.middleware';
import { errorHandler } from './middleware/error-handler.middleware';
import { createRouter } from './routes';

export const createApp = (): express.Express => {
  const app = express();

  // ── 1. Observability ────────────────────────────────────────────────────
  app.use(correlationId);

  // ── 2. Security ─────────────────────────────────────────────────────────
  app.use(helmet());
  app.use(
    cors({
      origin: [...config.cors.origins],
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID', 'X-Correlation-ID'],
      credentials: true,
    }),
  );

  // ── 3. Performance ─────────────────────────────────────────────────────
  app.use(compression());

  // ── 4. Body Parsing ─────────────────────────────────────────────────────
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // ── 5. Multi-Tenant Context ────────────────────────────────────────────
  app.use(tenantContext);

  // ── 6. Request Logging ─────────────────────────────────────────────────
  app.use(requestLogger);

  // ── 7. Rate Limiting ───────────────────────────────────────────────────
  app.use('/api', apiLimiter);

  // ── 8. Health Check ────────────────────────────────────────────────────
  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      env: config.env,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      memory: process.memoryUsage(), // Useful for monitoring memory leaks
    });
  });

  // ── 9. API Routes ──────────────────────────────────────────────────────
  app.use('/api', createRouter());

  // ── 10. 404 Handler ────────────────────────────────────────────────────
  app.use((req, res) => {
    res.status(404).json({
      status: 'error',
      message: `Cannot ${req.method} ${req.originalUrl}`,
    });
  });

  // ── 11. Global Error Handler (must be last) ────────────────────────────
  app.use(errorHandler);

  return app;
};
