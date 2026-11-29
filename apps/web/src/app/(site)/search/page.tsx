import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductGridSkeleton } from '@/components/common/skeletons';
import { SearchView } from '@/features/search/search-view';

export const metadata: Metadata = {
  title: 'جستجو',
  description: 'جستجوی فروشگاه‌ها و محصولات پوشاک ساوه',
  alternates: { canonical: '/search' },
};

export default function SearchPage() {
  return (
    <Suspense fallback={<ProductGridSkeleton />}>
      <SearchView />
    </Suspense>
  );
}
