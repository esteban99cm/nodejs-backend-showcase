/**
 * ─── Global Error Handler ───────────────────────────────────────────────────
 *
 * DECISION: Single centralized error handler as the LAST Express middleware.
 *
 * HOW IT WORKS:
 *   1. Any layer throws an AppError subclass (or an unexpected Error)
 *   2. asyncHandler catches it and calls next(error)
 *   3. Express routes it to this 4-argument middleware
 *   4. We format a consistent response and log appropriately
 *
 * SECURITY:
 *   - In production, internal error details are NEVER leaked to the client
 *   - Stack traces go to logs only
 *   - Operational errors (isOperational=true) return their message as-is
 *   - Programming errors return generic "Internal server error"
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Request, Response, NextFunction } from 'express';
import { AppError, ValidationError } from '../utils/errors';
import { logger } from './logger.middleware';
import { config } from '../config';

/**
 * Must have 4 parameters — Express uses arity to identify error middleware.
 */
export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _next: NextFunction,
): void => {
  // ── Known operational errors ──────────────────────────────────────────
  if (err instanceof AppError) {
    const body: Record<string, unknown> = {
      status: 'error',
      message: err.message,
    };

    if (err instanceof ValidationError && err.errors) {
      body['errors'] = err.errors;
    }

    res.status(err.statusCode).json(body);
    return;
  }

  // ── Unexpected / programming errors ───────────────────────────────────
  logger.error({
    correlationId: req.correlationId,
    error: err.message,
    stack: err.stack,
    method: req.method,
    url: req.originalUrl,
  });

  const message = config.isProduction ? 'Internal server error' : err.message;

  res.status(500).json({ status: 'error', message });
};

/**
 * Wraps async route handlers so thrown/rejected errors are forwarded to next().
 * Without this, unhandled promise rejections would crash the process.
 */
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
