import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Clock, MapPin } from 'lucide-react';
import { JsonLd } from '@/components/common/json-ld';
import { MediaImage } from '@/components/common/media-image';
import { Pagination } from '@/components/common/pagination';
import { ProductGrid } from '@/components/common/product-grid';
import { SectionTitle } from '@/components/common/section-title';
import { EmptyState } from '@/components/common/states';
import { VerifiedBadge } from '@/components/common/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { fa } from '@/constants/fa';
import { TrackedAnchor, TrackView } from '@/features/analytics/track';
import { ReportDialog } from '@/features/reports/report-dialog';
import { SavedStatusProvider, SaveButton } from '@/features/saved/saved-status-provider';
import { ContactActions } from '@/features/shops/contact-actions';
import { StoreMapLazy } from '@/features/shops/store-map-lazy';
import { getShop, serverApi } from '@/lib/api-server';
import { osmLink, toFa, workingHoursRows } from '@/lib/links';
import { shopJsonLd } from '@/lib/seo';
import type { Paginated, ProductSummary } from '@/types/api';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const shop = await getShop(slug);
  if (!shop) return { title: fa.common.notFoundTitle, robots: { index: false } };
  const description = shop.description?.slice(0, 160) ?? `${shop.shopName} در ساوه: ${shop.address}`;
  return {
    title: shop.shopName,
    description,
    alternates: { canonical: `/shops/${shop.slug}` },
    openGraph: { title: shop.shopName, description, type: 'website', ...(shop.coverImage ? { images: [shop.coverImage] } : {}) },
    twitter: { card: 'summary_large_image', title: shop.shopName, description },
  };
}

export default async function ShopPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);

  const [shop, products] = await Promise.all([
    getShop(slug),
    serverApi<Paginated<ProductSummary>>(`/shops/${encodeURIComponent(slug)}/products`, { page, limit: 20 }),
  ]);
  if (!shop) notFound(); // hidden, expired, suspended and missing stores are indistinguishable by design

  const hours = workingHoursRows(shop.workingHours);
  const hasMap = shop.latitude !== null && shop.longitude !== null;

  return (
    <div className="space-y-10">
      <JsonLd data={shopJsonLd(shop)} />
      <TrackView type="STORE_VIEW" shopSlug={shop.slug} />
      <section>
        <div className="relative aspect-[16/9] overflow-hidden rounded-card border bg-muted md:aspect-[21/7]">
          <MediaImage src={shop.coverImage} alt="" priority sizes="(min-width:1280px) 1200px, 100vw" />
        </div>
        <div className="flex items-end justify-between gap-4 px-2 sm:px-6">
          <div className="-mt-10 flex items-end gap-4">
            <Avatar className="size-20 border-4 border-background sm:size-24">
              {shop.profileImage && <AvatarImage src={shop.profileImage} alt="" />}
              <AvatarFallback className="text-2xl">{shop.shopName.slice(0, 1)}</AvatarFallback>
            </Avatar>
            <div className="pb-1">
              <h1 className="text-2xl font-semibold tracking-tight">{shop.shopName}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {shop.isVerified && <VerifiedBadge />}
                {shop.storeType === 'PREMIUM' && <Badge variant="default">{fa.shop.premium}</Badge>}
                {shop.storeType === 'FEATURED' && <Badge>{fa.shop.featured}</Badge>}
              </div>
            </div>
          </div>
          <div className="mb-1 flex items-center gap-1">
            <ReportDialog targetType="SHOP" targetId={shop.id} />
            <SavedStatusProvider kind="shop" ids={[shop.id]}>
              <SaveButton id={shop.id} className="size-11" />
            </SavedStatusProvider>
          </div>
        </div>
        {shop.description && <p className="mt-5 max-w-2xl px-2 text-sm leading-7 text-muted-foreground sm:px-6">{shop.description}</p>}
      </section>

      <section className="grid gap-4 lg:grid-cols-12" aria-label="اطلاعات فروشگاه">
        <Card className="space-y-5 p-6 lg:col-span-5">
          <div>
            <h2 className="mb-2 flex items-center gap-2 text-base font-semibold"><MapPin className="size-4" aria-hidden="true" />{fa.shop.address}</h2>
            <p className="text-sm text-muted-foreground">{shop.address}</p>
          </div>
          {hours.length > 0 && (
            <div>
              <h2 className="mb-2 flex items-center gap-2 text-base font-semibold"><Clock className="size-4" aria-hidden="true" />{fa.shop.hours}</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
                {hours.map((h) => (
                  <div key={h.day} className="contents">
                    <dt className="text-muted-foreground">{h.label}</dt>
                    <dd dir="auto">{h.value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          <div>
            <h2 className="mb-3 text-base font-semibold">{fa.shop.contact}</h2>
            <ContactActions shop={shop} />
          </div>
        </Card>

        <div className="space-y-3 lg:col-span-7">
          {hasMap ? (
            <>
              <StoreMapLazy lat={shop.latitude as number} lng={shop.longitude as number} label={`${fa.shop.map} ${shop.shopName}`} />
              <TrackedAnchor event="MAP_CLICK" shopSlug={shop.slug} href={osmLink(shop.latitude as number, shop.longitude as number)} target="_blank" rel="noopener noreferrer"
                className="inline-block text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground">
                {fa.shop.openOsm}
              </TrackedAnchor>
            </>
          ) : (
            <Card className="flex h-full min-h-40 items-center justify-center p-6 text-sm text-muted-foreground">{fa.shop.visitNote}</Card>
          )}
        </div>
      </section>

      <section aria-labelledby="shop-products">
        <div id="shop-products"><SectionTitle title={fa.shop.products} /></div>
        {products && products.data.length > 0 ? (
          <>
            <ProductGrid products={products.data} />
            <Pagination page={products.page} totalPages={products.totalPages} hrefFor={(p) => (p > 1 ? `/shops/${shop.slug}?page=${p}` : `/shops/${shop.slug}`)} />
            <p className="mt-8 text-center text-xs text-muted-foreground">{fa.shop.visitNote} ({toFa(products.total)} محصول)</p>
          </>
        ) : (
          <EmptyState title={fa.shop.noProducts} text={fa.shop.visitNote} />
        )}
      </section>
    </div>
  );
}
