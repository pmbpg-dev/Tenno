'use client';
import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { MediaImage } from '@/components/common/media-image';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { ImageUploadButton, uploadForm } from '@/components/dashboard/image-upload';
import { PageHeader, ReorderButtons } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { FormField } from '@/features/auth/form-field';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { moveItem } from '@/lib/format';
import { bannerSchema } from '@/schemas/admin';
import type { AdminBanner } from '@/types/dashboard';

const t = dash.admin.banners;
const TYPES = ['HERO', 'PROMOTIONAL', 'FEATURED_COLLECTION'] as const;

function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'banners'] }), qc.invalidateQueries({ queryKey: ['banners'] })]);
}

function BannerDialog({ item, open, onOpenChange }: { item?: AdminBanner; open: boolean; onOpenChange: (o: boolean) => void }) {
  const refresh = useRefresh();
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({
    resolver: zodResolver(bannerSchema), defaultValues: { type: 'HERO' as const, title: '', description: '', ctaLabel: '', linkUrl: '', isActive: true },
  });
  useEffect(() => {
    if (!open) return;
    setImageUrl(item?.imageUrl ?? null);
    setImageError(false);
    reset({ type: item?.type ?? 'HERO', title: item?.title ?? '', description: item?.description ?? '', ctaLabel: item?.ctaLabel ?? '', linkUrl: item?.linkUrl ?? '', isActive: item?.isActive ?? true });
  }, [open, item, reset]);

  const save = useMutation({
    mutationFn: (v: { type: string; title: string; description: string; ctaLabel: string; linkUrl: string; isActive: boolean }) => {
      // empty optional fields are omitted, so they are not stored as empty strings
      const body = { type: v.type, title: v.title, isActive: v.isActive, imageUrl, ...(v.description ? { description: v.description } : {}),
        ...(v.ctaLabel ? { ctaLabel: v.ctaLabel } : {}), ...(v.linkUrl ? { linkUrl: v.linkUrl } : {}) };
      return item ? api(`/admin/banners/${item.id}`, { method: 'PATCH', body }) : api('/admin/banners', { method: 'POST', body });
    },
    onSuccess: async () => { toast.success(dash.common.saved, { id: 'banner' }); await refresh(); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e), { id: 'banner' }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? t.edit : t.create}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit((v) => { if (!imageUrl) return setImageError(true); save.mutate(v); })} noValidate className="space-y-4">
          <FormField id="b-type" label={t.type}>
            <Controller control={control} name="type" render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="b-type"><SelectValue /></SelectTrigger>
                <SelectContent>{TYPES.map((x) => <SelectItem key={x} value={x}>{t.types[x]}</SelectItem>)}</SelectContent>
              </Select>
            )} />
          </FormField>
          <FormField id="b-title" label={t.name} error={errors.title?.message}><Input id="b-title" {...register('title')} /></FormField>
          <FormField id="b-desc" label={t.description} error={errors.description?.message}><Input id="b-desc" {...register('description')} /></FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="b-cta" label={t.cta} error={errors.ctaLabel?.message}><Input id="b-cta" {...register('ctaLabel')} /></FormField>
            <FormField id="b-link" label={t.link} hint={t.linkHint} error={errors.linkUrl?.message}><Input id="b-link" dir="ltr" {...register('linkUrl')} /></FormField>
          </div>
          <div className="space-y-2">
            <div className="flex items-center gap-4">
              <div className="relative aspect-video w-32 overflow-hidden rounded-card border bg-muted"><MediaImage src={imageUrl} alt={t.image} sizes="128px" /></div>
              <ImageUploadButton onUpload={async (file) => { const r = await api<{ imageUrl: string }>('/admin/uploads/banner', { method: 'POST', body: uploadForm(file) }); setImageUrl(r.imageUrl); setImageError(false); }} />
            </div>
            {imageError && <p role="alert" className="text-xs text-destructive">{t.imageRequired}</p>}
          </div>
          <Controller control={control} name="isActive" render={({ field }) => (
            <label className="flex items-center justify-between rounded-input border p-3 text-sm"><span>{dash.common.active}</span><Switch checked={field.value} onCheckedChange={field.onChange} aria-label={dash.common.active} /></label>
          )} />
          <DialogFooter><Button type="submit" disabled={save.isPending}>{save.isPending ? dash.common.saving : dash.common.save}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminBannersPage() {
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ['admin', 'banners'], queryFn: () => api<AdminBanner[]>('/admin/banners') });
  const [editing, setEditing] = useState<AdminBanner | undefined>();
  const [open, setOpen] = useState(false);
  const openDialog = (b?: AdminBanner) => { setEditing(b); setOpen(true); };

  const reorder = useMutation({ mutationFn: (ids: string[]) => api('/admin/banners/order', { method: 'PUT', body: { ids } }), onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'banner' }) });
  const toggle = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/admin/banners/${id}`, { method: 'PATCH', body: { isActive } }), onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'banner' }) });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/banners/${id}`, { method: 'DELETE' }), onSuccess: () => { toast.success(dash.common.deleted, { id: 'banner' }); return refresh(); }, onError: (e) => toast.error(errorMessage(e), { id: 'banner' }) });

  return (
    <>
      <PageHeader title={t.title} actions={<Button onClick={() => openDialog()}><Plus aria-hidden="true" />{t.create}</Button>} />
      {q.isPending ? <Skeleton className="h-64" />
        : q.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />
        : q.data.length === 0 ? <EmptyState title={dash.common.empty} />
        : (
          <Table>
            <THead><TR><TH>#</TH><TH>{t.name}</TH><TH>{t.type}</TH><TH>{dash.common.active}</TH><TH>{dash.common.actions}</TH></TR></THead>
            <TBody>
              {q.data.map((b, i, all) => (
                <TR key={b.id}>
                  <TD><ReorderButtons index={i} count={all.length} disabled={reorder.isPending} onMove={(dir) => reorder.mutate(moveItem(all.map((x) => x.id), i, dir))} /></TD>
                  <TD><div className="flex items-center gap-3"><div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-[10px] border bg-muted"><MediaImage src={b.imageUrl} alt="" sizes="80px" /></div><span className="font-medium">{b.title}</span></div></TD>
                  <TD className="text-muted-foreground">{t.types[b.type]}</TD>
                  <TD><Switch checked={b.isActive} aria-label={`${dash.common.active}: ${b.title}`} onCheckedChange={(isActive) => toggle.mutate({ id: b.id, isActive })} /></TD>
                  <TD>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="size-9" onClick={() => openDialog(b)} aria-label={dash.common.edit}><Pencil aria-hidden="true" /></Button>
                      <ConfirmDialog trigger={<Button size="icon" variant="ghost" className="size-9" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
                        title={dash.common.deleteTitle} text={dash.common.deleteText} confirmLabel={dash.common.delete} destructive onConfirm={() => remove.mutateAsync(b.id)} />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      <BannerDialog item={editing} open={open} onOpenChange={setOpen} />
    </>
  );
}
