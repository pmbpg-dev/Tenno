import 'server-only';
import { cache } from 'react';
import type { Paginated, ProductDetail, Shop } from '@/types/api';
import { ApiError } from './errors';

/**
 * Server-side API access for Server Components. Reads the INTERNAL_API_URL (server-only variable).
 * `no-store`: pages are always rendered from the live API. The API already does its own caching with expiry-aware
 * rules, and a second cache here could show a store after its subscription ended.
 */
const API = (process.env.INTERNAL_API_URL ?? 'http://localhost:4000').replace(/\/+$/, '');

export async function serverApi<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T | null> {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== '') qs.set(k, String(v));
  const res = await fetch(`${API}/api/v1${path}${qs.size ? `?${qs}` : ''}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (res.status === 404) return null;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(res.status, e.code ?? 'UNKNOWN', e.message ?? 'Request failed');
  }
  return data as T;
}

// React cache(): the page and its generateMetadata share one request.
export const getShop = cache((slug: string) => serverApi<Shop>(`/shops/${encodeURIComponent(slug)}`));
export const getProduct = cache((shopSlug: string, productSlug: string) =>
  serverApi<ProductDetail>(`/shops/${encodeURIComponent(shopSlug)}/products/${encodeURIComponent(productSlug)}`),
);
export type { Paginated };
