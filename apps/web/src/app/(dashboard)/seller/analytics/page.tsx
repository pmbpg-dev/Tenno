"use client";
import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ErrorState, EmptyState } from "@/components/common/states";
import { BarChart } from "@/components/dashboard/bar-chart";
import { PageHeader, StatCard } from "@/components/dashboard/parts";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { dash } from "@/constants/fa-dashboard";
import { fa } from "@/constants/fa";
import { api } from "@/lib/api-client";
import { ApiError } from "@/lib/errors";
import { formatDay, formatNumber } from "@/lib/format";
import { toFa } from "@/lib/links";
import type { SellerReport } from "@/types/dashboard";

const t = dash.seller.analytics;
const RANGES = [7, 30, 90] as const;

export default function SellerAnalyticsPage() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const q = useQuery({
    queryKey: ["seller", "analytics", days],
    placeholderData: keepPreviousData,
    queryFn: () => api<SellerReport>("/seller/analytics", { query: { days } }),
  });

  const header = (
    <PageHeader
      title={t.title}
      actions={
        <Tabs
          className="w-full sm:w-auto"
          value={String(days)}
          onValueChange={(v) => setDays(Number(v) as (typeof RANGES)[number])}
        >
          <TabsList aria-label={t.range} className="w-full sm:w-auto">
            {RANGES.map((r) => (
              <TabsTrigger
                key={r}
                value={String(r)}
                className="flex-1 px-2 sm:flex-none sm:px-4"
              >
                {t.days(toFa(r))}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      }
    />
  );

  if (q.isPending)
    return (
      <>
        {header}
        <Skeleton className="h-80" />
      </>
    );
  if (q.isError) {
    if (q.error instanceof ApiError && q.error.status === 404)
      return (
        <>
          {header}
          <EmptyState title={dash.seller.products.noStore} />
        </>
      );
    return (
      <>
        {header}
        <ErrorState
          title={fa.common.errorTitle}
          text={fa.common.errorText}
          onRetry={() => void q.refetch()}
          retryLabel={fa.common.retry}
        />
      </>
    );
  }

  const r = q.data;
  const empty =
    r.totals.totalViews + r.totals.contactClicks + r.totals.mapClicks === 0;
  const labels = r.daily.map((d) => formatDay(d.date));

  return (
    <>
      {header}
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label={dash.seller.views}
          value={formatNumber(r.totals.storeViews)}
        />
        <StatCard
          label={dash.seller.productViews}
          value={formatNumber(r.totals.productViews)}
        />
        <StatCard
          label={dash.seller.contactClicks}
          value={formatNumber(r.totals.contactClicks)}
        />
        <StatCard
          label={dash.seller.mapClicks}
          value={formatNumber(r.totals.mapClicks)}
        />
        <StatCard
          label={dash.seller.savedStores}
          value={formatNumber(r.saved.shops)}
          hint="تا امروز"
        />
        <StatCard
          label={dash.seller.savedProducts}
          value={formatNumber(r.saved.products)}
          hint="تا امروز"
        />
      </div>

      {empty ? (
        <EmptyState title={t.noData} className="mb-6" />
      ) : (
        <Card className="mb-6 p-6">
          <h2 className="mb-4 font-semibold">{t.daily}</h2>
          <BarChart
            labels={labels}
            series={[
              { name: t.dailyViews, values: r.daily.map((d) => d.views) },
              {
                name: dash.seller.contactClicks,
                values: r.daily.map((d) => d.contacts),
                color: "var(--muted-foreground)",
              },
            ]}
          />
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="mb-4 font-semibold">{t.contactBreakdown}</h2>
          <dl className="space-y-3 text-sm">
            {(
              [
                [t.phone, r.totals.phoneClicks],
                [t.whatsapp, r.totals.whatsappClicks],
                [t.instagram, r.totals.instagramClicks],
                [t.telegram, r.totals.telegramClicks],
              ] as const
            ).map(([label, n]) => (
              <div key={label} className="flex justify-between">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="tabular-nums">{formatNumber(n)}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="p-6">
          <h2 className="mb-4 font-semibold">{t.top}</h2>
          {r.topProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noData}</p>
          ) : (
            <ol className="space-y-3 text-sm">
              {r.topProducts.map((p, i) => (
                <li
                  key={p.slug}
                  className="flex items-center justify-between gap-3"
                >
                  <span className="line-clamp-1">
                    <span className="me-2 text-muted-foreground">
                      {toFa(i + 1)}.
                    </span>
                    {p.name}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatNumber(p.views)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </>
  );
}
