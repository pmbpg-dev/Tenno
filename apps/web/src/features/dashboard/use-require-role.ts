'use client';
import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Role } from '@/types/api';
import { useAuth } from '@/store/auth';

/**
 * UX guard for dashboard pages. Real protection is on the API: every dashboard endpoint checks the token and the role,
 * so a user who bypasses this screen still receives 403 for every request.
 */
export function useRequireRole(role: Role): 'loading' | 'allowed' | 'forbidden' {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status === 'anonymous') router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);
  if (status !== 'authenticated' || !user) return 'loading';
  return user.role === role ? 'allowed' : 'forbidden';
}
