'use client';
import { useCallback, useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search as SearchIcon, X } from 'lucide-react';
import { Pagination } from '@/components/common/pagination';
import { ProductGrid } from '@/components/common/product-grid';
import { ShopCard } from '@/components/common/shop-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ProductGridSkeleton, ShopGridSkeleton } from '@/components/common/skeletons';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { toFa } from '@/lib/links';
import { cn } from '@/lib/utils';
import type { Category, Paginated, ProductSummary, Shop } from '@/types/api';
import { useDebouncedValue } from './use-debounced-value';

const PAGE_SIZE = 20;
type SearchType = 'products' | 'shops';
type Sort = 'relevance' | 'newest' | 'name';
const isSort = (v: string | null): v is Sort => v === 'relevance' || v === 'newest' || v === 'name';

export function SearchView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // The URL is the single source of truth, so results are shareable and the back button works.
  const q = (params.get('q') ?? '').trim();
  const type: SearchType = params.get('type') === 'shops' ? 'shops' : 'products';
  const category = params.get('categorySlug') ?? 'all';
  const sortParam = params.get('sort');
  const sort: Sort = isSort(sortParam) ? sortParam : 'relevance';
  const page = Math.max(1, Number(params.get('page')) || 1);

  const [text, setText] = useState(q);
  const debounced = useDebouncedValue(text, 350).trim();

  const update = useCallback(
    (patch: Record<string, string | undefined>, keepPage = false) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        const isDefault = !v || v === 'all' || (k === 'sort' && v === 'relevance') || (k === 'type' && v === 'products');
        if (isDefault) next.delete(k);
        else next.set(k, v);
      }
      if (!keepPage) next.delete('page'); // any filter change goes back to the first page
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, router, pathname],
  );

  useEffect(() => {
    if (debounced !== q) update({ q: debounced || undefined });
  }, [debounced, q, update]);

  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: ({ signal }) => api<Category[]>('/categories', { auth: false, signal }),
    staleTime: 5 * 60_000,
  });

  const tooShort = q.length === 1; // the API needs at least 2 characters
  const results = useQuery({
    queryKey: ['search', { q, type, category, sort, page }],
    enabled: !tooShort,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      api<Paginated<ProductSummary | Shop>>('/search', {
        auth: false, signal,
        query: { q: q || undefined, type, categorySlug: category === 'all' ? undefined : category, sort, page, limit: PAGE_SIZE },
      }),
  });

  const hrefFor = (p: number) => {
    const next = new URLSearchParams(params.toString());
    if (p > 1) next.set('page', String(p)); else next.delete('page');
    const qs = next.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  };

  const data = results.data;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{fa.search.title}</h1>

      <div role="search" className="relative">
        <SearchIcon className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search" value={text} onChange={(e) => setText(e.target.value)} maxLength={60}
          placeholder={fa.search.placeholder} aria-label={fa.search.placeholder} enterKeyHint="search"
          className="h-12 ps-12 pe-12 text-base"
        />
        {text && (
          <button type="button" onClick={() => setText('')} aria-label="پاک کردن"
            className="absolute end-2 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <Tabs value={type} onValueChange={(v) => update({ type: v })}>
          <TabsList>
            <TabsTrigger value="products">{fa.search.products}</TabsTrigger>
            <TabsTrigger value="shops">{fa.search.shops}</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-2 gap-3 md:w-[26rem]">
          <Select value={category} onValueChange={(v) => update({ categorySlug: v })}>
            <SelectTrigger aria-label={fa.search.category}><SelectValue placeholder={fa.search.category} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{fa.search.allCategories}</SelectItem>
              {(categories.data ?? []).map((c) => <SelectItem key={c.id} value={c.slug}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={(v) => update({ sort: v })}>
            <SelectTrigger aria-label={fa.search.sort}><SelectValue /></SelectTrigger>
            <SelectContent>
              {(['relevance', 'newest', 'name'] as const).map((s) => <SelectItem key={s} value={s}>{fa.search.sorts[s]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div aria-live="polite" className="min-h-5 text-xs text-muted-foreground">
        {data && !tooShort ? fa.search.results(toFa(data.total)) : ''}
      </div>

      {tooShort ? (
        <EmptyState title={fa.search.start} text={fa.search.placeholder} />
      ) : results.isPending ? (
        type === 'shops' ? <ShopGridSkeleton count={6} /> : <ProductGridSkeleton />
      ) : results.isError ? (
        <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void results.refetch()} retryLabel={fa.common.retry} />
      ) : data && data.data.length === 0 ? (
        <EmptyState title={fa.search.emptyTitle} text={fa.search.emptyText} />
      ) : data ? (
        <div className={cn('transition-opacity', results.isFetching && 'opacity-60')}>
          {type === 'shops' ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(data.data as Shop[]).map((s) => <ShopCard key={s.id} shop={s} />)}
            </div>
          ) : (
            <ProductGrid products={data.data as ProductSummary[]} />
          )}
          <Pagination page={data.page} totalPages={data.totalPages} hrefFor={hrefFor} />
        </div>
      ) : null}
    </div>
  );
}
