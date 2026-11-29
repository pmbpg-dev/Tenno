'use client';
import Link from 'next/link';
import { CircleAlert, CircleCheck, ExternalLink, Store } from 'lucide-react';
import { ErrorState } from '@/components/common/states';
import { PageHeader, StatCard, StatusBadge, sellerTone, subscriptionTone } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { useSellerOverview } from '@/features/dashboard/seller-queries';
import { formatDate, formatNumber, remainingLabel } from '@/lib/format';
import { cn } from '@/lib/utils';

export default function SellerOverviewPage() {
  const q = useSellerOverview();

  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-40" /><Skeleton className="h-32" /></div>;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;

  const { shop, subscription: sub, products, stats } = q.data;
  const t = dash.seller;

  if (!shop) {
    return (
      <>
        <PageHeader title={dash.sellerNav.overview} />
        <Card className="flex flex-col items-center gap-4 p-10 text-center">
          <Store className="size-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm text-muted-foreground">{t.welcomeNoStore}</p>
          <Button asChild><Link href="/seller/store">{t.createStore}</Link></Button>
        </Card>
      </>
    );
  }

  const visible = shop.visibility.isPubliclyVisible;
  const usage = products ? Math.min(100, (products.active / Math.max(1, products.limit)) * 100) : 0;

  return (
    <>
      <PageHeader
        title={shop.shopName}
        actions={visible && (
          <Button asChild variant="outline" size="sm"><Link href={`/shops/${shop.slug}`}><ExternalLink aria-hidden="true" />{t.viewPublic}</Link></Button>
        )}
      />

      <Card className="mb-4 p-6">
        <div className="flex items-start gap-3">
          {visible ? <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> : <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />}
          <div className="space-y-2">
            <h2 className="font-semibold">{visible ? t.visible : t.hidden}</h2>
            {!visible && (
              <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
                {shop.visibility.hiddenReasons.map((r) => <li key={r}>{t.reasons[r] ?? r}</li>)}
              </ul>
            )}
          </div>
        </div>
      </Card>

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="space-y-2 p-5">
          <p className="text-xs text-muted-foreground">{t.approval}</p>
          <StatusBadge tone={sellerTone(shop.sellerStatus)}>{fa.profile.sellerStatus[shop.sellerStatus ?? 'PENDING']}</StatusBadge>
        </Card>
        {sub && (
          <Card className="space-y-2 p-5">
            <p className="text-xs text-muted-foreground">{t.subscription}</p>
            <div className="flex items-center gap-2">
              <StatusBadge tone={subscriptionTone(sub.status)}>{dash.subStatus[sub.status]}</StatusBadge>
              <span className="text-xs text-muted-foreground">{dash.plans[sub.planType]}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              {sub.endDate ? `${t.remaining}: ${remainingLabel(sub.remainingDays, sub.remainingSeconds)} (تا ${formatDate(sub.endDate)})` : dash.seller.sub.notStarted}
            </p>
          </Card>
        )}
        {products && (
          <Card className="space-y-3 p-5">
            <p className="text-xs text-muted-foreground">{t.productCount}</p>
            <p className="text-lg font-semibold tabular-nums">{formatNumber(products.active)} / {formatNumber(products.limit)}</p>
            <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={products.active} aria-valuemin={0} aria-valuemax={products.limit}>
              <div className={cn('h-full rounded-full', usage >= 100 ? 'bg-destructive' : 'bg-primary')} style={{ width: `${usage}%` }} />
            </div>
          </Card>
        )}
      </div>

      {stats && (
        <section aria-label={t.last30}>
          <h2 className="mb-3 text-sm font-medium text-muted-foreground">{t.last30}</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <StatCard label={t.views} value={formatNumber(stats.storeViews)} />
            <StatCard label={t.productViews} value={formatNumber(stats.productViews)} />
            <StatCard label={t.contactClicks} value={formatNumber(stats.contactClicks)} />
            <StatCard label={t.mapClicks} value={formatNumber(stats.mapClicks)} />
            <StatCard label={t.savedStores} value={formatNumber(stats.saved.shops)} />
            <StatCard label={t.savedProducts} value={formatNumber(stats.saved.products)} />
          </div>
        </section>
      )}
    </>
  );
}
