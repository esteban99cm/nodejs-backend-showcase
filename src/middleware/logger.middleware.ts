/**
 * ─── Structured Logger ──────────────────────────────────────────────────────
 *
 * DECISION: Pino for structured JSON logging.
 *
 * WHY PINO?
 *   - 5x faster than Winston (benchmarks: https://getpino.io)
 *   - JSON output is machine-parseable (ELK, Datadog, CloudWatch)
 *   - pino-pretty for human-readable dev output
 *   - Child loggers for request-scoped context (correlation IDs)
 *
 * LOGGING PHILOSOPHY:
 *   - INFO:  Request completed, server started (normal operations)
 *   - WARN:  Rate limited, deprecated endpoint hit, slow query
 *   - ERROR: Unhandled exception, external service down
 *   - DEBUG: Detailed flow for troubleshooting (off in production)
 *
 * OBSERVABILITY STACK (production):
 *   Pino → stdout → log shipper (Fluentd/Vector) → Elasticsearch/Datadog
 *   Never write to files in containers — stdout is the universal interface.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import pino from 'pino';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config';

const loggerOptions: pino.LoggerOptions = {
  level: config.logLevel,
  // Redact sensitive fields from logs — never log passwords or tokens
  redact: {
    paths: ['req.headers.authorization', 'password', 'refreshToken'],
    censor: '[REDACTED]',
  },
};

// In production: raw JSON to stdout (parsed by log aggregator)
// In development: pretty-printed with colors
if (!config.isProduction) {
  loggerOptions.transport = {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'HH:MM:ss',
      ignore: 'pid,hostname',
    },
  };
}

export const logger = pino(loggerOptions);

/**
 * HTTP request logging middleware.
 * Logs method, URL, status code, and duration for every request.
 * Includes correlationId when available (set by correlation-id middleware).
 */
export const requestLogger = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;

    logger.info({
      correlationId: req.correlationId,
      method: req.method,
      url: req.originalUrl,
      status: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  });

  next();
};
