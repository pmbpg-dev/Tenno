'use client';
import { useEffect, useState } from 'react';
import { DirectionProvider } from '@radix-ui/react-direction';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { ThemeProvider } from 'next-themes';
import { Toaster } from 'react-hot-toast';
import { refreshSession } from '@/lib/api-client';
import { ApiError } from '@/lib/errors';

/** Restores the session once on page load by trading the HttpOnly refresh cookie for an access token. */
function AuthBootstrap() {
  useEffect(() => {
    void refreshSession();
  }, []);
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          // Never retry client errors (401/403/404/429...); retry network/server failures twice.
          queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (count, err) => count < 2 && !(err instanceof ApiError && err.status < 500) },
        },
      }),
  );

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <DirectionProvider dir="rtl">
        {/* reducedMotion="user": every animation respects the OS "reduce motion" setting */}
        <MotionConfig reducedMotion="user">
          <QueryClientProvider client={queryClient}>
            <AuthBootstrap />
            {children}
            <Toaster
              position="top-center"
              gutter={8}
              toastOptions={{
                duration: 3000,
                style: {
                  background: 'var(--card)',
                  color: 'var(--foreground)',
                  border: '1px solid var(--border)',
                  borderRadius: '14px',
                  fontSize: '14px',
                },
              }}
            />
          </QueryClientProvider>
        </MotionConfig>
      </DirectionProvider>
    </ThemeProvider>
  );
}
