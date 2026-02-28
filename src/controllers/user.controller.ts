/**
 * ─── User Controller ────────────────────────────────────────────────────────
 *
 * DECISION: Thin controller — only handles HTTP concerns.
 *
 * RESPONSIBILITIES:
 *   ✅ Extract data from req (body, params, query)
 *   ✅ Call the service layer
 *   ✅ Format the HTTP response
 *   ❌ No business logic (that's in the service)
 *   ❌ No data access (that's in the repository)
 *   ❌ No validation (that's in the middleware)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Request, Response } from 'express';
import { ApiResponse } from '../utils/response';
import { asyncHandler } from '../middleware/error-handler.middleware';
import type { UserService } from '../services/user.service';

export class UserController {
  readonly createUser: ReturnType<typeof asyncHandler>;
  readonly getUsers: ReturnType<typeof asyncHandler>;
  readonly getUser: ReturnType<typeof asyncHandler>;
  readonly updateUser: ReturnType<typeof asyncHandler>;
  readonly deleteUser: ReturnType<typeof asyncHandler>;

  constructor(private readonly userService: UserService) {
    // Bind + wrap in asyncHandler at construction time.
    // This pattern ensures `this` is correct AND async errors are caught.
    this.createUser = asyncHandler(this._createUser.bind(this));
    this.getUsers = asyncHandler(this._getUsers.bind(this));
    this.getUser = asyncHandler(this._getUser.bind(this));
    this.updateUser = asyncHandler(this._updateUser.bind(this));
    this.deleteUser = asyncHandler(this._deleteUser.bind(this));
  }

  private async _createUser(req: Request, res: Response): Promise<void> {
    const user = await this.userService.createUser(req.body);
    ApiResponse.created(res, user, 'User created successfully');
  }

  private async _getUsers(req: Request, res: Response): Promise<void> {
    const { page = 1, limit = 10 } = req.query as Record<string, string>;
    const { data, total } = await this.userService.getUsers({
      page: Number(page),
      limit: Number(limit),
    });
    ApiResponse.paginated(res, data, Number(page), Number(limit), total);
  }

  private async _getUser(req: Request, res: Response): Promise<void> {
    const id = req.params['id'] as string;
    const user = await this.userService.getUserById(id);
    ApiResponse.success(res, user);
  }

  private async _updateUser(req: Request, res: Response): Promise<void> {
    const id = req.params['id'] as string;
    const user = await this.userService.updateUser(id, req.body);
    ApiResponse.success(res, user, 'User updated successfully');
  }

  private async _deleteUser(req: Request, res: Response): Promise<void> {
    const id = req.params['id'] as string;
    await this.userService.deleteUser(id);
    ApiResponse.noContent(res);
  }
}
