'use client';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/common/states';
import { ShareBars } from '@/components/dashboard/bar-chart';
import { PageHeader, StatCard } from '@/components/dashboard/parts';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { formatNumber } from '@/lib/format';
import type { AdminOverview } from '@/types/dashboard';

const t = dash.admin.overview;

export default function AdminOverviewPage() {
  const q = useQuery({ queryKey: ['admin', 'overview'], queryFn: () => api<AdminOverview>('/admin/overview') });
  if (q.isPending) return <><PageHeader title={t.title} /><div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-24" />)}</div></>;
  if (q.isError) return <><PageHeader title={t.title} /><ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} /></>;

  const { totals: x, subscriptionStatus: s } = q.data;
  return (
    <>
      <PageHeader title={t.title} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t.users} value={formatNumber(x.users)} />
        <StatCard label={t.sellers} value={formatNumber(x.sellers)} />
        <Link href="/admin/sellers?status=PENDING" className="block rounded-card transition-transform hover:scale-[1.02] motion-reduce:transform-none">
          <StatCard label={t.pending} value={formatNumber(x.pendingSellers)} hint={x.pendingSellers > 0 ? 'نیازمند بررسی' : undefined} />
        </Link>
        <StatCard label={t.activeSubs} value={formatNumber(x.activeSubscriptions)} />
        <StatCard label={t.expiredSubs} value={formatNumber(x.expiredSubscriptions)} />
        <StatCard label={t.products} value={formatNumber(x.products)} />
        <StatCard label={t.featured} value={formatNumber(x.featuredStores)} />
      </div>
      <Card className="max-w-xl p-6">
        <h2 className="mb-4 font-semibold">{t.subMix}</h2>
        <ShareBars rows={[
          { label: dash.subStatus.TRIAL, value: s.trial }, { label: dash.subStatus.ACTIVE, value: s.active },
          { label: dash.subStatus.EXPIRED, value: s.expired }, { label: dash.subStatus.SUSPENDED, value: s.suspended },
          { label: dash.admin.subs.views.notStarted, value: s.notStarted },
        ]} />
      </Card>
    </>
  );
}
