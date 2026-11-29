import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, MapPin } from 'lucide-react';
import { JsonLd } from '@/components/common/json-ld';
import { VerifiedBadge } from '@/components/common/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { fa } from '@/constants/fa';
import { ProductGallery } from '@/features/products/gallery';
import { Variants } from '@/features/products/variants';
import { TrackView } from '@/features/analytics/track';
import { ReportDialog } from '@/features/reports/report-dialog';
import { SavedStatusProvider, SaveButton } from '@/features/saved/saved-status-provider';
import { getProduct } from '@/lib/api-server';
import { productJsonLd } from '@/lib/seo';

type Props = { params: Promise<{ slug: string; productSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const product = await getProduct(slug, productSlug);
  if (!product) return { title: fa.common.notFoundTitle, robots: { index: false } };
  const description = product.description?.slice(0, 160) ?? `${product.name} در ${product.shop.shopName} ساوه`;
  const image = product.images[0]?.imageUrl;
  return {
    title: `${product.name} | ${product.shop.shopName}`,
    description,
    alternates: { canonical: `/shops/${slug}/products/${productSlug}` },
    openGraph: { title: product.name, description, type: 'website', ...(image ? { images: [image] } : {}) },
    twitter: { card: 'summary_large_image', title: product.name, description },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug, productSlug } = await params;
  const product = await getProduct(slug, productSlug);
  if (!product) notFound();

  const { shop } = product;
  return (
    <article className="grid gap-8 lg:grid-cols-2 lg:gap-14">
      {productJsonLd(product, slug, productSlug).map((d, i) => <JsonLd key={i} data={d} />)}
      <TrackView type="PRODUCT_VIEW" shopSlug={slug} productId={product.id} />
      <ProductGallery images={product.images} name={product.name} />

      <div className="space-y-8">
        <header className="space-y-4">
          <nav aria-label="مسیر صفحه" className="text-xs text-muted-foreground">
            <Link href={`/shops/${slug}`} className="hover:text-foreground">{shop.shopName}</Link>
            <span aria-hidden="true"> / </span>
            <Link href={`/search?categorySlug=${product.category.slug}`} className="hover:text-foreground">{product.category.name}</Link>
          </nav>
          <div className="flex items-start justify-between gap-4">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight">{product.name}</h1>
            <SavedStatusProvider kind="product" ids={[product.id]}>
              <SaveButton id={product.id} className="size-11 shrink-0" />
            </SavedStatusProvider>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={product.inStock ? 'default' : 'muted'}>{product.inStock ? fa.product.inStock : fa.product.outOfStock}</Badge>
            <Badge variant="outline">{product.category.name}</Badge>
            {shop.isVerified && <VerifiedBadge />}
          </div>
        </header>

        {product.description && <p className="whitespace-pre-line text-sm leading-7 text-muted-foreground">{product.description}</p>}

        <Variants variants={product.variants} />

        {/* TENNO is a discovery platform: there is deliberately no cart, checkout or payment. */}
        <Card className="space-y-4 p-5">
          <p className="text-xs text-muted-foreground">{fa.product.soldAt}</p>
          <Link href={`/shops/${slug}`} className="group flex items-center gap-4">
            <Avatar className="size-14">
              {shop.profileImage && <AvatarImage src={shop.profileImage} alt="" />}
              <AvatarFallback>{shop.shopName.slice(0, 1)}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{shop.shopName}</p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                <span className="line-clamp-1">{shop.address}</span>
              </p>
            </div>
            <ArrowLeft className="size-5 transition-transform group-hover:-translate-x-1 motion-reduce:transform-none" aria-hidden="true" />
          </Link>
          <p className="border-t pt-4 text-xs text-muted-foreground">{fa.shop.visitNote}</p>
        </Card>
        <div className="flex justify-end"><ReportDialog targetType="PRODUCT" targetId={product.id} /></div>
      </div>
    </article>
  );
}
