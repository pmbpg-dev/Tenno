'use client';
import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

/** The map library is large, so it is only downloaded on store pages that have a location, and only in the browser. */
export const StoreMapLazy = dynamic(() => import('./store-map'), {
  ssr: false,
  loading: () => <Skeleton className="h-64 w-full" />,
});
