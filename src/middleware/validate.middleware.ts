/**
 * ─── Validation Middleware ──────────────────────────────────────────────────
 *
 * DECISION: Validate at the boundary using Zod schemas.
 *
 * WHY AT THE BOUNDARY?
 *   - Invalid data is rejected before it reaches business logic
 *   - Service layer can trust its inputs are well-typed
 *   - Error messages are user-friendly and specific to each field
 *
 * HOW IT WORKS:
 *   1. Route passes a Zod schema to `validate(schema)`
 *   2. Middleware parses `{ body, query, params }` against the schema
 *   3. If valid: replaced with coerced/transformed values, call next()
 *   4. If invalid: throw ValidationError with field-level details
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ValidationError } from '../utils/errors';

export const validate = (schema: z.ZodType) => {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const parsed = await schema.parseAsync({
        body: req.body,
        query: req.query,
        params: req.params,
      });

      // Replace req values with coerced/transformed values from Zod
      const p = parsed as Record<string, unknown>;
      if (p['body'] !== undefined) req.body = p['body'];
      if (p['query'] !== undefined) req.query = p['query'] as Record<string, string>;
      if (p['params'] !== undefined) req.params = p['params'] as Record<string, string>;

      next();
    } catch (error) {
      if (error instanceof z.ZodError) {
        const issues = error.issues ?? [];
        const errors = issues.map((err) => ({
          field: err.path.join('.'),
          message: err.message,
        }));
        next(new ValidationError('Validation failed', errors));
      } else {
        next(error);
      }
    }
  };
};
