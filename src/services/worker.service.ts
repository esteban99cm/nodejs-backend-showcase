/**
 * ─── Worker Thread Pool ─────────────────────────────────────────────────────
 *
 * DECISION: Worker threads for CPU-intensive tasks.
 *
 * WHY?
 *   Node.js runs JavaScript on a single thread. CPU-bound work (crypto,
 *   image processing, complex parsing) blocks the event loop, making ALL
 *   concurrent requests wait.
 *
 * SOLUTIONS FOR CPU-BOUND WORK:
 *   ┌─────────────────────┬───────────────────────────────────────────┐
 *   │ Approach            │ When to Use                               │
 *   ├─────────────────────┼───────────────────────────────────────────┤
 *   │ Worker Threads      │ In-process, shared memory possible        │
 *   │ Child Process       │ Separate process, isolation               │
 *   │ Cluster module      │ Multiple Node processes on same machine   │
 *   │ External service    │ Separate microservice for heavy compute   │
 *   │ Offload to queue    │ Async processing via Bull/BullMQ          │
 *   └─────────────────────┴───────────────────────────────────────────┘
 *
 * THIS IMPLEMENTATION:
 *   A simple pool that runs a worker script with a message-passing API.
 *   For production heavy use, consider `piscina` (Node.js worker pool library).
 *
 * MEMORY CONSIDERATIONS:
 *   Each worker has its own V8 isolate (~5-10MB overhead).
 *   Pool size should match CPU core count for CPU-bound work.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { Worker } from 'node:worker_threads';
import { cpus } from 'node:os';
import path from 'node:path';
import { logger } from '../middleware/logger.middleware';

interface WorkerTask<T> {
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

export class WorkerPool {
  private workers: Worker[] = [];
  private queue: Array<{ data: unknown; task: WorkerTask<unknown> }> = [];
  private freeWorkers: Worker[] = [];

  constructor(
    private workerPath: string,
    private poolSize = Math.max(1, cpus().length - 1),
  ) {
    for (let i = 0; i < this.poolSize; i++) {
      this.addWorker();
    }
    logger.info({ poolSize: this.poolSize, workerPath }, 'Worker pool created');
  }

  /**
   * Submit work to the pool. Returns a promise that resolves with the result.
   */
  run<TInput, TOutput>(data: TInput): Promise<TOutput> {
    return new Promise<TOutput>((resolve, reject) => {
      const task: WorkerTask<TOutput> = { resolve, reject };

      if (this.freeWorkers.length > 0) {
        const worker = this.freeWorkers.pop()!;
        this.runOnWorker(worker, data, task as WorkerTask<unknown>);
      } else {
        // All workers busy — queue the task
        this.queue.push({ data, task: task as WorkerTask<unknown> });
      }
    });
  }

  private addWorker(): void {
    const worker = new Worker(this.workerPath);

    worker.on('message', (result: unknown) => {
      // Task complete — check queue for pending work
      const next = this.queue.shift();
      if (next) {
        this.runOnWorker(worker, next.data, next.task);
      } else {
        this.freeWorkers.push(worker);
      }
    });

    worker.on('error', (err: Error) => {
      logger.error({ error: err.message }, 'Worker error');
      // Replace the dead worker
      const idx = this.workers.indexOf(worker);
      if (idx !== -1) this.workers.splice(idx, 1);
      this.addWorker();
    });

    this.workers.push(worker);
    this.freeWorkers.push(worker);
  }

  private runOnWorker(
    worker: Worker,
    data: unknown,
    task: WorkerTask<unknown>,
  ): void {
    // One-time listener for this specific task
    const handler = (result: { error?: string; data?: unknown }) => {
      worker.off('message', handler);
      if (result.error) {
        task.reject(new Error(result.error));
      } else {
        task.resolve(result.data);
      }
    };
    worker.on('message', handler);
    worker.postMessage(data);
  }

  /** Gracefully terminate all workers */
  async destroy(): Promise<void> {
    await Promise.all(this.workers.map((w) => w.terminate()));
    this.workers = [];
    this.freeWorkers = [];
    this.queue = [];
  }

  /** Get a default pool for hash operations */
  static hashPool?: WorkerPool;

  static getHashPool(): WorkerPool {
    if (!WorkerPool.hashPool) {
      WorkerPool.hashPool = new WorkerPool(
        path.join(__dirname, '..', 'workers', 'hash.worker.js'),
        2, // 2 workers for hashing — adjust based on load
      );
    }
    return WorkerPool.hashPool;
  }
}
