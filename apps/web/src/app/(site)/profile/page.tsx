'use client';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { LogoutDialog } from '@/components/layout/logout-dialog';
import { InstallButton } from '@/components/pwa/install-button';
import { ThemeSwitch } from '@/components/layout/theme-toggle';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { fa } from '@/constants/fa';
import { useRequireAuth } from '@/features/auth/use-require-auth';
import { homeFor, toFa } from '@/lib/links';
import { useAuth } from '@/store/auth';

export default function ProfilePage() {
  const { ready } = useRequireAuth();
  const user = useAuth((s) => s.user);

  if (!ready || !user) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  const rows = [
    { label: fa.profile.name, value: user.name },
    { label: fa.profile.phone, value: toFa(user.phone), ltr: true },
    ...(user.email ? [{ label: fa.profile.email, value: user.email, ltr: true }] : []),
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{fa.profile.title}</h1>

      <Card className="space-y-5 p-6">
        <div className="flex items-center gap-4">
          <Avatar className="size-16"><AvatarFallback className="text-xl">{user.name.slice(0, 1)}</AvatarFallback></Avatar>
          <div className="space-y-1">
            <p className="text-lg font-semibold">{user.name}</p>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{fa.profile.role[user.role]}</Badge>
              {user.sellerStatus && <Badge variant="muted">{fa.profile.sellerStatus[user.sellerStatus]}</Badge>}
            </div>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2 border-t pt-5 text-sm">
          {rows.map((r) => (
            <div key={r.label} className="contents">
              <dt className="text-muted-foreground">{r.label}</dt>
              <dd dir={r.ltr ? 'ltr' : undefined} className={r.ltr ? 'text-end' : undefined}>{r.value}</dd>
            </div>
          ))}
        </dl>
        {user.role !== 'CUSTOMER' && (
          <Button asChild className="w-full sm:w-auto"><Link href={homeFor(user.role)}>{fa.profile.dashboard}</Link></Button>
        )}
      </Card>

      <Card className="flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm font-medium">{fa.profile.theme}</span>
        <ThemeSwitch />
      </Card>

      <InstallButton />

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Button asChild variant="secondary">
          <Link href="/saved"><Heart aria-hidden="true" />{fa.saved.title}</Link>
        </Button>
        <LogoutDialog />
      </div>
    </div>
  );
}
