'use client';
import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { MediaImage } from '@/components/common/media-image';
import { Pager } from '@/components/common/pager';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { PageHeader } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { useSellerOverview } from '@/features/dashboard/seller-queries';
import { useDebouncedValue } from '@/features/search/use-debounced-value';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatNumber } from '@/lib/format';
import type { Paginated } from '@/types/api';
import type { SellerProduct } from '@/types/dashboard';

const t = dash.seller.products;

export default function SellerProductsPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const search = useDebouncedValue(text.trim(), 350);
  const overview = useSellerOverview();

  const list = useQuery({
    queryKey: ['seller', 'products', { page, search, filter }],
    placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<SellerProduct>>('/seller/products', { query: { page, limit: 20, q: search || undefined, isActive: filter === 'all' ? undefined : filter === 'active' ? 'true' : 'false' } }),
  });

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['seller', 'products'] }), qc.invalidateQueries({ queryKey: ['seller', 'dashboard'] })]);
  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/seller/products/${id}`, { method: 'PATCH', body: { isActive } }),
    onSuccess: () => refresh(),
    onError: (e) => toast.error(errorMessage(e), { id: 'toggle' }), // e.g. the plan's active-product limit
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/seller/products/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success(dash.common.deleted, { id: 'delete' }); return refresh(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'delete' }),
  });

  const hasShop = overview.data ? overview.data.shop !== null : true;
  const limit = overview.data?.products;
  const atLimit = !!limit && limit.active >= limit.limit;

  return (
    <>
      <PageHeader
        title={t.title}
        description={limit ? t.limit(formatNumber(limit.active), formatNumber(limit.limit)) : undefined}
        actions={hasShop
          ? <Button asChild><Link href="/seller/products/new"><Plus aria-hidden="true" />{t.add}</Link></Button>
          : <Button disabled><Plus aria-hidden="true" />{t.add}</Button>}
      />
      {!hasShop && <p className="mb-4 rounded-button bg-muted p-3 text-sm text-muted-foreground">{t.noStore}</p>}
      {atLimit && <p role="status" className="mb-4 rounded-button border border-destructive/40 p-3 text-sm text-destructive">{t.limitReached}</p>}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} placeholder={dash.common.search} aria-label={dash.common.search} className="sm:max-w-xs" />
        <Select value={filter} onValueChange={(v) => { setFilter(v as typeof filter); setPage(1); }}>
          <SelectTrigger className="sm:w-44" aria-label={dash.common.status}><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{dash.common.all}</SelectItem>
            <SelectItem value="active">{dash.common.active}</SelectItem>
            <SelectItem value="inactive">{dash.common.inactive}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {list.isPending ? <Skeleton className="h-72" />
        : list.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void list.refetch()} retryLabel={fa.common.retry} />
        : list.data.data.length === 0 ? <EmptyState icon={Package} title={t.empty} text={t.emptyText} />
        : (
          <>
            <Table>
              <THead><TR><TH>{t.name}</TH><TH>{t.category}</TH><TH>{t.stock}</TH><TH>{t.active}</TH><TH><span className="sr-only">{dash.common.actions}</span></TH></TR></THead>
              <TBody>
                {list.data.data.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <div className="flex items-center gap-3">
                        <div className="relative size-12 shrink-0 overflow-hidden rounded-[10px] border bg-muted"><MediaImage src={p.images[0]?.imageUrl} alt="" sizes="48px" /></div>
                        <Link href={`/seller/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                      </div>
                    </TD>
                    <TD className="text-muted-foreground">{p.category.name}</TD>
                    <TD className="tabular-nums">{formatNumber(p.variants.reduce((n, v) => n + v.quantity, 0))}</TD>
                    <TD><Switch checked={p.isActive} disabled={toggle.isPending} aria-label={`${t.active}: ${p.name}`} onCheckedChange={(isActive) => toggle.mutate({ id: p.id, isActive })} /></TD>
                    <TD>
                      <div className="flex justify-end gap-1">
                        <Button asChild size="icon" variant="ghost" className="size-9"><Link href={`/seller/products/${p.id}`} aria-label={dash.common.edit}><Pencil aria-hidden="true" /></Link></Button>
                        <ConfirmDialog
                          trigger={<Button size="icon" variant="ghost" className="size-9" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
                          title={t.deleteTitle} text={dash.common.deleteText} confirmLabel={dash.common.delete} destructive
                          onConfirm={() => remove.mutateAsync(p.id)}
                        />
                      </div>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pager page={list.data.page} totalPages={list.data.totalPages} onChange={setPage} />
          </>
        )}
    </>
  );
}
