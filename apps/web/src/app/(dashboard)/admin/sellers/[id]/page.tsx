'use client';
import { use } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { PageHeader, StatusBadge, sellerTone, subscriptionTone } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { HistoryTable, NotesPanel, StoreTypeControl, SubscriptionControls } from '@/features/dashboard/seller-detail';
import { SellerActionButtons } from '@/features/dashboard/seller-action-buttons';
import { api } from '@/lib/api-client';
import { formatDate, remainingLabel } from '@/lib/format';
import type { AdminSellerDetail } from '@/types/dashboard';

const t = dash.admin.sellers.detail;

export default function AdminSellerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const q = useQuery({ queryKey: ['admin', 'seller', id], queryFn: () => api<AdminSellerDetail>(`/admin/sellers/${id}`) });

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48" /><Skeleton className="h-64" /></div>;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;

  const s = q.data;
  const sub = s.subscription;
  return (
    <div className="space-y-6">
      <Link href="/admin/sellers" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ArrowRight className="size-4" aria-hidden="true" />{dash.admin.sellers.title}</Link>
      <PageHeader
        title={s.name}
        description={s.shop?.shopName}
        actions={<>
          {s.shop && <Button asChild variant="outline" size="sm"><Link href={`/shops/${s.shop.slug}`} target="_blank"><ExternalLink aria-hidden="true" />{dash.seller.viewPublic}</Link></Button>}
          <SellerActionButtons sellerId={s.id} status={s.sellerStatus} size="default" />
        </>}
      />

      <Card className="grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4">
        <div><p className="text-xs text-muted-foreground">{t.account}</p><p dir="ltr" className="mt-1 text-start text-sm">{s.phone}</p><p dir="ltr" className="text-start text-xs text-muted-foreground">{s.email ?? ''}</p></div>
        <div><p className="text-xs text-muted-foreground">{dash.admin.sellers.approval}</p><div className="mt-1"><StatusBadge tone={sellerTone(s.sellerStatus)}>{fa.profile.sellerStatus[s.sellerStatus ?? 'PENDING']}</StatusBadge></div></div>
        <div><p className="text-xs text-muted-foreground">{t.subscription}</p><div className="mt-1 flex items-center gap-2"><StatusBadge tone={subscriptionTone(sub.status)}>{dash.subStatus[sub.status]}</StatusBadge><span className="text-xs text-muted-foreground">{dash.plans[sub.planType]}</span></div></div>
        <div><p className="text-xs text-muted-foreground">{dash.seller.sub.end}</p><p className="mt-1 text-sm">{formatDate(sub.endDate)}</p><p className="text-xs text-muted-foreground">{sub.endDate ? remainingLabel(sub.remainingDays, sub.remainingSeconds) : dash.seller.sub.notStarted}</p></div>
      </Card>

      {s.shop && <Card className="p-6"><h2 className="mb-3 font-semibold">{t.storeType}</h2><StoreTypeControl shop={s.shop} sellerId={s.id} /></Card>}

      <Card className="p-6"><h2 className="mb-5 font-semibold">{t.subscription}</h2><SubscriptionControls sellerId={s.id} status={sub.status} /></Card>
      <Card className="p-6"><h2 className="mb-4 font-semibold">{t.history}</h2><HistoryTable sellerId={s.id} /></Card>
      <Card className="p-6"><h2 className="mb-4 font-semibold">{t.notes}</h2><NotesPanel sellerId={s.id} notes={s.notes} /></Card>
    </div>
  );
}
