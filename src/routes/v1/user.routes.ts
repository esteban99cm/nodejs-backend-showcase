/**
 * ─── User Routes (v1) ───────────────────────────────────────────────────────
 */

import { Router } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { authenticate, authorize } from '../../middleware/auth.middleware';
import {
  createUserSchema,
  updateUserSchema,
  userIdParamSchema,
  paginationSchema,
} from '../../utils/schemas';
import type { UserController } from '../../controllers/user.controller';

export const createUserRouter = (userController: UserController): Router => {
  const router = Router();

  // POST /users — public registration
  router.post('/', validate(createUserSchema), userController.createUser);

  // GET /users — admin only
  router.get(
    '/',
    authenticate,
    authorize('admin'),
    validate(paginationSchema),
    userController.getUsers,
  );

  // GET /users/:id — any authenticated user
  router.get(
    '/:id',
    authenticate,
    validate(userIdParamSchema),
    userController.getUser,
  );

  // PATCH /users/:id — any authenticated user
  router.patch(
    '/:id',
    authenticate,
    validate(updateUserSchema),
    userController.updateUser,
  );

  // DELETE /users/:id — admin only
  router.delete(
    '/:id',
    authenticate,
    authorize('admin'),
    validate(userIdParamSchema),
    userController.deleteUser,
  );

  return router;
};
