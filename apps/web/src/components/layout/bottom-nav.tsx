'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { Heart, House, Search, User } from 'lucide-react';
import { fa } from '@/constants/fa';
import { cn } from '@/lib/utils';

const ITEMS = [
  { href: '/', label: fa.nav.home, Icon: House },
  { href: '/search', label: fa.nav.search, Icon: Search },
  { href: '/saved', label: fa.nav.saved, Icon: Heart },
  { href: '/profile', label: fa.nav.profile, Icon: User },
] as const;

/** Phone navigation: thumb-reach bar with a sliding active indicator (layout animation). Hidden from tablet up. */
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="ناوبری اصلی"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 md:hidden"
    >
      <ul className="mx-auto flex max-w-md items-center justify-between rounded-nav border bg-card/95 p-1.5 shadow-lg backdrop-blur-md">
        {ITEMS.map(({ href, label, Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-14 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] font-medium transition-colors',
                  active ? 'text-primary-foreground' : 'text-muted-foreground',
                )}
              >
                {active && (
                  <motion.span
                    layoutId="bottom-nav-indicator"
                    className="absolute inset-0 rounded-[18px] bg-primary"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon className="relative size-5" aria-hidden="true" />
                <span className="relative">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
