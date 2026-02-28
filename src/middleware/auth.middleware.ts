/**
 * ─── Authentication & Authorization Middleware ──────────────────────────────
 *
 * DECISION: Stateless JWT auth with separate access + refresh tokens.
 *
 * WHY STATELESS JWT?
 *   - Scales horizontally: no shared session store needed
 *   - Works across microservices: any service can verify the token
 *   - Short-lived access tokens (15m) limit damage from theft
 *   - Refresh tokens (7d) provide UX without re-login
 *
 * TRADE-OFFS:
 *   - Cannot instantly revoke access tokens (use short expiry + refresh flow)
 *   - For instant revocation: add a token blacklist in Redis (checked here)
 *   - Token payload should be minimal — don't store large objects
 *
 * AUTH AT SCALE:
 *   - Gateway validates JWT → passes claims as headers to internal services
 *   - Or: each service validates independently (zero-trust, more resilient)
 *   - RBAC (Role-Based Access Control) for coarse permissions
 *   - ABAC (Attribute-Based) for fine-grained rules (ownership, tenant, etc.)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { UnauthorizedError, ForbiddenError } from '../utils/errors';
import type { AccessTokenPayload, Role } from '../types';

/**
 * Verifies the Bearer JWT and attaches the typed payload to `req.user`.
 */
export const authenticate = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedError('No token provided');
    }

    const token = authHeader.slice(7); // More explicit than replace()
    const payload = jwt.verify(
      token,
      config.jwt.secret,
    ) as AccessTokenPayload;

    req.user = payload;
    next();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.name === 'JsonWebTokenError' ||
        error.name === 'TokenExpiredError')
    ) {
      next(new UnauthorizedError('Invalid or expired token'));
    } else {
      next(error);
    }
  }
};

/**
 * Role-based authorization — must be used AFTER `authenticate`.
 *
 * Usage: `authorize('admin')` or `authorize('admin', 'moderator')`
 */
export const authorize = (...roles: Role[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Not authenticated'));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }

    next();
  };
};
