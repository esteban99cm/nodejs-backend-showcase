/**
 * ─── Application Entry Point ────────────────────────────────────────────────
 *
 * DECISION: Separate app creation from server start.
 *
 * WHY?
 *   - `createApp()` can be imported in tests without starting the HTTP server
 *   - Graceful shutdown logic is centralized here
 *   - Process-level error handlers are set up once
 *
 * GRACEFUL SHUTDOWN:
 *   1. Receive signal (SIGTERM from Kubernetes, SIGINT from Ctrl+C)
 *   2. Stop accepting new connections
 *   3. Wait for in-flight requests to complete
 *   4. Close database connections, flush logs, cleanup resources
 *   5. Exit process
 *
 *   WHY? Without graceful shutdown, in-flight requests get dropped during
 *   deployments. Kubernetes sends SIGTERM and waits for terminationGracePeriod
 *   (default 30s) before force-killing (SIGKILL).
 *
 * UNHANDLED ERRORS:
 *   - unhandledRejection: Promise rejected without a .catch()
 *   - uncaughtException: Synchronous throw without try/catch
 *   Both trigger graceful shutdown — the process is in an unknown state.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import 'dotenv/config';
import { createApp } from './app';
import { config } from './config';
import { logger } from './middleware/logger.middleware';
import { container } from './container';
import { JobQueue } from './jobs/queue';
import { handleWelcomeEmail } from './jobs/handlers/email.job';
import { EventBus } from './services/event-bus.service';
import { broadcastEvent } from './routes/v1/events.routes';

// ── Register background job handlers ────────────────────────────────────────
const jobQueue = container.resolve<JobQueue>('jobQueue');
jobQueue.registerHandler('welcome-email', handleWelcomeEmail);

// ── Wire event bus to SSE broadcast ─────────────────────────────────────────
const eventBus = container.resolve<EventBus>('eventBus');
eventBus.on('user.created', (payload: unknown) => {
  broadcastEvent('user.created', payload);
});

// ── Start server ────────────────────────────────────────────────────────────
const app = createApp();

const server = app.listen(config.port, () => {
  logger.info(
    `🚀  Server running on http://localhost:${config.port}  [${config.env}]`,
  );
  logger.info('─────────────────────────────────────────────────');
  logger.info('Available endpoints:');
  logger.info('  GET    /health');
  logger.info('  POST   /api/v1/auth/login');
  logger.info('  POST   /api/v1/auth/refresh');
  logger.info('  GET    /api/v1/auth/me');
  logger.info('  POST   /api/v1/users');
  logger.info('  GET    /api/v1/users          (admin)');
  logger.info('  GET    /api/v1/users/:id');
  logger.info('  PATCH  /api/v1/users/:id');
  logger.info('  DELETE /api/v1/users/:id      (admin)');
  logger.info('  GET    /api/v1/events/stream  (SSE)');
  logger.info('  GET    /api/v2/users          (admin, enriched)');
  logger.info('  GET    /api/v2/users/:id      (enriched)');
  logger.info('─────────────────────────────────────────────────');
});

// ── Graceful Shutdown ───────────────────────────────────────────────────────

const shutdown = (signal: string): void => {
  logger.info(`Received ${signal}. Gracefully shutting down…`);

  server.close(() => {
    logger.info('HTTP server closed.');
    // Cleanup: close DB pools, flush logs, destroy caches, etc.
    process.exit(0);
  });

  // Force exit if server hangs for more than 10s
  setTimeout(() => {
    logger.error('Forced shutdown after timeout.');
    process.exit(1);
  }, 10_000).unref();
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// ── Unhandled Error Guards ──────────────────────────────────────────────────

process.on('unhandledRejection', (reason: unknown) => {
  logger.error({ reason }, 'Unhandled Promise Rejection');
  shutdown('unhandledRejection');
});

process.on('uncaughtException', (error: Error) => {
  logger.error({ error: error.message, stack: error.stack }, 'Uncaught Exception');
  shutdown('uncaughtException');
});
