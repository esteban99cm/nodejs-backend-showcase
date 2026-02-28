/**
 * ─── Route Composition & DI Wiring ──────────────────────────────────────────
 *
 * DECISION: All dependency wiring happens in one place (composition root).
 *
 * This file is the "table of contents" for the API:
 *   - v1 routes: /api/v1/auth, /api/v1/users, /api/v1/events
 *   - v2 routes: /api/v2/users (enriched response)
 *
 * WHY A SINGLE COMPOSITION ROOT?
 *   - All dependencies are visible in one file
 *   - Easy to trace "who depends on what"
 *   - Swapping implementations (e.g., mock repo for tests) is a one-line change
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { Router } from 'express';
import { container } from '../container';
import { createAuthRouter } from './v1/auth.routes';
import { createUserRouter } from './v1/user.routes';
import { createEventsRouter } from './v1/events.routes';
import { createUserRouterV2 } from './v2/user.routes';
import type { AuthController } from '../controllers/auth.controller';
import type { UserController } from '../controllers/user.controller';
import type { UserService } from '../services/user.service';

export const createRouter = (): Router => {
  // Resolve dependencies from the container
  const authController = container.resolve<AuthController>('authController');
  const userController = container.resolve<UserController>('userController');
  const userService = container.resolve<UserService>('userService');

  const router = Router();

  // ── v1 ─────────────────────────────────────────────────────────────────
  router.use('/v1/auth', createAuthRouter(authController));
  router.use('/v1/users', createUserRouter(userController));
  router.use('/v1/events', createEventsRouter());

  // ── v2 (coexists with v1 — clients migrate at their own pace) ──────────
  router.use('/v2/users', createUserRouterV2(userService));

  return router;
};
