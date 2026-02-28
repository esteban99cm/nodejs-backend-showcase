/**
 * ─── Cache Service ──────────────────────────────────────────────────────────
 *
 * DECISION: Interface-based cache with in-memory implementation.
 *
 * DISTRIBUTED CACHING STRATEGY:
 *
 *   ┌─────────────┐        ┌─────────────┐        ┌─────────────┐
 *   │  Server A   │        │   Redis     │        │  Server B   │
 *   │  L1: Memory │◄──────►│  L2: Shared │◄──────►│  L1: Memory │
 *   └─────────────┘        └─────────────┘        └─────────────┘
 *
 *   L1 (in-process):  Fastest, per-instance, limited by RAM
 *   L2 (Redis/Memcached): Shared across instances, network latency
 *
 * WHY AN ABSTRACTION?
 *   - Development: in-memory (no Redis required to start coding)
 *   - Production: swap to Redis by implementing the same interface
 *   - Tests: swap to a no-op or spy implementation
 *   - The service layer never knows which backend is used
 *
 * CACHE INVALIDATION:
 *   "There are only two hard things in CS: cache invalidation and naming things."
 *   - TTL-based: simple, eventual consistency (used here)
 *   - Event-based: publish invalidation events when data changes
 *   - Write-through: update cache on every write
 *
 * MEMORY LEAK PREVENTION:
 *   - TTL ensures entries don't grow unbounded
 *   - Periodic cleanup sweeps expired entries
 *   - In production, Redis handles memory management
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { logger } from '../middleware/logger.middleware';

interface CacheEntry<T> {
  value: T;
  expiresAt: number; // Unix timestamp in ms
}

export class CacheService {
  private store = new Map<string, CacheEntry<unknown>>();
  private cleanupInterval: ReturnType<typeof setInterval>;

  constructor(private defaultTtlSeconds = 300) {
    // Periodic cleanup to prevent memory leaks from expired entries
    this.cleanupInterval = setInterval(
      () => this.cleanup(),
      60_000, // Every 60 seconds
    );

    // Allow the process to exit even if the interval is running
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  async get<T>(key: string): Promise<T | null> {
    const entry = this.store.get(key) as CacheEntry<T> | undefined;

    if (!entry) return null;

    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }

    return entry.value;
  }

  async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
    const ttl = ttlSeconds ?? this.defaultTtlSeconds;
    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttl * 1000,
    });
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  /**
   * Invalidate all keys matching a prefix.
   * In Redis this would be: SCAN + DEL (never use KEYS in production).
   */
  async invalidatePrefix(prefix: string): Promise<void> {
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  /**
   * Cache-aside pattern: get from cache, if miss, call factory, store result.
   */
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    ttlSeconds?: number,
  ): Promise<T> {
    const cached = await this.get<T>(key);
    if (cached !== null) return cached;

    const value = await factory();
    await this.set(key, value, ttlSeconds);
    return value;
  }

  /** Remove expired entries to prevent memory leaks */
  private cleanup(): void {
    const now = Date.now();
    let cleaned = 0;

    for (const [key, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(key);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.debug({ cleaned }, 'Cache cleanup completed');
    }
  }

  /** Shutdown — clear the cleanup interval */
  destroy(): void {
    clearInterval(this.cleanupInterval);
    this.store.clear();
  }
}
