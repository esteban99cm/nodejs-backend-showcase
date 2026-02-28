/**
 * ─── Email Job Handler ──────────────────────────────────────────────────────
 *
 * Example background job: send welcome email after user registration.
 * In production, this would use a transactional email service
 * (SendGrid, AWS SES, Resend).
 *
 * Registered with the job queue in the composition root (container.ts).
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { logger } from '../../middleware/logger.middleware';

interface WelcomeEmailPayload {
  userId: string;
  email: string;
  name: string;
}

export async function handleWelcomeEmail(
  payload: WelcomeEmailPayload,
): Promise<void> {
  // Simulate sending an email (in production: call email API)
  logger.info(
    { to: payload.email, userId: payload.userId },
    `Sending welcome email to ${payload.name}`,
  );

  // Simulate network latency
  await new Promise((resolve) => setTimeout(resolve, 100));

  logger.info(
    { to: payload.email },
    'Welcome email sent successfully',
  );
}
