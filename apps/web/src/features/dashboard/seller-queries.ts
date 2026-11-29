'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { ApiError } from '@/lib/errors';
import type { OwnShop, SellerOverview } from '@/types/dashboard';

export const useSellerOverview = () =>
  useQuery({ queryKey: ['seller', 'dashboard'], queryFn: () => api<SellerOverview>('/seller/dashboard') });

/** null (not an error) when the seller has not created a store yet. */
export const useOwnShop = () =>
  useQuery({
    queryKey: ['seller', 'shop'],
    queryFn: async () => {
      try {
        return await api<OwnShop>('/seller/shop');
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });
