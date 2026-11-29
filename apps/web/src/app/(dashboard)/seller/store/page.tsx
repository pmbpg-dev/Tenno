'use client';
import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { MediaImage } from '@/components/common/media-image';
import { ErrorState } from '@/components/common/states';
import { ImageUploadButton, uploadForm } from '@/components/dashboard/image-upload';
import { PageHeader } from '@/components/dashboard/parts';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { dash } from '@/constants/fa-dashboard';
import { fa } from '@/constants/fa';
import { FormField } from '@/features/auth/form-field';
import { useOwnShop } from '@/features/dashboard/seller-queries';
import { api } from '@/lib/api-client';
import { errorMessage } from '@/lib/errors';
import { DAY_LABELS } from '@/lib/links';
import { DAYS, storeCreateSchema, storeUpdateSchema, toStorePayload, type StoreFormValues } from '@/schemas/store';
import type { OwnShop } from '@/types/dashboard';

const t = dash.seller.store;
const EMPTY_HOURS = { sat: '', sun: '', mon: '', tue: '', wed: '', thu: '', fri: '' };

const toForm = (s: OwnShop): Omit<StoreFormValues, 'username'> => ({
  shopName: s.shopName, description: s.description ?? '', address: s.address, phone: s.phone,
  latitude: s.latitude?.toString() ?? '', longitude: s.longitude?.toString() ?? '',
  instagramUrl: s.instagramUrl ?? '', telegramUrl: s.telegramUrl ?? '', whatsappNumber: s.whatsappNumber ?? '',
  hours: { ...EMPTY_HOURS, ...(s.workingHours ?? {}) },
});

function StoreForm({ shop }: { shop: OwnShop | null }) {
  const qc = useQueryClient();
  const mode = shop ? 'update' : 'create';
  const { register, handleSubmit, reset, formState: { errors, isDirty } } = useForm<StoreFormValues>({
    resolver: zodResolver(mode === 'create' ? storeCreateSchema : storeUpdateSchema) as never,
    defaultValues: shop ? { ...toForm(shop), username: shop.username } : {
      username: '', shopName: '', description: '', address: '', phone: '', latitude: '', longitude: '',
      instagramUrl: '', telegramUrl: '', whatsappNumber: '', hours: EMPTY_HOURS,
    },
  });
  useEffect(() => { if (shop) reset({ ...toForm(shop), username: shop.username }); }, [shop, reset]);

  const save = useMutation({
    mutationFn: (v: StoreFormValues) => api<OwnShop>('/seller/shop', { method: shop ? 'PATCH' : 'POST', body: toStorePayload(v, mode) }),
    onSuccess: () => {
      toast.success(dash.common.saved, { id: 'store' });
      void qc.invalidateQueries({ queryKey: ['seller'] });
    },
    onError: (e) => toast.error(errorMessage(e), { id: 'store' }),
  });

  const err = (k: keyof StoreFormValues) => (errors[k] as { message?: string } | undefined)?.message;
  const input = (k: keyof Omit<StoreFormValues, 'hours'>, label: string, extra?: { hint?: string; ltr?: boolean; area?: boolean }) => (
    <FormField id={k} label={label} error={err(k)} hint={extra?.hint}>
      {extra?.area
        ? <Textarea id={k} aria-invalid={!!err(k)} {...register(k)} />
        : <Input id={k} dir={extra?.ltr ? 'ltr' : undefined} aria-invalid={!!err(k)} {...register(k)} />}
    </FormField>
  );

  return (
    <form onSubmit={handleSubmit((v) => save.mutate(v))} noValidate className="space-y-6">
      <Card className="space-y-5 p-6">
        {!shop && input('username', t.username, { hint: t.usernameHint, ltr: true })}
        {shop && <p className="text-sm text-muted-foreground">{t.username}: <span dir="ltr" className="font-medium text-foreground">{shop.username}</span></p>}
        {input('shopName', t.shopName)}
        {input('description', t.description, { area: true })}
        {input('address', t.address)}
        {input('phone', t.phone, { ltr: true })}
        <div className="grid gap-5 sm:grid-cols-2">
          {input('latitude', t.latitude, { ltr: true, hint: t.coordsHint })}
          {input('longitude', t.longitude, { ltr: true })}
        </div>
      </Card>

      <Card className="space-y-5 p-6">
        {input('instagramUrl', t.instagram, { ltr: true })}
        {input('telegramUrl', t.telegram, { ltr: true })}
        {input('whatsappNumber', t.whatsapp, { ltr: true })}
      </Card>

      <Card className="space-y-4 p-6">
        <div>
          <h2 className="font-semibold">{t.hours}</h2>
          <p className="text-xs text-muted-foreground">{t.hoursHint}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {DAYS.map((d) => (
            <FormField key={d} id={`hours-${d}`} label={DAY_LABELS[d]} error={(errors.hours?.[d] as { message?: string } | undefined)?.message}>
              <Input id={`hours-${d}`} {...register(`hours.${d}`)} />
            </FormField>
          ))}
        </div>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={save.isPending || (!!shop && !isDirty)}>
          {save.isPending ? dash.common.saving : shop ? dash.common.save : dash.seller.createStore}
        </Button>
      </div>
    </form>
  );
}

function ShopImages({ shop }: { shop: OwnShop }) {
  const qc = useQueryClient();
  const upload = (path: string) => async (file: File) => {
    await api(path, { method: 'POST', body: uploadForm(file) });
    await qc.invalidateQueries({ queryKey: ['seller'] });
  };
  return (
    <Card className="mb-6 space-y-5 p-6">
      <div className="relative aspect-[21/7] overflow-hidden rounded-card border bg-muted">
        <MediaImage src={shop.coverImage} alt={t.coverImage} sizes="(min-width:1024px) 800px, 100vw" />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative size-20 overflow-hidden rounded-full border bg-muted">
          <MediaImage src={shop.profileImage} alt={t.profileImage} sizes="80px" />
        </div>
        <ImageUploadButton label={t.profileImage} onUpload={upload('/seller/shop/profile-image')} />
        <ImageUploadButton label={t.coverImage} onUpload={upload('/seller/shop/cover-image')} />
      </div>
    </Card>
  );
}

export default function SellerStorePage() {
  const q = useOwnShop();
  if (q.isPending) return <div className="space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-96" /></div>;
  if (q.isError) return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={() => void q.refetch()} retryLabel={fa.common.retry} />;
  return (
    <>
      <PageHeader title={q.data ? t.title : t.createTitle} />
      {q.data && <ShopImages shop={q.data} />}
      <StoreForm shop={q.data} />
    </>
  );
}
