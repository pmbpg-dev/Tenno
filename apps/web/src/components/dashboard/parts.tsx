import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">{actions}</div>}
    </div>
  );
}

export function StatCard({ label, value, hint, className }: { label: string; value: React.ReactNode; hint?: string; className?: string }) {
  return (
    <Card className={cn('p-5', className)}>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </Card>
  );
}

type Tone = 'good' | 'pending' | 'bad' | 'neutral';
const TONES: Record<Tone, string> = {
  good: 'border-transparent bg-primary text-primary-foreground',
  pending: 'border-transparent bg-muted text-foreground',
  bad: 'border-destructive/40 bg-card text-destructive',
  neutral: 'bg-card text-muted-foreground',
};

/** Status chips use the monochrome palette: solid = good, grey = waiting, red outline = problem. */
export function StatusBadge({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return <Badge className={TONES[tone]}>{children}</Badge>;
}

export const sellerTone = (s: string | null): Tone => (s === 'APPROVED' ? 'good' : s === 'PENDING' ? 'pending' : s ? 'bad' : 'neutral');
export const subscriptionTone = (s: string): Tone => (s === 'ACTIVE' || s === 'TRIAL' ? 'good' : s === 'SUSPENDED' ? 'bad' : 'pending');
export const reportTone = (s: string): Tone => (s === 'OPEN' ? 'bad' : s === 'IN_REVIEW' ? 'pending' : s === 'RESOLVED' ? 'good' : 'neutral');

/** Up/down buttons for reordering lists. Works with keyboard and screen readers, unlike drag-and-drop. */
export function ReorderButtons({ index, count, onMove, disabled }: { index: number; count: number; onMove: (dir: -1 | 1) => void; disabled?: boolean }) {
  const btn = 'inline-flex size-8 items-center justify-center rounded-button border text-muted-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="flex gap-1">
      <button type="button" className={btn} disabled={disabled || index === 0} onClick={() => onMove(-1)} aria-label="بالا">▲</button>
      <button type="button" className={btn} disabled={disabled || index === count - 1} onClick={() => onMove(1)} aria-label="پایین">▼</button>
    </div>
  );
}
