/**
 * ─── SSE (Server-Sent Events) Routes ────────────────────────────────────────
 *
 * DECISION: SSE for real-time server-to-client push.
 *
 * REAL-TIME TECHNOLOGY COMPARISON:
 *
 *   ┌────────────────┬──────────────────────────────────────────────────────┐
 *   │ Technology     │ Best For                                              │
 *   ├────────────────┼──────────────────────────────────────────────────────┤
 *   │ SSE            │ Server→Client only (notifications, live feeds)       │
 *   │ WebSockets     │ Bidirectional (chat, gaming, collaboration)          │
 *   │ Long Polling   │ Legacy fallback, simple implementation               │
 *   │ WebTransport   │ Future standard, UDP-based, low latency              │
 *   └────────────────┴──────────────────────────────────────────────────────┘
 *
 * WHY SSE HERE?
 *   - Simpler than WebSockets for one-way push
 *   - Built on HTTP — works through proxies and load balancers
 *   - Auto-reconnect built into the browser EventSource API
 *   - Perfect for: live notifications, event streams, progress updates
 *
 * SCALING SSE:
 *   - Single server: in-memory subscribers list (this demo)
 *   - Multi-server: Redis Pub/Sub to fan out events to all instances
 *   - Load balancer: must support HTTP/1.1 keep-alive (or HTTP/2)
 *   - Connection limit: monitor open SSE connections per instance
 *
 * MEMORY LEAK PREVENTION:
 *   - Remove client from subscribers on 'close' event
 *   - Heartbeat keeps connection alive and detects stale clients
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { Router, type Request, type Response } from 'express';
import { authenticate } from '../../middleware/auth.middleware';
import { logger } from '../../middleware/logger.middleware';

// In-memory subscriber list — in production, use Redis Pub/Sub
const subscribers = new Set<Response>();

export const createEventsRouter = (): Router => {
  const router = Router();

  /**
   * GET /events/stream — SSE endpoint
   *
   * Client usage:
   *   const es = new EventSource('/api/v1/events/stream', {
   *     headers: { Authorization: 'Bearer <token>' }
   *   });
   *   es.addEventListener('notification', (e) => console.log(e.data));
   */
  router.get('/stream', authenticate, (req: Request, res: Response) => {
    // SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
    });

    // Send initial connection event
    res.write(`event: connected\ndata: ${JSON.stringify({ message: 'Connected to event stream' })}\n\n`);

    subscribers.add(res);
    logger.info({ userId: req.user?.userId, total: subscribers.size }, 'SSE client connected');

    // Heartbeat every 30s to keep connection alive
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 30_000);

    // Cleanup on client disconnect
    req.on('close', () => {
      clearInterval(heartbeat);
      subscribers.delete(res);
      logger.info({ userId: req.user?.userId, total: subscribers.size }, 'SSE client disconnected');
    });
  });

  return router;
};

/**
 * Broadcast an event to all connected SSE clients.
 * Called from services/event handlers when something interesting happens.
 */
export function broadcastEvent(
  event: string,
  data: unknown,
): void {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

  for (const client of subscribers) {
    client.write(payload);
  }

  logger.debug(
    { event, recipients: subscribers.size },
    'SSE broadcast sent',
  );
}
