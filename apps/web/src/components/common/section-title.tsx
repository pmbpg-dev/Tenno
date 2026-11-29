import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { fa } from '@/constants/fa';

export function SectionTitle({ title, href }: { title: string; href?: string }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
      {href && (
        <Link href={href} className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground">
          {fa.home.all}
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
