/**
 * ─── In-Process Event Bus ───────────────────────────────────────────────────
 *
 * DECISION: Simple publish/subscribe event bus using Node.js EventEmitter.
 *
 * WHY AN EVENT BUS?
 *   - Decouples producers from consumers (e.g., "user.created" triggers
 *     welcome email, analytics update, cache invalidation — independently)
 *   - Services don't need to know about each other
 *   - Easy to add new side-effects without modifying existing code (OCP)
 *
 * SCALING PATH:
 *   In-process EventEmitter → Redis Pub/Sub → Message broker (RabbitMQ, Kafka)
 *
 *   ┌────────────────────────────────────────────────────────────────┐
 *   │  Scale          │  Technology        │  Guarantees            │
 *   ├────────────────────────────────────────────────────────────────┤
 *   │  Single process  │  EventEmitter      │  At-most-once         │
 *   │  Multi-instance  │  Redis Pub/Sub     │  At-most-once         │
 *   │  Mission-critical│  RabbitMQ / Kafka  │  At-least-once / EOS  │
 *   └────────────────────────────────────────────────────────────────┘
 *
 * MEMORY LEAK PREVENTION:
 *   - maxListeners is set per-event to catch accidental listener leaks
 *   - Always use `off()` to unsubscribe when a subscriber is destroyed
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { EventEmitter } from 'node:events';
import { logger } from '../middleware/logger.middleware';

type EventHandler<T = unknown> = (payload: T) => void | Promise<void>;

export class EventBus {
  private emitter = new EventEmitter();

  constructor() {
    // Warn if more than 20 listeners are attached to a single event
    // (usually indicates a listener leak)
    this.emitter.setMaxListeners(20);
  }

  /**
   * Subscribe to a domain event.
   * Returns an unsubscribe function (cleanup pattern).
   */
  on<T>(event: string, handler: EventHandler<T>): () => void {
    this.emitter.on(event, handler as EventHandler);
    return () => this.emitter.off(event, handler as EventHandler);
  }

  /**
   * Publish a domain event to all subscribers.
   * Errors in handlers are caught and logged — they never break the publisher.
   */
  emit<T>(event: string, payload: T): void {
    logger.debug({ event }, 'Event emitted');

    // Wrap each handler in try/catch so one failing handler doesn't
    // prevent others from running
    const listeners = this.emitter.listeners(event);
    for (const listener of listeners) {
      try {
        const result = (listener as EventHandler)(payload);
        // Handle async handlers — log errors but don't await
        if (result instanceof Promise) {
          result.catch((err: unknown) => {
            logger.error({ event, error: err }, 'Async event handler failed');
          });
        }
      } catch (err) {
        logger.error({ event, error: err }, 'Event handler failed');
      }
    }
  }

  /** Remove all listeners (useful in tests and shutdown) */
  removeAll(): void {
    this.emitter.removeAllListeners();
  }
}
