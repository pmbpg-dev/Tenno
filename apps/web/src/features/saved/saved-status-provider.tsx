'use client';
import { createContext, useContext, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Heart } from 'lucide-react';
import toast from 'react-hot-toast';
import { fa } from '@/constants/fa';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { useAuth } from '@/store/auth';

type Kind = 'product' | 'shop';

interface SavedContext {
  kind: Kind;
  isSaved: (id: string) => boolean;
  isPending: (id: string) => boolean;
  toggle: (id: string) => void;
}

const Ctx = createContext<SavedContext | null>(null);
const BASE: Record<Kind, string> = { product: '/favorites/products', shop: '/saved-shops' };

/**
 * One request tells us which items on the current page are saved (the API accepts up to 50 ids), and every
 * heart on the page reads from that result. Toggling is optimistic and rolls back if the server refuses.
 * The server remains the authority: hidden products/stores cannot be saved, and duplicates are impossible.
 */
export function SavedStatusProvider({ kind, ids, children }: { kind: Kind; ids: string[]; children: React.ReactNode }) {
  const status = useAuth((s) => s.status);
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const key = ['saved-status', kind, [...ids].sort().join(',')] as const;

  const query = useQuery({
    queryKey: key,
    enabled: status === 'authenticated' && ids.length > 0,
    queryFn: async () => (await api<{ saved: string[] }>(`${BASE[kind]}/status`, { query: { ids: ids.join(',') } })).saved,
  });

  const mutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: boolean }) =>
      api<unknown>(`${BASE[kind]}/${encodeURIComponent(id)}`, { method: next ? 'POST' : 'DELETE' }),
    onMutate: async ({ id, next }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<string[]>(key);
      qc.setQueryData<string[]>(key, (old = []) => (next ? [...new Set([...old, id])] : old.filter((x) => x !== id)));
      return { previous };
    },
    onError: (err, _vars, ctx) => {
      qc.setQueryData(key, ctx?.previous);
      toast.error(errorMessage(err), { id: 'saved-error' });
    },
    onSuccess: (_d, { next }) => toast.success(next ? fa.saved.savedToast : fa.saved.removedToast, { id: 'saved-toast' }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['saved-list', kind] }),
  });

  const saved = useMemo(() => new Set(query.data ?? []), [query.data]);

  const value = useMemo<SavedContext>(
    () => ({
      kind,
      isSaved: (id) => saved.has(id),
      isPending: (id) => mutation.isPending && mutation.variables?.id === id,
      toggle: (id) => {
        if (status !== 'authenticated') {
          toast(fa.saved.loginNeeded, { id: 'login-needed' });
          router.push(`/login?next=${encodeURIComponent(pathname)}`);
          return;
        }
        mutation.mutate({ id, next: !saved.has(id) });
      },
    }),
    [kind, saved, mutation, status, router, pathname],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Heart (products) or bookmark (stores). Renders nothing outside a SavedStatusProvider. */
export function SaveButton({ id, className }: { id: string; className?: string }) {
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  const saved = ctx.isSaved(id);
  const Icon = ctx.kind === 'product' ? Heart : Bookmark;
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? fa.saved.unsave : fa.saved.save}
      disabled={ctx.isPending(id)}
      onClick={() => ctx.toggle(id)}
      className={cn(
        'inline-flex size-11 items-center justify-center rounded-full border bg-card/90 text-foreground backdrop-blur transition-transform active:scale-[0.9] disabled:opacity-60',
        className,
      )}
    >
      <Icon className={cn('size-5 transition-colors', saved && 'fill-current')} aria-hidden="true" />
    </button>
  );
}
