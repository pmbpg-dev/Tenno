'use client';
import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { EmptyState, ErrorState } from '@/components/common/states';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { PageHeader, ReorderButtons } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { FormField } from '@/features/auth/form-field';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { moveItem } from '@/lib/format';
import { toFa } from '@/lib/links';
import { categorySchema } from '@/schemas/admin';
import type { AdminCategory } from '@/types/dashboard';

const t = dash.admin.categories;

function useRefreshCategories() {
  const qc = useQueryClient();
  return () => Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'categories'] }), qc.invalidateQueries({ queryKey: ['categories'] })]);
}

function CategoryDialog({ category, open, onOpenChange }: { category?: AdminCategory; open: boolean; onOpenChange: (o: boolean) => void }) {
  const refresh = useRefreshCategories();
  const { register, handleSubmit, control, reset, formState: { errors } } = useForm({ resolver: zodResolver(categorySchema), defaultValues: { name: '', slug: '', isActive: true } });
  useEffect(() => { if (open) reset({ name: category?.name ?? '', slug: category?.slug ?? '', isActive: category?.isActive ?? true }); }, [open, category, reset]);

  const save = useMutation({
    mutationFn: (v: { name: string; slug: string; isActive: boolean }) => {
      const body = { name: v.name, isActive: v.isActive, ...(v.slug ? { slug: v.slug } : {}) };
      return category ? api(`/admin/categories/${category.id}`, { method: 'PATCH', body }) : api('/admin/categories', { method: 'POST', body });
    },
    onSuccess: async () => { toast.success(dash.common.saved, { id: 'category' }); await refresh(); onOpenChange(false); },
    onError: (e) => toast.error(errorMessage(e), { id: 'category' }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>{category ? t.edit : t.create}</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-4">
          <FormField id="cat-name" label={t.name} error={errors.name?.message}><Input id="cat-name" {...register('name')} /></FormField>
          <FormField id="cat-slug" label={t.slug} hint={t.slugHint} error={errors.slug?.message}><Input id="cat-slug" dir="ltr" {...register('slug')} /></FormField>
          <Controller control={control} name="isActive" render={({ field }) => (
            <label className="flex items-center justify-between rounded-input border p-3 text-sm"><span>{dash.common.active}</span><Switch checked={field.value} onCheckedChange={field.onChange} aria-label={dash.common.active} /></label>
          )} />
          <DialogFooter><Button type="submit" disabled={save.isPending}>{save.isPending ? dash.common.saving : dash.common.save}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function AdminCategoriesPage() {
  const refresh = useRefreshCategories();
  const q = useQuery({ queryKey: ['admin', 'categories'], queryFn: () => api<AdminCategory[]>('/admin/categories') });
  const [editing, setEditing] = useState<AdminCategory | undefined>();
  const [open, setOpen] = useState(false);
  const openDialog = (c?: AdminCategory) => { setEditing(c); setOpen(true); };

  const reorder = useMutation({
    mutationFn: (ids: string[]) => api('/admin/categories/order', { method: 'PUT', body: { ids } }),
    onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'category' }),
  });
  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) => api(`/admin/categories/${id}`, { method: 'PATCH', body: { isActive } }),
    onSuccess: () => refresh(), onError: (e) => toast.error(errorMessage(e), { id: 'category' }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/admin/categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success(dash.common.deleted, { id: 'category' }); return refresh(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'category' }),
  });

  return (
    <>
      <PageHeader title={t.title} actions={<Button onClick={() => openDialog()}><Plus aria-hidden="true" />{t.create}</Button>} />
      {q.isPending ? <Skeleton className="h-64" />
        : q.isError ? <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />
        : q.data.length === 0 ? <EmptyState title={dash.common.empty} />
        : (
          <Table>
            <THead><TR><TH>#</TH><TH>{t.name}</TH><TH>{t.slug}</TH><TH>{t.products}</TH><TH>{dash.common.active}</TH><TH>{dash.common.actions}</TH></TR></THead>
            <TBody>
              {q.data.map((c, i, all) => (
                <TR key={c.id}>
                  <TD><ReorderButtons index={i} count={all.length} disabled={reorder.isPending} onMove={(dir) => reorder.mutate(moveItem(all.map((x) => x.id), i, dir))} /></TD>
                  <TD className="font-medium">{c.name}</TD>
                  <TD dir="ltr" className="text-start text-muted-foreground">{c.slug}</TD>
                  <TD className="tabular-nums">{toFa(c._count.products)}</TD>
                  <TD><Switch checked={c.isActive} aria-label={`${dash.common.active}: ${c.name}`} onCheckedChange={(isActive) => toggle.mutate({ id: c.id, isActive })} /></TD>
                  <TD>
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="size-9" onClick={() => openDialog(c)} aria-label={dash.common.edit}><Pencil aria-hidden="true" /></Button>
                      <ConfirmDialog
                        trigger={<Button size="icon" variant="ghost" className="size-9" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
                        title={dash.common.deleteTitle} text={c._count.products > 0 ? t.inUse : dash.common.deleteText} confirmLabel={dash.common.delete} destructive
                        onConfirm={() => remove.mutateAsync(c.id)}
                      />
                    </div>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      <CategoryDialog category={editing} open={open} onOpenChange={setOpen} />
    </>
  );
}
