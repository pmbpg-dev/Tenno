import { BadgeCheck } from 'lucide-react';
import { fa } from '@/constants/fa';
import { cn } from '@/lib/utils';

/** Verification is derived by the API from admin approval: a seller can never switch this on themselves. */
export function VerifiedBadge({ className, label = true }: { className?: string; label?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-xs font-medium', className)} title={fa.shop.verified}>
      <BadgeCheck className="size-4" aria-hidden="true" />
      {label ? fa.shop.verified : <span className="sr-only">{fa.shop.verified}</span>}
    </span>
  );
}
