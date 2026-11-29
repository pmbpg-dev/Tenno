import Link from 'next/link';
import { fa } from '@/constants/fa';

export function Footer() {
  return (
    <footer className="mt-20 border-t">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-xs text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-base font-bold tracking-[0.2em] text-foreground">TENNO</p>
          <p className="mt-1">{fa.tagline}</p>
        </div>
        <p className="max-w-md">{fa.notOnline}</p>
        <nav aria-label="پیوندهای پایین صفحه" className="flex gap-5">
          <Link href="/search" className="hover:text-foreground">{fa.nav.search}</Link>
          <Link href="/login" className="hover:text-foreground">{fa.nav.login}</Link>
          <Link href="/register" className="hover:text-foreground">{fa.nav.register}</Link>
        </nav>
      </div>
    </footer>
  );
}
