import { create } from 'zustand';
import type { SessionUser } from '@/types/api';

/**
 * Client-only session state. The access token lives in memory ONLY (never localStorage), so XSS cannot steal a
 * long-lived credential; the refresh token is an HttpOnly cookie the browser JavaScript cannot read.
 * Server data (products, shops...) is NOT stored here, TanStack Query owns that.
 */
interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous';
  user: SessionUser | null;
  accessToken: string | null;
  setSession: (user: SessionUser, accessToken: string) => void;
  clear: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  status: 'loading',
  user: null,
  accessToken: null,
  setSession: (user, accessToken) => set({ status: 'authenticated', user, accessToken }),
  clear: () => set({ status: 'anonymous', user: null, accessToken: null }),
}));
