import { SavedStatusProvider } from '@/features/saved/saved-status-provider';
import type { ProductSummary } from '@/types/api';
import { ProductCard } from './product-card';

/** 2 columns on phones, 3 tablet, 4 desktop, 5 on large screens. */
export const PRODUCT_GRID_CLASS = 'grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5';

export function ProductGrid({ products, priorityCount = 0 }: { products: ProductSummary[]; priorityCount?: number }) {
  return (
    <SavedStatusProvider kind="product" ids={products.map((p) => p.id)}>
      <div className={PRODUCT_GRID_CLASS}>
        {products.map((p, i) => (
          <ProductCard key={p.id} product={p} priority={i < priorityCount} />
        ))}
      </div>
    </SavedStatusProvider>
  );
}
