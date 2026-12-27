import { useEffect, useRef } from 'react';

export type RealtimeEventType =
  | 'order_updated'
  | 'merchant_updated'
  | 'product_updated'
  | 'payout_updated';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

let sharedSource: EventSource | null = null;
let subscriberCount = 0;

function acquireEventSource(): EventSource | null {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return null;
  }
  if (!sharedSource || sharedSource.readyState === EventSource.CLOSED) {
    sharedSource = new EventSource(`${API_BASE_URL}/events`);
  }
  subscriberCount += 1;
  return sharedSource;
}

function releaseEventSource(): void {
  subscriberCount = Math.max(0, subscriberCount - 1);
  if (subscriberCount === 0 && sharedSource) {
    sharedSource.close();
    sharedSource = null;
  }
}

export function resetSharedEventSource(): void {
  if (sharedSource) {
    sharedSource.close();
    sharedSource = null;
  }
  subscriberCount = 0;
}

export function useRealtimeEvents(
  eventTypes: RealtimeEventType[],
  onEvent: () => void,
  enabled = true
): void {
  const callbackRef = useRef(onEvent);
  callbackRef.current = onEvent;
  const eventKey = eventTypes.join(',');

  useEffect(() => {
    if (!enabled || eventTypes.length === 0) return;

    const source = acquireEventSource();
    let timer: ReturnType<typeof setTimeout> | null = null;

    const triggerDebounced = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        callbackRef.current();
      }, 120);
    };

    if (source) {
      for (const type of eventTypes) {
        source.addEventListener(type, triggerDebounced);
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerDebounced();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (source) {
        for (const type of eventTypes) {
          source.removeEventListener(type, triggerDebounced);
        }
        releaseEventSource();
      }
    };
  }, [enabled, eventKey]);
}
