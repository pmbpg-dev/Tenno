'use client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { Button } from '@/components/ui/button';
import { dash } from '@/constants/fa-dashboard';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import type { SellerStatus } from '@/types/api';
import { actionsFor, isDestructive, noteModeFor, type SellerAction } from './seller-actions';

const t = dash.admin.sellers;

/** Approve / reject / suspend / reactivate, each behind a confirmation. Which buttons appear depends on the status. */
export function SellerActionButtons({ sellerId, status, size = 'sm' }: { sellerId: string; status: SellerStatus | null; size?: 'sm' | 'default' }) {
  const qc = useQueryClient();
  const run = useMutation({
    mutationFn: ({ action, note }: { action: SellerAction; note: string }) =>
      api(`/admin/sellers/${sellerId}/${action}`, { method: 'POST', body: note ? { note } : {} }),
    onSuccess: async () => {
      toast.success(t.done, { id: 'seller-action' });
      await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'sellers'] }), qc.invalidateQueries({ queryKey: ['admin', 'seller', sellerId] }), qc.invalidateQueries({ queryKey: ['admin', 'overview'] })]);
    },
    onError: (e) => toast.error(errorMessage(e), { id: 'seller-action' }),
  });

  return (
    <div className="flex flex-wrap gap-2">
      {actionsFor(status).map((action) => (
        <ConfirmDialog
          key={action}
          trigger={<Button size={size} variant={isDestructive(action) ? 'outline' : 'default'}>{t[action]}</Button>}
          title={t.confirm[action]}
          text={t.confirmText[action]}
          confirmLabel={t[action]}
          destructive={isDestructive(action)}
          note={noteModeFor(action)}
          onConfirm={(note) => run.mutateAsync({ action, note })}
        />
      ))}
    </div>
  );
}
