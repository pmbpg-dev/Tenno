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
import { collectionSchema } from '@/schemas/admin';
import type { AdminCategory, AdminCollection } from '@/types/dashboard';

const t = dash.admin.collections;
const NONE = 'none'; // Radix Select cannot use an empty string as an item value

function useRefresh() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'collections'] }), qc.invalidateQueries({ queryKey: ['collections'] })]);
}

function CollectionDialog({ item, open, onOpenChange }: { item?: AdminCollection; open: boolean; onOpenChange: (o: boolean) => void }) {
  const refresh = useRefresh();
  const categories = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api<AdminCategory[]>('/admin/categories'), enabled: open });
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({
    resolver: zodResolver(collectionSchema), defaultValues: { title: '', slug: '', description: '', categoryId: NONE, isActive: true },
  });
  useEffect(() => {
    if (!open) return;
    setImageUrl(item?.imageUrl ?? null);
    reset({ title: item?.title ?? '', slug: item?.slug ?? '', description: item?.description ?? '', categoryId: item?.categoryId ?? NONE, isActive: item?.isActive ?? true });
  }, [open, item, reset]);

  const save = useMutation({
    mutationFn: (v: { title: string; slug: string; description: string; categoryId: string; isActive: boolean }) => {
      const body = { title: v.title, isActive: v.isActive, ...(v.slug ? { slug: v.slug } : {}), ...(v.description ? { description: v.description } : {}),
        ...(v.categoryId !== NONE ? { categoryId: v.categoryId } : {}), ...(imageUrl ? { imageUrl } : {}) };
      return item ? api(`/admin/collections/${item.id}`, { method: 'PATCH', body }) : api('/admin/collections', { method: 'POST', body });
    },
    onSuccess: async () => { toast.success(dash.common.saved, { id: 'collection' }); await refresh(); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e), { id: 'collection' }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{item ? t.edit : t.create}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
          <FormField id="col-title" label={t.name} error={errors.title?.message}><Input id="col-title" {...register('title')} /></FormField>
          <FormField id="col-slug" label={t.slug} hint={dash.admin.categories.slugHint} error={errors.slug?.message}><Input id="col-slug" dir="ltr" {...register('slug')} /></FormField>
          <FormField id="col-desc" label={t.description} error={errors.description?.message}><Input id="col-desc" {...register('description')} /></FormField>
          <FormField id="col-cat" label={t.category}>
            <Controller control={control} name="categoryId" render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger id="col-cat"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value={NONE}>{t.noCategory}</SelectItem>{(categories.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            )} />
          </FormField>
          <div className="flex items-center gap-4">
            <div className="relative size-20 overflow-hidden rounded-card border bg-muted"><MediaImage src={imageUrl} alt={dash.admin.banners.image} sizes="80px" /></div>
            <ImageUploadButton onUpload={async (file) => { const r = await api<{ imageUrl: string }>('/admin/uploads/collection', { method: 'POST', body: uploadForm(file) }); setImageUrl(r.imageUrl); }} />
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

export default function AdminCollectionsPage() {
  const refresh = useRefresh();
  const q = useQuery({ queryKey: ['admin', 'collections'], queryFn: () => api<AdminCollection[]>('/admin/collections') });
  const [editing, setEditing] = useState<AdminCollection | undefined>();
  const [open, setOpen] = useState(false);
  const openDialog = (c?: AdminCollection) => { setEditing(c); setOpen(true); };

  const reorder = useMutation({ mutationFn: (ids: string[]) => api('/admin/collections/order', { method: 'PUT', body: { ids } }), onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'collection' }) });
  const toggle = useMutation({ mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/admin/collections/${id}`, { method: 'PATCH', body: { isActive } }), onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'collection' }) });
  const remove = useMutation({ mutationFn: (id: string) => api(`/admin/collections/${id}`, { method: 'DELETE' }), onSuccess: () => { toast.success(dash.common.deleted, { id: 'collection' }); return refresh(); }, onError: (e) => toast.error(errorMessage(e), { id: 'collection' }) });

  return (
    <>
      <PageHeader title={t.title} actions={<Button onClick={() => openDialog()}><Plus aria-hidden="true" />{t.create}</Button>} />
      {q.isPending ? <Skeleton className="h-64" />
        : q.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />
        : q.data.length === 0 ? <EmptyState title={dash.common.empty} />
        : (
          <Table>
            <THead><TR><TH>#</TH><TH>{t.name}</TH><TH>{t.category}</TH><TH>{dash.common.active}</TH><TH>{dash.common.actions}</TH></TR></THead>
            <TBody>
              {q.data.map((c, i, all) => (
                <TR key={c.id}>
                  <TD><ReorderButtons index={i} count={all.length} disabled={reorder.isPending} onMove={(dir) => reorder.mutate(moveItem(all.map((x) => x.id), i, dir))} /></TD>
                  <TD><div className="flex items-center gap-3"><div className="relative size-10 shrink-0 overflow-hidden rounded-[10px] border bg-muted"><MediaImage src={c.imageUrl} alt="" sizes="40px" /></div><span className="font-medium">{c.title}</span></div></TD>
                  <TD className="text-muted-foreground">{c.category?.name ?? '—'}</TD>
                  <TD><Switch checked={c.isActive} aria-label={`${dash.common.active}: ${c.title}`} onCheckedChange={(isActive) => toggle.mutate({ id: c.id, isActive })} /></TD>
                  <TD>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="size-9" onClick={() => openDialog(c)} aria-label={dash.common.edit}><Pencil aria-hidden="true" /></Button>
                      <ConfirmDialog trigger={<Button size="icon" variant="ghost" className="size-9" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
                        title={dash.common.deleteTitle} text={dash.common.deleteText} confirmLabel={dash.common.delete} destructive onConfirm={() => remove.mutateAsync(c.id)} />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      <CollectionDialog item={editing} open={open} onOpenChange={setOpen} />
    </>
  );
}
