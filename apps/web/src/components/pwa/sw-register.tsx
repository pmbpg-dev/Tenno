'use client';
import { useEffect } from 'react';

/**
 * Registers the service worker, in production builds only (a worker in development would serve stale code).
 * A new version activates immediately (skipWaiting + clients.claim in sw.js), so users never get stuck on an old copy.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    const register = () => void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
    // wait until the page is idle so registration never competes with the first render
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  }, []);
  return null;
}
