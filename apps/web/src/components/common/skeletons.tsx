import { Skeleton } from '@/components/ui/skeleton';
import { PRODUCT_GRID_CLASS } from './product-grid';

export function ProductGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={PRODUCT_GRID_CLASS} aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="aspect-[4/5]" />
          <Skeleton className="h-4 w-3/4 rounded-md" />
          <Skeleton className="h-3 w-1/2 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function ShopGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} className="h-60" />
      ))}
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true">
      <div className="grid gap-4 lg:grid-cols-12">
        <Skeleton className="h-72 lg:col-span-8 lg:h-96" />
        <Skeleton className="h-72 lg:col-span-4 lg:h-96" />
      </div>
      <ProductGridSkeleton count={4} />
    </div>
  );
}
