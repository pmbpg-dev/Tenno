'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Search, User } from 'lucide-react';
import { fa } from '@/constants/fa';
import { homeFor } from '@/lib/links';
import { cn } from '@/lib/utils';
import { useAuth } from '@/store/auth';
import { buttonVariants } from '@/components/ui/button';
import { ThemeIconButton } from './theme-toggle';

const LINKS = [
  { href: '/', label: fa.nav.home },
  { href: '/search', label: fa.nav.search },
  { href: '/saved', label: fa.nav.saved },
] as const;

export function Header() {
  const pathname = usePathname();
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);

  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-10">
          <Link href="/" className="text-2xl font-bold tracking-[0.2em]" aria-label={fa.brand}>
            TENNO
          </Link>
          {/* Desktop navigation. On phones the bottom bar is used instead. */}
          <nav aria-label="ناوبری اصلی" className="hidden items-center gap-1 md:flex">
            {LINKS.map((l) => {
              const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-button px-4 py-2 text-sm font-medium transition-colors',
                    active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-1.5">
          <Link href="/search" aria-label={fa.nav.search} className="inline-flex size-10 items-center justify-center rounded-button hover:bg-muted md:hidden">
            <Search className="size-5" aria-hidden="true" />
          </Link>
          <ThemeIconButton />
          {status === 'authenticated' && user ? (
            <Link href={user.role === 'CUSTOMER' ? '/profile' : homeFor(user.role)} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'hidden md:inline-flex')}>
              <User aria-hidden="true" />
              {user.name.split(' ')[0]}
            </Link>
          ) : status === 'anonymous' ? (
            <Link href="/login" className={cn(buttonVariants({ size: 'sm' }), 'hidden md:inline-flex')}>
              {fa.nav.login}
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  );
}
