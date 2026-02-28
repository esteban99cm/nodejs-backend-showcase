/**
 * ─── Hash Worker ────────────────────────────────────────────────────────────
 *
 * Runs in a separate thread via Worker Threads API.
 * This keeps CPU-intensive bcrypt hashing off the main event loop.
 *
 * In production under heavy load, bcrypt (10 rounds) takes ~80ms.
 * On the main thread, that's 80ms of ALL other requests waiting.
 * In a worker thread, the main thread stays responsive.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { parentPort } from 'node:worker_threads';
import bcrypt from 'bcrypt';

if (!parentPort) {
  throw new Error('This file must be run as a Worker Thread');
}

interface HashRequest {
  type: 'hash' | 'compare';
  password: string;
  hash?: string;
  rounds?: number;
}

parentPort.on('message', async (msg: HashRequest) => {
  try {
    if (msg.type === 'hash') {
      const hash = await bcrypt.hash(msg.password, msg.rounds ?? 10);
      parentPort!.postMessage({ data: hash });
    } else if (msg.type === 'compare') {
      const match = await bcrypt.compare(msg.password, msg.hash ?? '');
      parentPort!.postMessage({ data: match });
    }
  } catch (err) {
    const error = err instanceof Error ? err.message : 'Unknown error';
    parentPort!.postMessage({ error });
  }
});
