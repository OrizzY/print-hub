import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetSharedEventSource, useRealtimeEvents } from '../hooks/useRealtimeEvents';

class MockEventSource {
  static CLOSED = 2;
  static instances: MockEventSource[] = [];
  readyState = 1;
  url: string;
  listeners = new Map<string, Set<EventListener>>();
  closed = false;

  constructor(url: string) {
    this.url = url;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, cb: EventListener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(cb);
  }

  removeEventListener(type: string, cb: EventListener) {
    this.listeners.get(type)?.delete(cb);
  }

  emit(type: string) {
    for (const cb of this.listeners.get(type) ?? []) {
      cb(new Event(type));
    }
  }

  close() {
    this.closed = true;
    this.readyState = MockEventSource.CLOSED;
  }
}

function TestSubscriber({ onUpdate }: { onUpdate: () => void }) {
  useRealtimeEvents(['order_updated'], onUpdate);
  return null;
}

describe('useRealtimeEvents', () => {
  afterEach(() => {
    resetSharedEventSource();
    MockEventSource.instances = [];
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('memicu callback saat event SSE yang cocok masuk dan menutup koneksi saat unmount', () => {
    vi.useFakeTimers();
    vi.stubGlobal('EventSource', MockEventSource);

    const onUpdate = vi.fn();
    const { unmount } = render(<TestSubscriber onUpdate={onUpdate} />);

    expect(MockEventSource.instances).toHaveLength(1);
    const instance = MockEventSource.instances[0];
    expect(instance.url).toBe('/api/events');

    // Event tidak relevan diabaikan
    instance.emit('merchant_updated');
    vi.advanceTimersByTime(200);
    expect(onUpdate).not.toHaveBeenCalled();

    // Event relevan memicu callback
    instance.emit('order_updated');
    vi.advanceTimersByTime(200);
    expect(onUpdate).toHaveBeenCalledTimes(1);

    unmount();
    expect(instance.closed).toBe(true);
  });
});
