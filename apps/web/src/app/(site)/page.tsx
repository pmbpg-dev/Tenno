import Link from 'next/link';
import { ArrowLeft, Store } from 'lucide-react';
import { BannerTile } from '@/components/common/banner-tile';
import { JsonLd } from '@/components/common/json-ld';
import { MediaImage } from '@/components/common/media-image';
import { ProductGrid } from '@/components/common/product-grid';
import { SectionTitle } from '@/components/common/section-title';
import { ShopCard } from '@/components/common/shop-card';
import { EmptyState } from '@/components/common/states';
import { VerifiedBadge } from '@/components/common/verified-badge';
import { Button } from '@/components/ui/button';
import { fa } from '@/constants/fa';
import { serverApi } from '@/lib/api-server';
import { SITE_URL } from '@/lib/seo';
import type { Category, Paginated, ProductSummary, Shop } from '@/types/api';
import type { PublicBanner, PublicCollection } from '@/types/dashboard';

export default async function HomePage() {
  const [shops, products, categories, banners, collections] = await Promise.all([
    serverApi<Paginated<Shop>>('/shops', { limit: 7 }),
    serverApi<Paginated<ProductSummary>>('/products', { limit: 10 }),
    serverApi<Category[]>('/categories'),
    serverApi<PublicBanner[]>('/banners'),
    serverApi<PublicCollection[]>('/collections'),
  ]);

  const shopList = shops?.data ?? [];
  // The API already ranks premium first, then featured, then newest, so the first store is the spotlight.
  const spotlight = shopList[0];
  const others = shopList.slice(1, 4);
  const productList = products?.data ?? [];
  const categoryList = (categories ?? []).slice(0, 4);
  const bannerList = (banners ?? []).filter((b) => b.type !== 'FEATURED_COLLECTION').slice(0, 3);
  // Admin-curated collections lead the discovery tiles; plain categories are the fallback until some exist.
  const tiles = (collections ?? []).length > 0
    ? (collections ?? []).slice(0, 4).map((c) => ({ key: c.slug, title: c.title, image: c.imageUrl, href: c.category ? `/search?categorySlug=${c.category.slug}` : '/search' }))
    : categoryList.map((c) => ({ key: c.id, title: c.name, image: null as string | null, href: `/search?categorySlug=${c.slug}` }));

  return (
    <div className="space-y-14">
      <JsonLd data={{
        '@context': 'https://schema.org', '@type': 'WebSite', name: 'TENNO', url: SITE_URL, inLanguage: 'fa',
        potentialAction: { '@type': 'SearchAction', target: `${SITE_URL}/search?q={search_term_string}`, 'query-input': 'required name=search_term_string' },
      }} />
      {/* Bento grid: unequal blocks with a clear hierarchy. Phones stack, tablets use 6 columns, desktops 12. */}
      <section aria-label="کشف" className="grid gap-4 md:grid-cols-6 lg:grid-cols-12">
        <div className="flex flex-col justify-between gap-10 rounded-card border bg-card p-6 sm:p-10 md:col-span-6 lg:col-span-8 lg:row-span-2 lg:min-h-[26rem]">
          <div className="space-y-4">
            <p className="text-xs font-medium tracking-widest text-muted-foreground">{fa.tagline}</p>
            <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{fa.home.heroTitle}</h1>
            <p className="max-w-lg text-sm text-muted-foreground">{fa.home.heroText}</p>
          </div>
          <div className="space-y-4">
            {/* Plain GET form: works without JavaScript */}
            <form action="/search" role="search" className="flex gap-2">
              <input
                name="q" type="search" minLength={2} maxLength={60} placeholder={fa.home.searchPlaceholder}
                aria-label={fa.search.title}
                className="h-12 min-w-0 flex-1 rounded-input border bg-background px-4 text-sm placeholder:text-muted-foreground focus-visible:border-foreground"
              />
              <Button type="submit" size="lg" className="shrink-0">{fa.nav.search}</Button>
            </form>
            {categoryList.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {categoryList.map((c) => (
                  <li key={c.id}>
                    <Link href={`/search?categorySlug=${c.slug}`} className="inline-flex rounded-full border px-3.5 py-1.5 text-xs transition-colors hover:bg-muted">
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="md:col-span-6 lg:col-span-4 lg:row-span-2">
          {spotlight ? (
            <Link href={`/shops/${spotlight.slug}`} className="group relative block h-72 overflow-hidden rounded-card border bg-muted lg:h-full">
              <MediaImage src={spotlight.coverImage ?? spotlight.profileImage} alt={spotlight.shopName} priority sizes="(min-width:1024px) 33vw, 100vw"
                className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 space-y-1 p-5 text-white">
                <p className="text-xs opacity-80">{fa.home.featuredStore}</p>
                <h2 className="text-xl font-semibold">{spotlight.shopName}</h2>
                {spotlight.isVerified && <VerifiedBadge className="text-white/85" />}
              </div>
            </Link>
          ) : (
            <EmptyState icon={Store} title={fa.home.featuredStore} text={fa.shop.noProducts} className="h-full justify-center" />
          )}
        </div>

        {tiles.map((c) => (
          <Link
            key={c.key}
            href={c.href}
            className="group relative flex min-h-32 items-end justify-between overflow-hidden rounded-card border bg-card p-5 transition-colors hover:bg-muted md:col-span-3 lg:col-span-3"
          >
            {c.image && (
              <>
                <MediaImage src={c.image} alt="" sizes="(min-width:1024px) 25vw, 50vw" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-black/10" />
              </>
            )}
            <span className={`relative text-xl font-semibold ${c.image ? 'text-white' : ''}`}>{c.title}</span>
            <ArrowLeft className={`relative size-5 transition-transform group-hover:-translate-x-1 motion-reduce:transform-none ${c.image ? 'text-white' : ''}`} aria-hidden="true" />
          </Link>
        ))}
      </section>

      {bannerList.length > 0 && (
        <section aria-label="پیشنهادها" className="grid gap-4 md:grid-cols-3">
          {bannerList.map((b, i) => <BannerTile key={b.id} banner={b} priority={i === 0} className={i === 0 && bannerList.length > 1 ? 'md:col-span-2' : ''} />)}
        </section>
      )}

      <section aria-labelledby="newest">
        <div id="newest"><SectionTitle title={fa.home.newest} href="/search?sort=newest" /></div>
        {productList.length > 0 ? (
          <ProductGrid products={productList} priorityCount={4} />
        ) : (
          <EmptyState title={fa.search.emptyTitle} text={fa.shop.noProducts} />
        )}
      </section>

      {others.length > 0 && (
        <section aria-labelledby="stores">
          <div id="stores"><SectionTitle title={fa.home.stores} href="/search?type=shops" /></div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {others.map((s) => <ShopCard key={s.id} shop={s} />)}
          </div>
        </section>
      )}

      <section className="rounded-card bg-primary p-8 text-primary-foreground sm:p-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold">{fa.home.sellerTitle}</h2>
            <p className="text-sm opacity-80">{fa.home.sellerText}</p>
          </div>
          <Button asChild variant="secondary" size="lg" className="bg-background text-foreground hover:bg-background/90">
            <Link href="/register?as=seller">{fa.home.sellerCta}</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
