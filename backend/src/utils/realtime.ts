import type { Request, Response } from 'express';

export type RealtimeEventType =
  | 'order_updated'
  | 'merchant_updated'
  | 'product_updated'
  | 'payout_updated';

interface SseClient {
  res: Response;
  heartbeat: NodeJS.Timeout;
}

const clients = new Set<SseClient>();

export function registerSseClient(req: Request, res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      // Abaikan jika koneksi sudah tertutup
    }
  }, 25000);
  heartbeat.unref();

  const client: SseClient = { res, heartbeat };
  clients.add(client);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

export function broadcastRealtimeEvent(
  type: RealtimeEventType,
  payload: Record<string, unknown> = {}
): void {
  if (clients.size === 0) return;

  const data = JSON.stringify({
    type,
    ...payload,
    timestamp: Date.now(),
  });
  const frame = `event: ${type}\ndata: ${data}\n\n`;

  for (const client of clients) {
    try {
      client.res.write(frame);
    } catch {
      clearInterval(client.heartbeat);
      clients.delete(client);
    }
  }
}

export function getConnectedSseClientCount(): number {
  return clients.size;
}
