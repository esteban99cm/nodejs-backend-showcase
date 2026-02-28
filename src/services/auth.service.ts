/**
 * ─── Auth Service ───────────────────────────────────────────────────────────
 *
 * DECISION: JWT-based stateless authentication with access + refresh tokens.
 *
 * TOKEN STRATEGY:
 *   Access token:  Short-lived (15m), carries user claims
 *   Refresh token: Long-lived (7d), used to get new access tokens
 *
 * SECURITY MEASURES:
 *   1. Constant-time comparison: prevents timing attacks on login
 *      (bcrypt.compare against a dummy hash even if user doesn't exist)
 *   2. Generic error message: "Invalid email or password" — never reveal
 *      whether the email exists (prevents user enumeration)
 *   3. Short token expiry: limits damage if a token is stolen
 *   4. Separate secrets: access and refresh tokens use different secrets
 *
 * SCALING AUTH:
 *   - Stateless JWT: no session store, works across services
 *   - For instant revocation: add Redis blacklist (check in auth middleware)
 *   - API Gateway: centralize token validation at the gateway
 *   - OAuth2/OIDC: delegate auth to identity provider (Auth0, Keycloak)
 * ─────────────────────────────────────────────────────────────────────────────
 */

import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { config } from '../config';
import { UnauthorizedError } from '../utils/errors';
import type { UserRepository } from '../repositories/user.repository';
import type { AccessTokenPayload, RefreshTokenPayload, LoginResult } from '../types';

export class AuthService {
  constructor(private readonly userRepository: UserRepository) {}

  async login(email: string, password: string): Promise<LoginResult> {
    const user = await this.userRepository.findByEmail(email);

    // Constant-time comparison: always run bcrypt even if user doesn't exist
    // This prevents timing attacks that could reveal valid emails
    const dummyHash =
      '$2b$10$invalidhashforcomparisononlyXXXXXXXXXXXXXXXXXXXXXXXXX';
    const isValid = user
      ? await bcrypt.compare(password, user.password)
      : await bcrypt.compare(password, dummyHash);

    if (!user || !isValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const accessPayload: AccessTokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const refreshPayload: RefreshTokenPayload = {
      userId: user.id,
    };

    const accessToken = this.signToken(
      accessPayload,
      config.jwt.secret,
      config.jwt.expiresIn,
    );

    const refreshToken = this.signToken(
      refreshPayload,
      config.jwt.refreshSecret,
      config.jwt.refreshExpiresIn,
    );

    return {
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    };
  }

  async refreshToken(
    refreshToken: string,
  ): Promise<{ accessToken: string }> {
    let payload: RefreshTokenPayload;

    try {
      payload = jwt.verify(
        refreshToken,
        config.jwt.refreshSecret,
      ) as RefreshTokenPayload;
    } catch {
      throw new UnauthorizedError('Invalid or expired refresh token');
    }

    const user = await this.userRepository.findById(payload.userId);
    if (!user) throw new UnauthorizedError('User not found');

    const accessPayload: AccessTokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const accessToken = this.signToken(
      accessPayload,
      config.jwt.secret,
      config.jwt.expiresIn,
    );

    return { accessToken };
  }

  private signToken(
    payload: object,
    secret: string,
    expiresIn: string,
  ): string {
    // Cast needed: config stores durations as plain strings (e.g. "15m")
    // but jsonwebtoken's types expect the branded `StringValue` type
    const options: jwt.SignOptions = { expiresIn } as jwt.SignOptions;
    return jwt.sign({ ...payload }, secret, options);
  }
}
