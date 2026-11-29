import Link from 'next/link';
import { SearchX, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function EmptyState({
  icon: Icon = SearchX, title, text, action, className,
}: { icon?: React.ComponentType<{ className?: string }>; title: string; text?: string; action?: { href: string; label: string }; className?: string }) {
  return (
    <div className={cn('mx-auto flex max-w-sm flex-col items-center gap-3 rounded-card border border-dashed px-6 py-14 text-center', className)}>
      <div className="flex size-14 items-center justify-center rounded-full bg-muted">
        <Icon className="size-6 text-muted-foreground" />
      </div>
      <h2 className="text-base font-semibold">{title}</h2>
      {text && <p className="text-sm text-muted-foreground">{text}</p>}
      {action && (
        <Button asChild variant="outline" className="mt-2">
          <Link href={action.href}>{action.label}</Link>
        </Button>
      )}
    </div>
  );
}

export function ErrorState({ title, text, onRetry, retryLabel }: { title: string; text: string; onRetry?: () => void; retryLabel?: string }) {
  return (
    <div role="alert" className="mx-auto flex max-w-sm flex-col items-center gap-3 rounded-card border px-6 py-14 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-muted">
        <TriangleAlert className="size-6 text-destructive" aria-hidden="true" />
      </div>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="text-sm text-muted-foreground">{text}</p>
      {onRetry && (
        <Button onClick={onRetry} variant="outline" className="mt-2">
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
