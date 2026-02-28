/**
 * ─── Auth Controller ────────────────────────────────────────────────────────
 *
 * Thin HTTP layer for authentication endpoints.
 * Same principles as UserController — no business logic here.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import type { Request, Response } from 'express';
import { ApiResponse } from '../utils/response';
import { asyncHandler } from '../middleware/error-handler.middleware';
import type { AuthService } from '../services/auth.service';

export class AuthController {
  readonly login: ReturnType<typeof asyncHandler>;
  readonly refresh: ReturnType<typeof asyncHandler>;
  readonly me: ReturnType<typeof asyncHandler>;

  constructor(private readonly authService: AuthService) {
    this.login = asyncHandler(this._login.bind(this));
    this.refresh = asyncHandler(this._refresh.bind(this));
    this.me = asyncHandler(this._me.bind(this));
  }

  private async _login(req: Request, res: Response): Promise<void> {
    const { email, password } = req.body;
    const result = await this.authService.login(email, password);
    ApiResponse.success(res, result, 'Login successful');
  }

  private async _refresh(req: Request, res: Response): Promise<void> {
    const { refreshToken } = req.body;
    const result = await this.authService.refreshToken(refreshToken);
    ApiResponse.success(res, result, 'Token refreshed');
  }

  /** Returns the currently authenticated user's info from the JWT payload */
  private async _me(req: Request, res: Response): Promise<void> {
    ApiResponse.success(res, req.user);
  }
}
