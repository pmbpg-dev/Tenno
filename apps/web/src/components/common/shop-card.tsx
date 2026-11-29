import Link from 'next/link';
import { MapPin } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { SavedStatusProvider, SaveButton } from '@/features/saved/saved-status-provider';
import { fa } from '@/constants/fa';
import type { Shop } from '@/types/api';
import { MediaImage } from './media-image';
import { VerifiedBadge } from './verified-badge';

export function ShopCard({ shop }: { shop: Shop }) {
  return (
    <article className="group relative overflow-hidden rounded-card border bg-card transition-transform duration-200 hover:scale-[1.02] motion-reduce:transform-none">
      <Link href={`/shops/${shop.slug}`} className="block">
        <div className="relative aspect-[16/9] bg-muted">
          <MediaImage src={shop.coverImage} alt={shop.shopName} sizes="(min-width:1024px) 33vw, (min-width:768px) 50vw, 100vw" />
        </div>
        <div className="relative px-4 pb-4 pt-8">
          <Avatar className="absolute -top-6 start-4 size-12 border-2 border-card">
            {shop.profileImage && <AvatarImage src={shop.profileImage} alt="" />}
            <AvatarFallback>{shop.shopName.slice(0, 1)}</AvatarFallback>
          </Avatar>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-semibold">{shop.shopName}</h3>
            {shop.storeType === 'PREMIUM' && <Badge variant="default">{fa.shop.premium}</Badge>}
            {shop.storeType === 'FEATURED' && <Badge>{fa.shop.featured}</Badge>}
          </div>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="line-clamp-1">{shop.address}</span>
          </p>
          {shop.isVerified && <VerifiedBadge className="mt-2 text-muted-foreground" />}
        </div>
      </Link>
      <SavedStatusProvider kind="shop" ids={[shop.id]}>
        <SaveButton id={shop.id} className="absolute end-3 top-3" />
      </SavedStatusProvider>
    </article>
  );
}
