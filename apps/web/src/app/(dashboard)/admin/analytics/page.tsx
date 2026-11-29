'use client';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/common/states';
import { BarChart } from '@/components/dashboard/bar-chart';
import { PageHeader } from '@/components/dashboard/parts';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { formatMonth } from '@/lib/format';
import type { AdminGrowth } from '@/types/dashboard';

const t = dash.admin.analytics;

export default function AdminAnalyticsPage() {
  const q = useQuery({ queryKey: ['admin', 'growth'], queryFn: () => api<AdminGrowth>('/admin/growth') });
  if (q.isPending) return <><PageHeader title={t.title} /><div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-60" />)}</div></>;
  if (q.isError) return <><PageHeader title={t.title} /><ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} /></>;

  const labels = q.data.months.map(formatMonth);
  const charts = [
    { title: t.users, values: q.data.users },
    { title: t.shops, values: q.data.shops },
    { title: t.products, values: q.data.products },
  ];
  return (
    <>
      <PageHeader title={t.title} description={t.monthly} />
      <div className="space-y-4">
        {charts.map((c) => (
          <Card key={c.title} className="p-6">
            <h2 className="mb-4 font-semibold">{c.title}</h2>
            <BarChart labels={labels} series={[{ name: c.title, values: c.values }]} />
          </Card>
        ))}
      </div>
    </>
  );
}
