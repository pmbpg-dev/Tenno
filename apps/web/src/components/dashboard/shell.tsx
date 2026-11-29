'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import { EmptyState } from '@/components/common/states';
import { ThemeIconButton } from '@/components/layout/theme-toggle';
import { Sheet, SheetClose, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { useRequireRole } from '@/features/dashboard/use-require-role';
import { cn } from '@/lib/utils';
import type { Role } from '@/types/api';

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** exact match only (used for the dashboard home so it is not "active" on every page) */
  exact?: boolean;
}

const isActive = (item: NavItem, pathname: string) => (item.exact ? pathname === item.href : pathname.startsWith(item.href));

function NavLinks({ items, pathname, closeOnClick = false }: { items: NavItem[]; pathname: string; closeOnClick?: boolean }) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        const active = isActive(item, pathname);
        const Icon = item.icon;
        const link = (
          <Link
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-11 items-center gap-3 rounded-button px-3.5 text-sm font-medium transition-colors',
              active ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Icon className="size-4 shrink-0" />
            {item.label}
          </Link>
        );
        return <li key={item.href}>{closeOnClick ? <SheetClose asChild>{link}</SheetClose> : link}</li>;
      })}
    </ul>
  );
}

/**
 * Dashboard frame. Desktop (lg and up): a fixed sidebar. Phones and tablets: a menu button in the header opens a drawer,
 * and the header shows the section you are in, so the page content gets the full screen width.
 */
export function DashboardShell({ role, title, items, children }: { role: Role; title: string; items: NavItem[]; children: React.ReactNode }) {
  const state = useRequireRole(role);
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const current = items.find((i) => isActive(i, pathname));

  useEffect(() => setMenuOpen(false), [pathname]); // also closes after browser back/forward

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-40 border-b bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            {state === 'allowed' && (
              <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
                <SheetTrigger asChild>
                  <button type="button" aria-label="باز کردن منو" className="inline-flex size-11 shrink-0 items-center justify-center rounded-button hover:bg-muted active:scale-[0.97] lg:hidden">
                    <Menu className="size-5" aria-hidden="true" />
                  </button>
                </SheetTrigger>
                <SheetContent title={title}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{title}</span>
                    <SheetClose asChild>
                      <button type="button" aria-label={dash.common.close} className="inline-flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
                        <X className="size-4" aria-hidden="true" />
                      </button>
                    </SheetClose>
                  </div>
                  <nav aria-label={title}>
                    <NavLinks items={items} pathname={pathname} closeOnClick />
                  </nav>
                </SheetContent>
              </Sheet>
            )}
            <Link href="/" className="shrink-0 text-lg font-bold tracking-[0.2em]" aria-label={fa.brand}>TENNO</Link>
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">{title}</span>
            {current && <span className="truncate text-sm font-medium sm:hidden">{current.label}</span>}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Link href="/" className="inline-flex h-11 items-center gap-1.5 rounded-button px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground sm:h-9 sm:px-3">
              <ArrowRight className="size-4" aria-hidden="true" />
              <span className="max-[380px]:sr-only">{fa.nav.home}</span>
            </Link>
            <ThemeIconButton />
          </div>
        </div>
      </header>

      {state === 'loading' ? (
        <div className="mx-auto max-w-7xl space-y-4 px-4 py-8 sm:px-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-64" />
        </div>
      ) : state === 'forbidden' ? (
        <div className="px-4 py-16">
          <EmptyState title={dash.common.forbidden} text={fa.common.notFoundText} action={{ href: '/', label: fa.common.backHome }} />
        </div>
      ) : (
        <div className="mx-auto grid max-w-7xl gap-6 px-3 pb-16 pt-4 sm:px-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10 lg:pt-8">
          <nav aria-label={title} className="hidden lg:sticky lg:top-24 lg:block lg:self-start">
            <NavLinks items={items} pathname={pathname} />
          </nav>
          <main id="main" className="min-w-0">{children}</main>
        </div>
      )}
    </div>
  );
}
