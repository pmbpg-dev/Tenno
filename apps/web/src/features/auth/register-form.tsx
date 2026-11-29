'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { homeFor, safeNext } from '@/lib/links';
import { cn } from '@/lib/utils';
import { registerSchema, type RegisterValues } from '@/schemas/auth';
import { useAuth } from '@/store/auth';
import type { SessionUser } from '@/types/api';
import { FormField } from './form-field';

const ROLES = [
  { value: 'CUSTOMER', label: fa.auth.customer },
  { value: 'SELLER', label: fa.auth.seller },
] as const;

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get('next'));
  const status = useAuth((s) => s.status);
  const setSession = useAuth((s) => s.setSession);

  const { register, handleSubmit, control, watch, formState: { errors } } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', phone: '', email: '', password: '', role: params.get('as') === 'seller' ? 'SELLER' : 'CUSTOMER' },
  });
  const role = watch('role');

  useEffect(() => {
    if (status === 'authenticated') router.replace(next);
  }, [status, router, next]);

  const signUp = useMutation({
    mutationFn: ({ email, ...rest }: RegisterValues) =>
      api<{ user: SessionUser; accessToken: string }>('/auth/register', {
        method: 'POST', auth: false, body: { ...rest, ...(email ? { email } : {}) }, // role is chosen here, but admins can never self-register
      }),
    onSuccess: (data) => {
      setSession(data.user, data.accessToken);
      toast.success(fa.auth.registerSuccess, { id: 'auth' });
      router.replace(next === '/' ? homeFor(data.user.role) : next);
    },
    onError: (err) => toast.error(errorMessage(err), { id: 'auth' }),
  });

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">{fa.auth.registerTitle}</h1>
      <form onSubmit={handleSubmit((v) => signUp.mutate(v))} noValidate className="space-y-5">
        <div className="space-y-2">
          <span id="role-label" className="text-sm font-medium">{fa.auth.roleLabel}</span>
          <Controller
            control={control}
            name="role"
            render={({ field }) => (
              <div role="radiogroup" aria-labelledby="role-label" className="grid grid-cols-2 gap-1 rounded-button bg-muted p-1">
                {ROLES.map((r) => (
                  <button
                    key={r.value} type="button" role="radio" aria-checked={field.value === r.value} onClick={() => field.onChange(r.value)}
                    className={cn('h-10 rounded-[10px] text-sm font-medium transition-colors', field.value === r.value ? 'bg-card shadow-sm' : 'text-muted-foreground')}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            )}
          />
          {role === 'SELLER' && <p className="text-xs text-muted-foreground">{fa.auth.sellerNote}</p>}
        </div>

        <FormField id="name" label={fa.auth.name} error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={!!errors.name} aria-describedby={errors.name ? 'name-error' : undefined} {...register('name')} />
        </FormField>
        <FormField id="phone" label={fa.auth.phone} error={errors.phone?.message}>
          <Input id="phone" dir="ltr" inputMode="tel" autoComplete="tel" placeholder="09121234567" aria-invalid={!!errors.phone}
            aria-describedby={errors.phone ? 'phone-error' : undefined} {...register('phone')} />
        </FormField>
        <FormField id="email" label={fa.auth.email} error={errors.email?.message}>
          <Input id="email" type="email" dir="ltr" autoComplete="email" aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'email-error' : undefined} {...register('email')} />
        </FormField>
        <FormField id="password" label={fa.auth.password} hint={fa.auth.passwordHint} error={errors.password?.message}>
          <Input id="password" type="password" dir="ltr" autoComplete="new-password" aria-invalid={!!errors.password}
            aria-describedby={errors.password ? 'password-error' : 'password-hint'} {...register('password')} />
        </FormField>

        <Button type="submit" size="lg" className="w-full" disabled={signUp.isPending}>
          {signUp.isPending ? fa.common.loading : fa.auth.submitRegister}
        </Button>
      </form>
      <p className="text-center text-sm text-muted-foreground">
        {fa.auth.haveAccount}{' '}
        <Link href="/login" className="font-medium text-foreground underline underline-offset-4">{fa.auth.submitLogin}</Link>
      </p>
    </div>
  );
}
