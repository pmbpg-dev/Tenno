'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { MediaImage } from '@/components/common/media-image';
import { ErrorState } from '@/components/common/states';
import { ConfirmDialog } from '@/components/dashboard/confirm-dialog';
import { ImageUploadButton, uploadForm } from '@/components/dashboard/image-upload';
import { PageHeader } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { FormField } from '@/features/auth/form-field';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { moveItem } from '@/lib/format';
import { toFa } from '@/lib/links';
import type { Category } from '@/types/api';
import type { SellerProduct } from '@/types/dashboard';

const t = dash.seller.products;
const schema = z.object({
  name: z.string().trim().min(2, 'نام محصول را وارد کنید').max(120),
  description: z.string().trim().max(2000),
  categoryId: z.string().min(1, 'دسته‌بندی را انتخاب کنید'),
  isActive: z.boolean(),
});
type Values = z.infer<typeof schema>;

/** Everything a product edit can affect: the product, the list, and the "x of y products" counter on the dashboard. */
function useInvalidate(productId?: string) {
  const qc = useQueryClient();
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: ['seller', 'products'] }),
    qc.invalidateQueries({ queryKey: ['seller', 'dashboard'] }),
    ...(productId ? [qc.invalidateQueries({ queryKey: ['seller', 'product', productId] })] : []),
  ]);
}

function DetailsForm({ product }: { product?: SellerProduct }) {
  const router = useRouter();
  const invalidate = useInvalidate(product?.id);
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<Category[]>('/categories', { auth: false }), staleTime: 5 * 60_000 });
  const { register, handleSubmit, control, reset, formState: { errors, isDirty } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: product?.name ?? '', description: product?.description ?? '', categoryId: product?.category.id ?? '', isActive: product?.isActive ?? true },
  });
  useEffect(() => {
    if (product) reset({ name: product.name, description: product.description ?? '', categoryId: product.category.id, isActive: product.isActive });
  }, [product, reset]);

  const save = useMutation({
    mutationFn: (v: Values) => product
      ? api<SellerProduct>(`/seller/products/${product.id}`, { method: 'PATCH', body: v })
      : api<SellerProduct>('/seller/products', { method: 'POST', body: v }),
    onSuccess: async (saved) => {
      toast.success(dash.common.saved, { id: 'product' });
      await invalidate();
      if (!product) router.replace(`/seller/products/${saved.id}`); // now variants and images can be added
    },
    onError: (e) => toast.error(errorMessage(e), { id: 'product' }),
  });

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-5">
      <Card className="space-y-5 p-6">
        <FormField id="name" label={t.name} error={errors.name?.message}>
          <Input id="name" aria-invalid={!!errors.name} {...register('name')} />
        </FormField>
        <FormField id="description" label={t.description} error={errors.description?.message}>
          <Textarea id="description" {...register('description')} />
        </FormField>
        <FormField id="categoryId" label={t.category} error={errors.categoryId?.message}>
          <Controller control={control} name="categoryId" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id="categoryId" aria-invalid={!!errors.categoryId}><SelectValue placeholder={t.category} /></SelectTrigger>
              <SelectContent>{(categories.data ?? []).map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </FormField>
        <Controller control={control} name="isActive" render={({ field }) => (
          <label className="flex items-center justify-between gap-4 rounded-input border p-4 text-sm">
            <span>{t.active}</span>
            <Switch checked={field.value} onCheckedChange={field.onChange} aria-label={t.active} />
          </label>
        )} />
      </Card>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={save.isPending || (!!product && !isDirty)}>
          {save.isPending ? dash.common.saving : product ? dash.common.save : dash.common.create}
        </Button>
      </div>
    </form>
  );
}

function VariantRow({ productId, variant }: { productId: string; variant: SellerProduct['variants'][number] }) {
  const invalidate = useInvalidate(productId);
  const [qty, setQty] = useState(String(variant.quantity));
  useEffect(() => setQty(String(variant.quantity)), [variant.quantity]);
  const base = `/seller/products/${productId}/variants/${variant.id}`;
  const valid = /^\d{1,7}$/.test(qty);

  const update = useMutation({
    mutationFn: () => api(base, { method: 'PATCH', body: { quantity: Number(qty) } }),
    onSuccess: () => { toast.success(dash.common.saved, { id: 'variant' }); return invalidate(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'variant' }),
  });
  const remove = useMutation({
    mutationFn: () => api(base, { method: 'DELETE' }),
    onSuccess: () => { toast.success(dash.common.deleted, { id: 'variant' }); return invalidate(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'variant' }),
  });

  return (
    <li className="flex flex-wrap items-center gap-3 border-b py-3 last:border-0">
      <span className="min-w-24 text-sm font-medium">{variant.color}</span>
      <span className="min-w-12 text-sm text-muted-foreground">{variant.size}</span>
      <Input type="number" min={0} inputMode="numeric" dir="ltr" value={qty} onChange={(e) => setQty(e.target.value)} aria-label={`${t.quantity} ${variant.color} ${variant.size}`} className="h-10 w-28" />
      <Button size="sm" variant="secondary" disabled={!valid || Number(qty) === variant.quantity || update.isPending} onClick={() => update.mutate()}>{dash.common.save}</Button>
      <ConfirmDialog
        trigger={<Button size="icon" variant="ghost" className="ms-auto size-9" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
        title={dash.common.deleteTitle} text={dash.common.deleteText} confirmLabel={dash.common.delete} destructive
        onConfirm={() => remove.mutateAsync()}
      />
    </li>
  );
}

function VariantsEditor({ product }: { product: SellerProduct }) {
  const invalidate = useInvalidate(product.id);
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [quantity, setQuantity] = useState('0');
  const add = useMutation({
    mutationFn: () => api(`/seller/products/${product.id}/variants`, { method: 'POST', body: { size: size.trim(), color: color.trim(), quantity: Number(quantity) } }),
    onSuccess: async () => { setSize(''); setColor(''); setQuantity('0'); toast.success(dash.common.saved, { id: 'variant' }); await invalidate(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'variant' }),
  });
  const canAdd = size.trim() !== '' && color.trim() !== '' && /^\d{1,7}$/.test(quantity);
  const total = product.variants.reduce((n, v) => n + v.quantity, 0);

  return (
    <Card className="p-6">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-semibold">{t.variants}</h2>
        <span className="text-xs text-muted-foreground">{t.stock}: {toFa(total)}</span>
      </div>
      {product.variants.length > 0 && <ul className="mb-5">{product.variants.map((v) => <VariantRow key={v.id} productId={product.id} variant={v} />)}</ul>}
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (canAdd) add.mutate(); }}>
        <div className="space-y-1.5"><label htmlFor="v-color" className="text-xs text-muted-foreground">{t.color}</label><Input id="v-color" value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-32" maxLength={30} /></div>
        <div className="space-y-1.5"><label htmlFor="v-size" className="text-xs text-muted-foreground">{t.size}</label><Input id="v-size" value={size} onChange={(e) => setSize(e.target.value)} className="h-10 w-24" maxLength={20} /></div>
        <div className="space-y-1.5"><label htmlFor="v-qty" className="text-xs text-muted-foreground">{t.quantity}</label><Input id="v-qty" type="number" min={0} dir="ltr" value={quantity} onChange={(e) => setQuantity(e.target.value)} className="h-10 w-24" /></div>
        <Button type="submit" variant="secondary" size="sm" disabled={!canAdd || add.isPending}><Plus aria-hidden="true" />{t.addVariant}</Button>
      </form>
    </Card>
  );
}

function ImagesEditor({ product }: { product: SellerProduct }) {
  const invalidate = useInvalidate(product.id);
  const base = `/seller/products/${product.id}/images`;
  const reorder = useMutation({
    mutationFn: (ids: string[]) => api(`${base}/order`, { method: 'PUT', body: { imageIds: ids } }),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(errorMessage(e), { id: 'image' }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/${id}`, { method: 'DELETE' }),
    onSuccess: () => { toast.success(dash.common.deleted, { id: 'image' }); return invalidate(); },
    onError: (e) => toast.error(errorMessage(e), { id: 'image' }),
  });
  const ids = product.images.map((i) => i.id);

  return (
    <Card className="p-6">
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{t.images}</h2>
        <ImageUploadButton disabled={product.images.length >= 6} onUpload={async (file) => { await api(base, { method: 'POST', body: uploadForm(file) }); await invalidate(); }} />
      </div>
      <p className="mb-4 text-xs text-muted-foreground">{t.imagesHint}</p>
      {product.images.length === 0 ? <p className="text-sm text-muted-foreground">{dash.common.noImage}</p> : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {product.images.map((img, i) => (
            <li key={img.id} className="space-y-2">
              <div className="relative aspect-[4/5] overflow-hidden rounded-card border bg-muted"><MediaImage src={img.imageUrl} alt={`${product.name} ${toFa(i + 1)}`} sizes="200px" /></div>
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  <Button size="icon" variant="outline" className="size-8" disabled={i === 0 || reorder.isPending} onClick={() => reorder.mutate(moveItem(ids, i, -1))} aria-label={dash.common.moveUp}><ArrowUp aria-hidden="true" /></Button>
                  <Button size="icon" variant="outline" className="size-8" disabled={i === ids.length - 1 || reorder.isPending} onClick={() => reorder.mutate(moveItem(ids, i, 1))} aria-label={dash.common.moveDown}><ArrowDown aria-hidden="true" /></Button>
                </div>
                <ConfirmDialog
                  trigger={<Button size="icon" variant="ghost" className="size-8" aria-label={dash.common.delete}><Trash2 aria-hidden="true" /></Button>}
                  title={dash.common.deleteTitle} text={dash.common.deleteText} confirmLabel={dash.common.delete} destructive
                  onConfirm={() => remove.mutateAsync(img.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ProductEditor({ productId }: { productId?: string }) {
  const q = useQuery({ queryKey: ['seller', 'product', productId], enabled: !!productId, queryFn: () => api<SellerProduct>(`/seller/products/${productId}`) });

  if (!productId) return <><PageHeader title={t.createTitle} /><DetailsForm /></>;
  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-80" /></div>;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={errorMessage(q.error)} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;

  return (
    <div className="space-y-6">
      <PageHeader title={t.editTitle} description={q.data.name} />
      <DetailsForm product={q.data} />
      <VariantsEditor product={q.data} />
      <ImagesEditor product={q.data} />
    </div>
  );
}
