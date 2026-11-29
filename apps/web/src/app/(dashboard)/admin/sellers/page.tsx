"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Pager } from "@/components/common/pager";
import { EmptyState, ErrorState } from "@/components/common/states";
import {
  PageHeader,
  StatusBadge,
  sellerTone,
  subscriptionTone,
} from "@/components/dashboard/parts";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { dash } from "@/constants/fa-dashboard";
import { fa } from "@/constants/fa";
import { SellerActionButtons } from "@/features/dashboard/seller-action-buttons";
import { useDebouncedValue } from "@/features/search/use-debounced-value";
import { api } from "@/lib/api-client";
import { formatDate, formatNumber } from "@/lib/format";
import type { Paginated, SellerStatus } from "@/types/api";
import type { AdminSellerRow } from "@/types/dashboard";

const t = dash.admin.sellers;
const STATUSES: SellerStatus[] = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
];

function SellersTable() {
  const initial = useSearchParams().get("status");
  const [status, setStatus] = useState<string>(
    STATUSES.includes(initial as SellerStatus) ? (initial as string) : "all",
  );
  const [text, setText] = useState("");
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(text.trim(), 350);

  const q = useQuery({
    queryKey: ["admin", "sellers", { status, search, page }],
    placeholderData: keepPreviousData,
    queryFn: () =>
      api<Paginated<AdminSellerRow>>("/admin/sellers", {
        query: {
          page,
          limit: 20,
          status: status === "all" ? undefined : status,
          q: search || undefined,
        },
      }),
  });

  return (
    <>
      <PageHeader title={t.title} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setPage(1);
          }}
          placeholder={dash.common.search}
          aria-label={dash.common.search}
          className="sm:max-w-xs"
        />
        <Select
          value={status}
          onValueChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
        >
          <SelectTrigger className="sm:w-52" aria-label={t.approval}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{dash.common.all}</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {fa.profile.sellerStatus[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {q.isPending ? (
        <Skeleton className="h-80" />
      ) : q.isError ? (
        <ErrorState
          title={fa.common.errorTitle}
          text={fa.common.errorText}
          onRetry={() => void q.refetch()}
          retryLabel={fa.common.retry}
        />
      ) : q.data.data.length === 0 ? (
        <EmptyState title={dash.common.empty} />
      ) : (
        <>
          <Table className="md:min-w-[56rem]">
            <THead>
              <TR>
                <TH>{t.title}</TH>
                <TH>{t.store}</TH>
                <TH>{t.approval}</TH>
                <TH>{t.subscription}</TH>
                <TH>{t.expires}</TH>
                <TH>{t.products}</TH>
                <TH>{t.type}</TH>
                <TH>{dash.common.actions}</TH>
              </TR>
            </THead>
            <TBody>
              {q.data.data.map((s) => (
                <TR key={s.id}>
                  <TD>
                    <Link
                      href={`/admin/sellers/${s.id}`}
                      className="font-medium hover:underline"
                    >
                      {s.name}
                    </Link>
                    <div
                      dir="ltr"
                      className="text-start text-xs text-muted-foreground"
                    >
                      {s.phone}
                    </div>
                  </TD>
                  <TD>
                    {s.shop ? (
                      s.shop.shopName
                    ) : (
                      <span className="text-muted-foreground">{t.noStore}</span>
                    )}
                  </TD>
                  <TD>
                    <StatusBadge tone={sellerTone(s.sellerStatus)}>
                      {fa.profile.sellerStatus[s.sellerStatus ?? "PENDING"]}
                    </StatusBadge>
                  </TD>
                  <TD>
                    {s.subscription ? (
                      <StatusBadge
                        tone={subscriptionTone(s.subscription.status)}
                      >
                        {dash.subStatus[s.subscription.status]}
                      </StatusBadge>
                    ) : (
                      "—"
                    )}
                  </TD>
                  <TD className="whitespace-nowrap text-muted-foreground">
                    {formatDate(s.subscription?.endDate)}
                  </TD>
                  <TD className="tabular-nums">
                    {s.shop ? formatNumber(s.shop.productCount) : "—"}
                  </TD>
                  <TD className="text-muted-foreground">
                    {s.shop ? dash.storeTypes[s.shop.storeType] : "—"}
                  </TD>
                  <TD>
                    <SellerActionButtons
                      sellerId={s.id}
                      status={s.sellerStatus}
                    />
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
          <Pager
            page={q.data.page}
            totalPages={q.data.totalPages}
            onChange={setPage}
          />
        </>
      )}
    </>
  );
}

export default function AdminSellersPage() {
  return (
    <Suspense fallback={<Skeleton className="h-80" />}>
      <SellersTable />
    </Suspense>
  );
}
