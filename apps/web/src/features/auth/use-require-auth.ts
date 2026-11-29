'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/store/auth';

/**
 * UX guard only: sends visitors without a session to the login page. It is NOT a security boundary; every private
 * API endpoint independently requires a valid token and the right role.
 */
export function useRequireAuth() {
  const status = useAuth((s) => s.status);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);
  return { ready: status === 'authenticated' };
}
