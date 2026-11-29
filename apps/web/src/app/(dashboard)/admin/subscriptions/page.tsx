'use client';
import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Pager } from '@/components/common/pager';
import { EmptyState, ErrorState } from '@/components/common/states';
import { PageHeader, StatusBadge, subscriptionTone } from '@/components/dashboard/parts';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { useDebouncedValue } from '@/features/search/use-debounced-value';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { toFa } from '@/lib/links';
import type { Paginated } from '@/types/api';
import type { AdminSubscriptionRow } from '@/types/dashboard';

const t = dash.admin.subs;
const VIEWS = ['all', 'active', 'expiring', 'expired', 'suspended', 'notStarted'] as const;

export default function AdminSubscriptionsPage() {
  const [view, setView] = useState<(typeof VIEWS)[number]>('all');
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(text.trim(), 350);

  const q = useQuery({
    queryKey: ['admin', 'subscriptions', { view, search, page }], placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<AdminSubscriptionRow>>('/admin/subscriptions', { query: { page, limit: 20, view, q: search || undefined } }),
  });

  return (
    <>
      <PageHeader title={t.title} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} placeholder={dash.common.search} aria-label={dash.common.search} className="sm:max-w-xs" />
        <Select value={view} onValueChange={(v) => { setView(v as typeof view); setPage(1); }}>
          <SelectTrigger className="sm:w-56" aria-label={dash.common.status}><SelectValue /></SelectTrigger>
          <SelectContent>{VIEWS.map((v) => <SelectItem key={v} value={v}>{t.views[v]}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {q.isPending ? <Skeleton className="h-80" />
        : q.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />
        : q.data.data.length === 0 ? <EmptyState title={dash.common.empty} />
        : (
          <>
            <Table>
              <THead><TR><TH>{t.seller}</TH><TH>{t.plan}</TH><TH>{dash.common.status}</TH><TH>{dash.seller.sub.start}</TH><TH>{dash.seller.sub.end}</TH><TH>{t.remaining}</TH></TR></THead>
              <TBody>
                {q.data.data.map((s) => (
                  <TR key={s.sellerId}>
                    <TD><Link href={`/admin/sellers/${s.sellerId}`} className="font-medium hover:underline">{s.sellerName}</Link><div className="text-xs text-muted-foreground">{s.shop?.shopName ?? dash.admin.sellers.noStore}</div></TD>
                    <TD>{dash.plans[s.planType]}</TD>
                    <TD><StatusBadge tone={subscriptionTone(s.status)}>{dash.subStatus[s.status]}</StatusBadge></TD>
                    <TD className="whitespace-nowrap text-muted-foreground">{formatDate(s.startDate)}</TD>
                    <TD className="whitespace-nowrap">{formatDate(s.endDate)}</TD>
                    <TD className="tabular-nums">{s.endDate && s.remainingDays > 0 ? `${toFa(s.remainingDays)} روز` : '—'}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pager page={q.data.page} totalPages={q.data.totalPages} onChange={setPage} />
          </>
        )}
    </>
  );
}
