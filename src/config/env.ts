/**
 * ─── Environment Configuration ──────────────────────────────────────────────
 *
 * DECISION: Validate ALL environment variables at startup using Zod.
 *
 * WHY?
 *   - Fail fast: If a required secret is missing, crash immediately with a
 *     clear message instead of failing minutes later on the first request.
 *   - Type safety: The validated config object is fully typed — no more
 *     `process.env.JWT_SECRET!` (non-null assertion) scattered everywhere.
 *   - Single source of truth: Every env var is documented here with its
 *     default, description, and constraints.
 *
 * HOW TO MANAGE ACROSS ENVIRONMENTS?
 *   - `.env`           — local development (git-ignored)
 *   - `.env.example`   — committed template showing all variables
 *   - CI/CD            — inject via secrets manager (Vault, AWS SSM, etc.)
 *   - Docker           — `--env-file` or Compose `env_file:`
 *   - NEVER commit real secrets — this file only has safe defaults for dev.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { z } from 'zod';
import type { DeepReadonly } from '../types';

// ── Schema ──────────────────────────────────────────────────────────────────

const envSchema = z.object({
  // App
  NODE_ENV: z
    .enum(['development', 'production', 'test'])
    .default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace'])
    .default('info'),

  // JWT
  JWT_SECRET: z.string().min(32).default('change-me-to-a-32-char-secret!!'),
  JWT_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_SECRET: z
    .string()
    .min(32)
    .default('change-me-refresh-secret-32char!'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),

  // CORS
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000'),

  // Rate limiting
  RATE_LIMIT_WINDOW_MS: z.coerce.number().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().default(100),
  RATE_LIMIT_AUTH_MAX: z.coerce.number().default(5),

  // Multi-tenant (optional)
  MULTI_TENANT_ENABLED: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),

  // Redis (optional — falls back to in-memory cache)
  REDIS_URL: z.string().url().optional(),
});

// ── Parsing ─────────────────────────────────────────────────────────────────

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    '❌  Invalid environment variables:\n',
    JSON.stringify(parsed.error.format(), null, 2),
  );
  process.exit(1);
}

// ── Derived Config Object ───────────────────────────────────────────────────
// Build a structured, deeply-readonly config tree from flat env vars.

function buildConfig(env: z.infer<typeof envSchema>) {
  return {
    env: env.NODE_ENV,
    port: env.PORT,
    logLevel: env.LOG_LEVEL,
    isProduction: env.NODE_ENV === 'production',
    isTest: env.NODE_ENV === 'test',

    jwt: {
      secret: env.JWT_SECRET,
      expiresIn: env.JWT_EXPIRES_IN,
      refreshSecret: env.REFRESH_TOKEN_SECRET,
      refreshExpiresIn: env.REFRESH_TOKEN_EXPIRES_IN,
    },

    cors: {
      origins: env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()),
    },

    rateLimit: {
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      authMax: env.RATE_LIMIT_AUTH_MAX,
    },

    multiTenant: {
      enabled: env.MULTI_TENANT_ENABLED,
    },

    redis: {
      url: env.REDIS_URL,
    },
  } as const;
}

export type AppConfig = DeepReadonly<ReturnType<typeof buildConfig>>;

const config: AppConfig = Object.freeze(buildConfig(parsed.data));

export default config;
