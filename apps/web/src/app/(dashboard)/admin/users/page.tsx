'use client';
import { useState } from 'react';
import Link from 'next/link';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pager } from '@/components/common/pager';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { PageHeader, StatusBadge, sellerTone } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { useDebouncedValue } from '@/features/search/use-debounced-value';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useAuth } from '@/store/auth';
import type { Paginated } from '@/types/api';
import type { AdminUserRow } from '@/types/dashboard';

const t = dash.admin.users;

export default function AdminUsersPage() {
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('all');
  const [text, setText] = useState('');
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(text.trim(), 350);

  const q = useQuery({
    queryKey: ['admin', 'users', { role, status, search, page }], placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<AdminUserRow>>('/admin/users', { query: { page, limit: 20, role: role === 'all' ? undefined : role, status: status === 'all' ? undefined : status, q: search || undefined } }),
  });
  const setUserStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'SUSPENDED' }) => api(`/admin/users/${id}/status`, { method: 'PATCH', body: { status } }),
    onSuccess: async () => { toast.success(t.done, { id: 'user-status' }); await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'users'] }), qc.invalidateQueries({ queryKey: ['admin', 'sellers'] })]); },
    onError: (e) => toast.error(errorMessage(e), { id: 'user-status' }),
  });

  return (
    <>
      <PageHeader title={t.title} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <Input value={text} onChange={(e) => { setText(e.target.value); setPage(1); }} placeholder={dash.common.search} aria-label={dash.common.search} className="sm:max-w-xs" />
        <Select value={role} onValueChange={(v) => { setRole(v); setPage(1); }}>
          <SelectTrigger className="sm:w-40" aria-label={t.role}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">{dash.common.all}</SelectItem>{(['CUSTOMER', 'SELLER', 'ADMIN'] as const).map((r) => <SelectItem key={r} value={r}>{fa.profile.role[r]}</SelectItem>)}</SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => { setStatus(v); setPage(1); }}>
          <SelectTrigger className="sm:w-40" aria-label={dash.common.status}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">{dash.common.all}</SelectItem>{(['ACTIVE', 'SUSPENDED'] as const).map((s) => <SelectItem key={s} value={s}>{dash.userStatus[s]}</SelectItem>)}</SelectContent>
        </Select>
      </div>

      {q.isPending ? <Skeleton className="h-80" />
        : q.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />
        : q.data.data.length === 0 ? <EmptyState title={dash.common.empty} />
        : (
          <>
            <Table>
              <THead><TR><TH>{dash.common.name}</TH><TH>{dash.common.phone}</TH><TH>{t.role}</TH><TH>{dash.common.status}</TH><TH>{dash.common.date}</TH><TH>{dash.common.actions}</TH></TR></THead>
              <TBody>
                {q.data.data.map((u) => (
                  <TR key={u.id}>
                    <TD>{u.role === 'SELLER' ? <Link href={`/admin/sellers/${u.id}`} className="font-medium hover:underline">{u.name}</Link> : <span className="font-medium">{u.name}</span>}<div dir="ltr" className="text-start text-xs text-muted-foreground">{u.email ?? ''}</div></TD>
                    <TD dir="ltr" className="text-start">{u.phone}</TD>
                    <TD>{fa.profile.role[u.role]}{u.sellerStatus && <div className="mt-1"><StatusBadge tone={sellerTone(u.sellerStatus)}>{fa.profile.sellerStatus[u.sellerStatus]}</StatusBadge></div>}</TD>
                    <TD><StatusBadge tone={u.status === 'ACTIVE' ? 'good' : 'bad'}>{dash.userStatus[u.status]}</StatusBadge></TD>
                    <TD className="whitespace-nowrap text-muted-foreground">{formatDate(u.createdAt)}</TD>
                    <TD>
                      {u.role === 'ADMIN' || u.id === me?.id ? <span className="text-xs text-muted-foreground">—</span>
                        : u.status === 'ACTIVE' ? (
                          <ConfirmDialog trigger={<Button size="sm" variant="outline">{t.suspend}</Button>} title={t.suspendTitle} text={t.suspendText} confirmLabel={t.suspend} destructive
                            onConfirm={() => setUserStatus.mutateAsync({ id: u.id, status: 'SUSPENDED' })} />
                        ) : (
                          <Button size="sm" disabled={setUserStatus.isPending} onClick={() => setUserStatus.mutate({ id: u.id, status: 'ACTIVE' })}>{t.activate}</Button>
                        )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <Pager page={q.data.page} totalPages={q.data.totalPages} onChange={setPage} />
          </>
        )}
    </>
  );
}
