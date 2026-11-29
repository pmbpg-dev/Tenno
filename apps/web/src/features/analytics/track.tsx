'use client';
import { useEffect } from 'react';

export type TrackType = 'STORE_VIEW' | 'PRODUCT_VIEW' | 'MAP_CLICK' | 'PHONE_CLICK' | 'INSTAGRAM_CLICK' | 'TELEGRAM_CLICK' | 'WHATSAPP_CLICK';

/**
 * Anonymous, fire-and-forget event. Sends only the store handle, the event type and (for product views) the product id.
 * No user id, no cookies of ours, no location. sendBeacon survives page navigation, which matters because a click on a
 * phone/WhatsApp link leaves the page immediately. Analytics must never break the page, so every failure is ignored.
 */
export function sendEvent(type: TrackType, shopSlug: string, productId?: string): void {
  try {
    const body = JSON.stringify({ type, shopSlug, ...(productId ? { productId } : {}) });
    const url = '/api/v1/analytics/events';
    if (typeof navigator.sendBeacon === 'function' && navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))) return;
    void fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => undefined);
  } catch {
    /* ignore */
  }
}

/** Counts one view per visitor session, so refreshing or navigating back does not inflate a store's numbers. */
export function TrackView({ type, shopSlug, productId }: { type: 'STORE_VIEW' | 'PRODUCT_VIEW'; shopSlug: string; productId?: string }) {
  useEffect(() => {
    const key = `tenno:view:${type}:${shopSlug}:${productId ?? ''}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch {
      /* storage blocked: still count the view */
    }
    sendEvent(type, shopSlug, productId);
  }, [type, shopSlug, productId]);
  return null;
}

/** An <a> that records a click event. Forwards every prop, so it works inside Button asChild. */
export function TrackedAnchor({ event, shopSlug, onClick, ...props }: React.ComponentProps<'a'> & { event: Exclude<TrackType, 'STORE_VIEW' | 'PRODUCT_VIEW'>; shopSlug: string }) {
  return (
    <a
      {...props}
      onClick={(e) => {
        onClick?.(e);
        sendEvent(event, shopSlug);
      }}
    />
  );
}
