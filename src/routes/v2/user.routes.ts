/**
 * ─── User Routes (v2) ───────────────────────────────────────────────────────
 *
 * DECISION: URL path versioning for API evolution.
 *
 * API VERSIONING STRATEGIES:
 *
 *   ┌────────────────────┬─────────────────────────────────────────────────┐
 *   │ Strategy           │ Trade-offs                                       │
 *   ├────────────────────┼─────────────────────────────────────────────────┤
 *   │ URL path (/v1/)    │ Simple, explicit, easy to route. Industry std.  │
 *   │ Header (Accept)    │ Cleaner URLs, harder to test in browser.         │
 *   │ Query param (?v=2) │ Easy to use, but clutters URLs.                  │
 *   └────────────────────┴─────────────────────────────────────────────────┘
 *
 * BACKWARD COMPATIBILITY RULES:
 *   ✅ Adding new fields to responses (additive)
 *   ✅ Adding new optional query parameters
 *   ✅ Adding new endpoints
 *   ❌ Removing fields from responses (breaking)
 *   ❌ Changing field types (breaking)
 *   ❌ Changing URL structure (breaking)
 *
 * WHEN TO CREATE A NEW VERSION:
 *   Only for BREAKING changes. Non-breaking changes go into the current version.
 *   v2 deprecates v1 features that are being replaced.
 *
 * THIS v2 EXAMPLE:
 *   - Adds `status` field to user response (additive — could be in v1 too)
 *   - Returns users with an expanded profile shape
 *   - Demonstrates that v1 and v2 can coexist and share the same service layer
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { Router, type Request, type Response } from 'express';
import { validate } from '../../middleware/validate.middleware';
import { authenticate, authorize } from '../../middleware/auth.middleware';
import { paginationSchema, userIdParamSchema } from '../../utils/schemas';
import { asyncHandler } from '../../middleware/error-handler.middleware';
import type { UserService } from '../../services/user.service';

/**
 * v2 introduces an expanded response shape.
 * The service layer is the SAME — only the presentation changes.
 */
export const createUserRouterV2 = (userService: UserService): Router => {
  const router = Router();

  // GET /v2/users — expanded response with computed fields
  router.get(
    '/',
    authenticate,
    authorize('admin'),
    validate(paginationSchema),
    asyncHandler(async (req: Request, res: Response): Promise<void> => {
      const { page = 1, limit = 10 } = req.query as Record<string, string>;
      const { data, total } = await userService.getUsers({
        page: Number(page),
        limit: Number(limit),
      });

      // v2 enriches the response with additional metadata
      const enriched = data.map((user) => ({
        ...user,
        // New v2 fields — backward compatible (additive only)
        displayName: user.name.toUpperCase(),
        _links: {
          self: `/api/v2/users/${user.id}`,
          // HATEOAS-style links for discoverability
        },
      }));

      res.json({
        status: 'success',
        data: enriched,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit)),
        },
        _meta: {
          apiVersion: '2.0',
          deprecations: [],
        },
      });
    }),
  );

  // GET /v2/users/:id — same pattern, enriched response
  router.get(
    '/:id',
    authenticate,
    validate(userIdParamSchema),
    asyncHandler(async (req: Request, res: Response): Promise<void> => {
      const id = req.params['id'] as string;
      const user = await userService.getUserById(id);

      res.json({
        status: 'success',
        data: {
          ...user,
          displayName: user.name.toUpperCase(),
          _links: {
            self: `/api/v2/users/${user.id}`,
          },
        },
        _meta: { apiVersion: '2.0' },
      });
    }),
  );

  return router;
};
