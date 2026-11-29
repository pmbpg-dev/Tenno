'use client';
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Bookmark, Heart } from 'lucide-react';
import { Pager } from '@/components/common/pager';
import { ProductGrid } from '@/components/common/product-grid';
import { ShopCard } from '@/components/common/shop-card';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ProductGridSkeleton, ShopGridSkeleton } from '@/components/common/skeletons';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { fa } from '@/constants/fa';
import { useRequireAuth } from '@/features/auth/use-require-auth';
import { api } from '@/lib/api-client';
import type { Paginated, ProductSummary, Shop } from '@/types/api';

const LIMIT = 20;

function SavedProducts() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['saved-list', 'product', page],
    placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<ProductSummary>>('/favorites/products', { query: { page, limit: LIMIT } }),
  });
  if (q.isPending) return <ProductGridSkeleton count={4} />;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;
  if (q.data.data.length === 0) {
    return page > 1
      ? <Pager page={page} totalPages={q.data.totalPages} onChange={setPage} />
      : <EmptyState icon={Heart} title={fa.saved.noProductsTitle} text={fa.saved.noProductsText} action={{ href: '/search', label: fa.nav.search }} />;
  }
  return (
    <>
      <ProductGrid products={q.data.data} />
      <Pager page={page} totalPages={q.data.totalPages} onChange={setPage} />
    </>
  );
}

function SavedShops() {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['saved-list', 'shop', page],
    placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<Shop>>('/saved-shops', { query: { page, limit: LIMIT } }),
  });
  if (q.isPending) return <ShopGridSkeleton />;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;
  if (q.data.data.length === 0) {
    return page > 1
      ? <Pager page={page} totalPages={q.data.totalPages} onChange={setPage} />
      : <EmptyState icon={Bookmark} title={fa.saved.noShopsTitle} text={fa.saved.noShopsText} action={{ href: '/search?type=shops', label: fa.home.stores }} />;
  }
  return (
    <>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{q.data.data.map((s) => <ShopCard key={s.id} shop={s} />)}</div>
      <Pager page={page} totalPages={q.data.totalPages} onChange={setPage} />
    </>
  );
}

export default function SavedPage() {
  const { ready } = useRequireAuth();
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight">{fa.saved.title}</h1>
      {!ready ? (
        <div className="pt-6"><ProductGridSkeleton count={4} /></div>
      ) : (
        <Tabs defaultValue="products">
          <TabsList>
            <TabsTrigger value="products">{fa.saved.products}</TabsTrigger>
            <TabsTrigger value="shops">{fa.saved.shops}</TabsTrigger>
          </TabsList>
          <TabsContent value="products"><SavedProducts /></TabsContent>
          <TabsContent value="shops"><SavedShops /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}
