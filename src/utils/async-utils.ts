/**
 * ─── Async Utilities ────────────────────────────────────────────────────────
 *
 * DECISION: Utility helpers for common async patterns.
 *
 * EVENT LOOP AWARENESS:
 *   Node.js is single-threaded for JavaScript execution. The event loop
 *   processes I/O callbacks, timers, and microtasks in phases:
 *
 *     ┌───────────────────────────┐
 *     │         timers            │ ← setTimeout, setInterval
 *     ├───────────────────────────┤
 *     │     pending callbacks     │ ← I/O callbacks deferred to next loop
 *     ├───────────────────────────┤
 *     │       idle, prepare       │ ← internal only
 *     ├───────────────────────────┤
 *     │         poll              │ ← retrieve new I/O events
 *     ├───────────────────────────┤
 *     │         check             │ ← setImmediate
 *     ├───────────────────────────┤
 *     │     close callbacks       │ ← socket.on('close', …)
 *     └───────────────────────────┘
 *
 *   I/O-bound work (HTTP calls, DB queries) → async/await is fine
 *   CPU-bound work (hashing, parsing, image resize) → use Worker Threads
 *
 * MEMORY LEAK PREVENTION:
 *   - Always remove event listeners when done (AbortController pattern)
 *   - Clear timeouts/intervals in graceful shutdown
 *   - Use WeakRef / WeakMap for caches that should allow GC
 *   - Monitor with `process.memoryUsage()` in health checks
 * ─────────────────────────────────────────────────────────────────────────────
 */

/**
 * Wraps a promise with a timeout. If the promise doesn't resolve/reject
 * within `ms`, it rejects with a timeout error.
 *
 * Uses Promise.race — the "first response wins" pattern.
 */
export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  const timeout = new Promise<never>((_, reject) => {
    const id = setTimeout(() => {
      clearTimeout(id);
      reject(new Error(`Operation timed out after ${ms}ms`));
    }, ms);
  });

  return Promise.race([promise, timeout]);
}

/**
 * Retry with exponential backoff.
 *
 * WHEN TO USE:
 *   - External API calls that may flake
 *   - Database connections on startup
 *   - NOT for user-facing request handlers (use circuit breaker instead)
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: { retries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const { retries = 3, baseDelayMs = 200 } = options;

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      if (attempt < retries) {
        const delay = baseDelayMs * Math.pow(2, attempt);
        await sleep(delay);
      }
    }
  }

  throw lastError;
}

/**
 * Promise-based sleep — useful for backoff delays and tests.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Execute promises in parallel with a concurrency limit.
 *
 * Unlike Promise.all (unbounded), this prevents overwhelming downstream
 * services or exhausting connection pools.
 */
export async function parallelLimit<T>(
  tasks: Array<() => Promise<T>>,
  limit: number,
): Promise<T[]> {
  const results: T[] = [];
  const executing = new Set<Promise<void>>();

  for (const task of tasks) {
    const p = task().then((result) => {
      results.push(result);
    });

    const e = p.then(() => {
      executing.delete(e);
    });

    executing.add(e);

    if (executing.size >= limit) {
      await Promise.race(executing);
    }
  }

  await Promise.all(executing);
  return results;
}
