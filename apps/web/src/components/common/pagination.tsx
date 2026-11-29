import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { fa } from '@/constants/fa';
import { toFa } from '@/lib/links';
import { cn } from '@/lib/utils';

/** Link-based, so it works as a server component (and for crawlers). `hrefFor` builds the URL of a page. */
export function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (page: number) => string }) {
  if (totalPages <= 1) return null;
  const item = 'inline-flex h-10 min-w-10 items-center justify-center rounded-button border px-3 text-sm transition-colors';
  return (
    <nav aria-label="صفحه‌بندی" className="mt-10 flex items-center justify-center gap-2">
      {page > 1 && (
        <Link href={hrefFor(page - 1)} rel="prev" className={cn(item, 'gap-1 hover:bg-muted')}>
          <ChevronRight className="size-4" aria-hidden="true" />
          {fa.common.prev}
        </Link>
      )}
      <span className={cn(item, 'border-transparent bg-muted')} aria-current="page">
        {toFa(page)} / {toFa(totalPages)}
      </span>
      {page < totalPages && (
        <Link href={hrefFor(page + 1)} rel="next" className={cn(item, 'gap-1 hover:bg-muted')}>
          {fa.common.next}
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Link>
      )}
    </nav>
  );
}
