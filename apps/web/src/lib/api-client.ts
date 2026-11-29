import { useAuth } from '@/store/auth';
import type { SessionUser } from '@/types/api';
import { ApiError } from './errors';

/** Browser API client. Requests go to our own origin (/api), which Next.js forwards to the NestJS API. */
const BASE = '/api/v1';

interface Options {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | undefined | null>;
  /** false for login/register/refresh: they must not trigger the refresh-and-retry logic. */
  auth?: boolean;
  signal?: AbortSignal;
}

interface SessionResponse {
  user: SessionUser;
  accessToken: string;
}

let refreshInFlight: Promise<boolean> | null = null;

/** Exchanges the HttpOnly refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<boolean> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch(`${BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'x-tenno-csrf': '1' }, // required by the API's CSRF guard
        });
        if (!res.ok) {
          useAuth.getState().clear();
          return false;
        }
        const data = (await res.json()) as SessionResponse;
        useAuth.getState().setSession(data.user, data.accessToken);
        return true;
      } catch {
        useAuth.getState().clear();
        return false;
      }
    })().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

function buildUrl(path: string, query?: Options['query']): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ''}`;
}

export async function api<T>(path: string, { method = 'GET', body, query, auth = true, signal }: Options = {}): Promise<T> {
  const send = () => {
    const token = useAuth.getState().accessToken;
    return fetch(buildUrl(path, query), {
      method,
      credentials: 'include',
      signal,
      headers: {
        Accept: 'application/json',
        // FormData sets its own multipart boundary; everything else is JSON
        ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token && auth ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  };

  let res = await send();
  if (res.status === 401 && auth && (await refreshSession())) res = await send(); // expired access token: retry once

  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const e = (data ?? {}) as { code?: string; message?: string; details?: Record<string, unknown> };
    throw new ApiError(res.status, e.code ?? 'UNKNOWN', e.message ?? 'Request failed', e.details);
  }
  return data as T;
}

export async function logoutRequest(): Promise<void> {
  try {
    await fetch(`${BASE}/auth/logout`, { method: 'POST', credentials: 'include', headers: { 'x-tenno-csrf': '1' } });
  } finally {
    useAuth.getState().clear(); // always forget the session locally, even if the network call failed
  }
}
