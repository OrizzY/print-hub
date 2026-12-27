import { EventEmitter } from 'node:events';
import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import {
  broadcastRealtimeEvent,
  getConnectedSseClientCount,
  registerSseClient,
} from '../src/utils/realtime';

describe('Realtime SSE Hub', () => {
  it('mendaftarkan client SSE, menyiarkan event ke client, dan membersihkan saat koneksi ditutup', () => {
    const req = new EventEmitter() as unknown as Request;
    const writes: string[] = [];
    const headers: Record<string, string> = {};

    const res = {
      setHeader: vi.fn((k: string, v: string) => {
        headers[k] = v;
      }),
      flushHeaders: vi.fn(),
      write: vi.fn((chunk: string) => {
        writes.push(chunk);
        return true;
      }),
    } as unknown as Response;

    const beforeCount = getConnectedSseClientCount();
    registerSseClient(req, res);

    expect(headers['Content-Type']).toBe('text/event-stream');
    expect(getConnectedSseClientCount()).toBe(beforeCount + 1);
    expect(writes[0]).toContain('event: connected');

    broadcastRealtimeEvent('order_updated', { orderId: 99 });
    expect(writes.some((w) => w.includes('event: order_updated') && w.includes('"orderId":99'))).toBe(
      true
    );

    req.emit('close');
    expect(getConnectedSseClientCount()).toBe(beforeCount);
  });
});
