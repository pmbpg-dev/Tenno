import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/features/auth/login-form';

export const metadata: Metadata = { title: 'ورود', robots: { index: false } };

export default function LoginPage() {
  // useSearchParams() inside the form needs a Suspense boundary
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
