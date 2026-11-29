'use client';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/common/states';
import { PageHeader, StatusBadge, subscriptionTone } from '@/components/dashboard/parts';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { formatDate, formatNumber, remainingLabel } from '@/lib/format';
import type { SubscriptionView } from '@/types/dashboard';

const t = dash.seller.sub;

export default function SellerSubscriptionPage() {
  const q = useQuery({ queryKey: ['seller', 'subscription'], queryFn: () => api<SubscriptionView>('/subscriptions/mine'), refetchInterval: 60_000 });

  if (q.isPending) return <><PageHeader title={t.title} /><Skeleton className="h-64" /></>;
  if (q.isError) return <><PageHeader title={t.title} /><ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} /></>;

  const s = q.data;
  const rows: [string, React.ReactNode][] = [
    [t.plan, dash.plans[s.planType]],
    [dash.common.status, <StatusBadge key="s" tone={subscriptionTone(s.status)}>{dash.subStatus[s.status]}</StatusBadge>],
    [t.start, formatDate(s.startDate)],
    [t.end, formatDate(s.endDate)],
    [dash.seller.remaining, s.endDate ? remainingLabel(s.remainingDays, s.remainingSeconds) : '—'],
    [t.limit, `${formatNumber(s.activeProductCount ?? 0)} / ${formatNumber(s.productLimit)}`],
  ];

  return (
    <>
      <PageHeader title={t.title} />
      <Card className="mb-4 p-6">
        <dl className="grid gap-4 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 border-b pb-3 text-sm last:border-0 sm:[&:nth-last-child(2)]:border-0">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {!s.endDate && <p className="mb-3 rounded-button bg-muted p-4 text-sm">{t.notStarted}</p>}
      {s.isTrial && s.endDate && <p className="mb-3 rounded-button bg-muted p-4 text-sm">{t.trialNote}</p>}
      <p className="rounded-button border p-4 text-sm text-muted-foreground">{t.renew}</p>
    </>
  );
}
