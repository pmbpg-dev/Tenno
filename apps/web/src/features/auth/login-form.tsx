'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { homeFor, safeNext } from '@/lib/links';
import { loginSchema, type LoginValues } from '@/schemas/auth';
import { useAuth } from '@/store/auth';
import type { SessionUser } from '@/types/api';
import { FormField } from './form-field';

export function LoginForm() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  const status = useAuth((s) => s.status);
  const setSession = useAuth((s) => s.setSession);

  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { identifier: '', password: '' } });
  const { register, handleSubmit, formState: { errors } } = form;

  useEffect(() => {
    if (status === 'authenticated') router.replace(next);
  }, [status, router, next]);

  const login = useMutation({
    mutationFn: (values: LoginValues) =>
      api<{ user: SessionUser; accessToken: string }>('/auth/login', { method: 'POST', body: values, auth: false }),
    onSuccess: (data) => {
      setSession(data.user, data.accessToken);
      toast.success(fa.auth.loginSuccess, { id: 'auth' });
      router.replace(next === '/' ? homeFor(data.user.role) : next);
    },
    onError: (err) => toast.error(errorMessage(err), { id: 'auth' }),
  });

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{fa.auth.loginTitle}</h1>
      <form onSubmit={handleSubmit((v) => login.mutate(v))} noValidate className="space-y-5">
        <FormField id="identifier" label={fa.auth.identifier} error={errors.identifier?.message}>
          <Input id="identifier" dir="ltr" autoComplete="username" inputMode="email" aria-invalid={!!errors.identifier}
            aria-describedby={errors.identifier ? 'identifier-error' : undefined} {...register('identifier')} />
        </FormField>
        <FormField id="password" label={fa.auth.password} error={errors.password?.message}>
          <Input id="password" type="password" dir="ltr" autoComplete="current-password" aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : undefined} {...register('password')} />
        </FormField>
        <Button type="submit" size="lg" className="w-full" disabled={login.isPending}>
          {login.isPending ? fa.common.loading : fa.auth.submitLogin}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        {fa.auth.noAccount}{' '}
        <Link href={`/register${next !== '/' ? `?next=${encodeURIComponent(next)}` : ''}`} className="font-medium text-foreground underline underline-offset-4">
          {fa.auth.submitRegister}
        </Link>
      </p>
    </div>
  );
}
