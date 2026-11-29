'use client';
import { Button } from '@/components/ui/button';
import { fa } from '@/constants/fa';
import { toFa } from '@/lib/links';

/** Button pager for client-state pagination (admin tables, saved lists). */
export function Pager({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="mt-6 flex items-center justify-center gap-3">
      <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>{fa.common.prev}</Button>
      <span className="text-sm text-muted-foreground">{toFa(page)} / {toFa(totalPages)}</span>
      <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>{fa.common.next}</Button>
    </div>
  );
}
