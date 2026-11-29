'use client';
import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Pager } from '@/components/common/pager';
import { Button } from '@/components/ui/button';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { dash } from '@/constants/fa-dashboard';
import { FormField } from '@/features/auth/form-field';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatNumber, localInputToIso } from '@/lib/format';
import { activatePlanSchema, adjustTimeSchema, expirySchema, noteSchema, storeTypeSchema, subStatusSchema } from '@/schemas/admin';
import type { AdminSellerDetail, HistoryRow, Paginated } from '@/types/dashboard';

const t = dash.admin.sellers.detail;

/** Runs an admin POST/PATCH and refreshes everything that shows this seller. */
function useSellerMutation<V>(sellerId: string, path: string, method: 'POST' | 'PATCH', toBody: (v: V) => unknown) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: V) => api(`/admin/sellers/${sellerId}${path}`, { method, body: toBody(v) }),
    onSuccess: async () => {
      toast.success(dash.common.saved, { id: `m-${path}` });
      await Promise.all(['seller', 'sellers', 'history', 'overview'].map((k) => qc.invalidateQueries({ queryKey: ['admin', k] })));
    },
    onError: (e) => toast.error(errorMessage(e), { id: `m-${path}` }),
  });
}

function NoteInput({ id, error, register }: { id: string; error?: string; register: ReturnType<typeof useForm>['register'] }) {
  return (
    <FormField id={id} label={dash.common.noteRequired} error={error}>
      <Input id={id} aria-invalid={!!error} {...register('note')} />
    </FormField>
  );
}

function AdjustTime({ sellerId }: { sellerId: string }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(adjustTimeSchema), defaultValues: { days: '', note: '' } });
  const m = useSellerMutation(sellerId, '/subscription/adjust-time', 'POST', (v: { days: string; note: string }) => ({ days: Number(v.days), note: v.note }));
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v, { onSuccess: () => reset() }))} noValidate className="space-y-3">
      <h3 className="text-sm font-semibold">{t.addTime}</h3>
      <FormField id="days" label={t.days} error={errors.days?.message}>
        <Input id="days" dir="ltr" inputMode="numeric" aria-invalid={!!errors.days} {...register('days')} />
      </FormField>
      <NoteInput id="adjust-note" error={errors.note?.message} register={register as never} />
      <Button type="submit" size="sm" disabled={m.isPending}>{t.apply}</Button>
    </form>
  );
}

function SetExpiry({ sellerId }: { sellerId: string }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(expirySchema), defaultValues: { endDate: '', note: '' } });
  const m = useSellerMutation(sellerId, '/subscription/set-expiry', 'POST', (v: { endDate: string; note: string }) => ({ endDate: localInputToIso(v.endDate), note: v.note }));
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v, { onSuccess: () => reset() }))} noValidate className="space-y-3">
      <h3 className="text-sm font-semibold">{t.setExpiry}</h3>
      <FormField id="endDate" label={t.expiry} error={errors.endDate?.message}>
        <Input id="endDate" type="datetime-local" dir="ltr" aria-invalid={!!errors.endDate} {...register('endDate')} />
      </FormField>
      <NoteInput id="expiry-note" error={errors.note?.message} register={register as never} />
      <Button type="submit" size="sm" disabled={m.isPending}>{t.apply}</Button>
    </form>
  );
}

function SetStatus({ sellerId, current }: { sellerId: string; current: string }) {
  const { register, handleSubmit, setValue, watch, reset, formState: { errors } } = useForm({ resolver: zodResolver(subStatusSchema), defaultValues: { status: 'ACTIVE' as const, note: '' } });
  const m = useSellerMutation(sellerId, '/subscription/set-status', 'POST', (v: { status: string; note: string }) => v);
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v, { onSuccess: () => reset() }))} noValidate className="space-y-3">
      <h3 className="text-sm font-semibold">{t.setStatus}</h3>
      <Select value={watch('status')} onValueChange={(v) => setValue('status', v as never)}>
        <SelectTrigger aria-label={t.setStatus}><SelectValue /></SelectTrigger>
        <SelectContent>{(['TRIAL', 'ACTIVE', 'EXPIRED', 'SUSPENDED'] as const).map((s) => <SelectItem key={s} value={s} disabled={s === current}>{dash.subStatus[s]}</SelectItem>)}</SelectContent>
      </Select>
      <NoteInput id="status-note" error={errors.note?.message} register={register as never} />
      <Button type="submit" size="sm" disabled={m.isPending}>{t.apply}</Button>
    </form>
  );
}

function ActivatePlan({ sellerId }: { sellerId: string }) {
  const { register, handleSubmit, setValue, watch, reset } = useForm({ resolver: zodResolver(activatePlanSchema), defaultValues: { planType: 'ONE_MONTH' as const, note: '' } });
  const m = useSellerMutation(sellerId, '/subscription/activate-plan', 'POST', (v: { planType: string; note: string }) => ({ planType: v.planType, ...(v.note ? { note: v.note } : {}) }));
  return (
    <form onSubmit={handleSubmit((v) => m.mutate(v, { onSuccess: () => reset() }))} noValidate className="space-y-3">
      <h3 className="text-sm font-semibold">{t.activatePlan}</h3>
      <p className="text-xs text-muted-foreground">{t.activateHint}</p>
      <Select value={watch('planType')} onValueChange={(v) => setValue('planType', v as never)}>
        <SelectTrigger aria-label={t.plan}><SelectValue /></SelectTrigger>
        <SelectContent>{(['ONE_MONTH', 'SIX_MONTHS', 'TWELVE_MONTHS'] as const).map((p) => <SelectItem key={p} value={p}>{dash.plans[p]}</SelectItem>)}</SelectContent>
      </Select>
      <FormField id="plan-note" label={dash.common.noteOptional}><Input id="plan-note" {...register('note')} /></FormField>
      <Button type="submit" size="sm" disabled={m.isPending}>{t.apply}</Button>
    </form>
  );
}

export function SubscriptionControls({ sellerId, status }: { sellerId: string; status: string }) {
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <AdjustTime sellerId={sellerId} />
      <SetExpiry sellerId={sellerId} />
      <SetStatus sellerId={sellerId} current={status} />
      <ActivatePlan sellerId={sellerId} />
    </div>
  );
}

export function StoreTypeControl({ shop, sellerId }: { shop: NonNullable<AdminSellerDetail['shop']>; sellerId: string }) {
  const qc = useQueryClient();
  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm({
    resolver: zodResolver(storeTypeSchema),
    defaultValues: { storeType: shop.storeType, featuredOrder: shop.featuredOrder?.toString() ?? '' },
  });
  const type = watch('storeType');
  const save = useMutation({
    mutationFn: (v: { storeType: string; featuredOrder: string }) =>
      api(`/admin/shops/${shop.id}/store-type`, { method: 'PATCH', body: { storeType: v.storeType, ...(v.featuredOrder !== '' && v.storeType !== 'NORMAL' ? { featuredOrder: Number(v.featuredOrder) } : {}) } }),
    onSuccess: async () => { toast.success(dash.common.saved, { id: 'store-type' }); await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'seller', sellerId] }), qc.invalidateQueries({ queryKey: ['admin', 'sellers'] }), qc.invalidateQueries({ queryKey: ['admin', 'overview'] })]); },
    onError: (e) => toast.error(errorMessage(e), { id: 'store-type' }),
  });
  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-3">
      <p className="text-xs text-muted-foreground">{t.storeTypeHint}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-40 space-y-1.5">
          <label className="text-sm font-medium" htmlFor="store-type">{t.storeType}</label>
          <Select value={type} onValueChange={(v) => setValue('storeType', v as never, { shouldDirty: true })}>
            <SelectTrigger id="store-type"><SelectValue /></SelectTrigger>
            <SelectContent>{(['NORMAL', 'FEATURED', 'PREMIUM'] as const).map((s) => <SelectItem key={s} value={s}>{dash.storeTypes[s]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        {type !== 'NORMAL' && (
          <FormField id="featuredOrder" label={t.featuredOrder} error={errors.featuredOrder?.message} className="w-44">
            <Input id="featuredOrder" dir="ltr" inputMode="numeric" {...register('featuredOrder')} />
          </FormField>
        )}
        <Button type="submit" size="sm" disabled={save.isPending}>{dash.common.save}</Button>
      </div>
    </form>
  );
}

export function HistoryTable({ sellerId }: { sellerId: string }) {
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['admin', 'history', sellerId, page], placeholderData: keepPreviousData,
    queryFn: () => api<Paginated<HistoryRow>>(`/admin/sellers/${sellerId}/subscription/history`, { query: { page, limit: 10 } }),
  });
  if (q.isPending) return <Skeleton className="h-40" />;
  if (q.isError || q.data.data.length === 0) return <p className="text-sm text-muted-foreground">{q.isError ? dash.common.empty : t.historyEmpty}</p>;
  return (
    <>
      <Table className="md:min-w-[44rem]">
        <THead><TR><TH>{dash.common.date}</TH><TH>{t.action}</TH><TH>{t.changed}</TH><TH>{t.after}</TH><TH>{dash.common.note}</TH></TR></THead>
        <TBody>
          {q.data.data.map((h) => (
            <TR key={h.id}>
              <TD className="whitespace-nowrap text-muted-foreground">{formatDateTime(h.createdAt)}</TD>
              <TD>{dash.historyActions[h.action] ?? h.action}<div className="text-xs text-muted-foreground">{h.adminId ? t.by : 'سیستم'}</div></TD>
              <TD className="tabular-nums">{h.daysAdded > 0 ? `+${formatNumber(h.daysAdded)}` : h.daysRemoved > 0 ? `-${formatNumber(h.daysRemoved)}` : '—'}</TD>
              <TD className="whitespace-nowrap">{formatDateTime(h.newEndDate)}</TD>
              <TD className="max-w-xs text-muted-foreground">{h.note ?? '—'}</TD>
            </TR>
          ))}
        </TBody>
      </Table>
      <Pager page={q.data.page} totalPages={q.data.totalPages} onChange={setPage} />
    </>
  );
}

export function NotesPanel({ sellerId, notes }: { sellerId: string; notes: AdminSellerDetail['notes'] }) {
  const { register, handleSubmit, reset, formState: { errors } } = useForm({ resolver: zodResolver(noteSchema), defaultValues: { body: '' } });
  const m = useSellerMutation(sellerId, '/notes', 'POST', (v: { body: string }) => v);
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">{t.notesHint}</p>
      <form onSubmit={handleSubmit((v) => m.mutate(v, { onSuccess: () => reset() }))} noValidate className="space-y-3">
        <FormField id="note-body" label={t.addNote} error={errors.body?.message}><Textarea id="note-body" rows={3} {...register('body')} /></FormField>
        <Button type="submit" size="sm" disabled={m.isPending}>{t.addNote}</Button>
      </form>
      <ul className="space-y-3">
        {notes.map((n) => (
          <li key={n.id} className="rounded-button border p-3 text-sm">
            <p className="whitespace-pre-line">{n.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

