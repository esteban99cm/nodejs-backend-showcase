/**
 * ─── Auth Routes (v1) ───────────────────────────────────────────────────────
 */

import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { authLimiter } from '../../middleware/rate-limit.middleware';
import { loginSchema, refreshTokenSchema } from '../../utils/schemas';
import { authenticate } from '../../middleware/auth.middleware';
import type { AuthController } from '../../controllers/auth.controller';

export const createAuthRouter = (authController: AuthController): Router => {
  const router = Router();

  router.post('/login', authLimiter, validate(loginSchema), authController.login);
  router.post('/refresh', validate(refreshTokenSchema), authController.refresh);
  router.get('/me', authenticate, authController.me);

  return router;
};
