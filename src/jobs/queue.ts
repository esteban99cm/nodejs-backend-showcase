/**
 * ─── Background Job Queue ───────────────────────────────────────────────────
 *
 * DECISION: In-process job queue for background work.
 *
 * WHY BACKGROUND JOBS?
 *   - Send welcome email after user signup → don't block the HTTP response
 *   - Resize uploaded images → CPU-heavy, do it async
 *   - Generate reports → long-running, don't timeout the request
 *
 * SCALING PATH:
 *   ┌─────────────────────┬──────────────────────────────────────────────┐
 *   │ Scale               │ Technology                                    │
 *   ├─────────────────────┼──────────────────────────────────────────────┤
 *   │ Single process      │ In-memory queue (this file)                  │
 *   │ Multi-instance      │ BullMQ (Redis-backed, retries, priorities)   │
 *   │ Multi-service       │ RabbitMQ / AWS SQS / Google Cloud Tasks      │
 *   │ Event streaming     │ Apache Kafka (ordering, replay, partitions)  │
 *   └─────────────────────┴──────────────────────────────────────────────┘
 *
 * THIS IMPLEMENTATION:
 *   - Simple FIFO queue processed on the next tick
 *   - Integrates with EventBus for job completion/failure notifications
 *   - Jobs can be retried with exponential backoff
 *   - NOT persistent — jobs are lost on restart (use BullMQ for persistence)
 *
 * DATABASE MIGRATIONS NOTE:
 *   Safe migration strategy:
 *   1. Backward-compatible schema changes only (add column, never remove)
 *   2. Expand-and-contract: add new column → migrate data → drop old column
 *   3. Run migrations before deploying new code (never simultaneously)
 *   4. Use tools like knex, TypeORM migrations, or Flyway
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { logger } from '../middleware/logger.middleware';
import type { EventBus } from '../services/event-bus.service';

export interface Job<T = unknown> {
  id: string;
  type: string;
  payload: T;
  attempts: number;
  maxAttempts: number;
  createdAt: Date;
}

type JobHandler<T> = (payload: T) => Promise<void>;

export class JobQueue {
  private handlers = new Map<string, JobHandler<unknown>>();
  private queue: Job[] = [];
  private processing = false;

  constructor(private eventBus?: EventBus) {}

  /**
   * Register a handler for a job type.
   */
  registerHandler<T>(type: string, handler: JobHandler<T>): void {
    this.handlers.set(type, handler as JobHandler<unknown>);
  }

  /**
   * Enqueue a job for background processing.
   */
  enqueue<T>(type: string, payload: T, maxAttempts = 3): void {
    const job: Job<T> = {
      id: `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      payload,
      attempts: 0,
      maxAttempts,
      createdAt: new Date(),
    };

    this.queue.push(job as Job);
    logger.debug({ jobId: job.id, type }, 'Job enqueued');

    // Process on next tick — don't block the current call stack
    if (!this.processing) {
      setImmediate(() => this.processQueue());
    }
  }

  private async processQueue(): Promise<void> {
    if (this.processing) return;
    this.processing = true;

    while (this.queue.length > 0) {
      const job = this.queue.shift()!;
      const handler = this.handlers.get(job.type);

      if (!handler) {
        logger.warn({ type: job.type }, 'No handler registered for job type');
        continue;
      }

      job.attempts++;

      try {
        await handler(job.payload);
        logger.info({ jobId: job.id, type: job.type }, 'Job completed');
        this.eventBus?.emit('job.completed', { jobId: job.id, type: job.type });
      } catch (err) {
        logger.error(
          { jobId: job.id, type: job.type, attempt: job.attempts, error: err },
          'Job failed',
        );

        // Retry with backoff
        if (job.attempts < job.maxAttempts) {
          const backoffMs = Math.pow(2, job.attempts) * 1000;
          setTimeout(() => {
            this.queue.push(job);
            if (!this.processing) {
              setImmediate(() => this.processQueue());
            }
          }, backoffMs);
        } else {
          logger.error({ jobId: job.id }, 'Job failed permanently');
          this.eventBus?.emit('job.failed', {
            jobId: job.id,
            type: job.type,
          });
        }
      }
    }

    this.processing = false;
  }

  /** Get queue size (useful for health checks and monitoring) */
  get size(): number {
    return this.queue.length;
  }
}
