import { Instagram, MapPin, MessageCircle, Phone, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fa } from '@/constants/fa';
import { TrackedAnchor } from '@/features/analytics/track';
import { geoLink, telLink, whatsappLink } from '@/lib/links';
import type { Shop } from '@/types/api';

/** Plain links (they work without JavaScript); clicks are also counted anonymously for the seller's dashboard. */
export function ContactActions({ shop }: { shop: Shop }) {
  const hasMap = shop.latitude !== null && shop.longitude !== null;
  const ext = { target: '_blank', rel: 'noopener noreferrer' } as const;
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <Button asChild>
        <TrackedAnchor event="PHONE_CLICK" shopSlug={shop.slug} href={telLink(shop.phone)}><Phone aria-hidden="true" />{fa.shop.call}</TrackedAnchor>
      </Button>
      {hasMap && (
        <Button asChild variant="outline">
          <TrackedAnchor event="MAP_CLICK" shopSlug={shop.slug} href={geoLink(shop.latitude as number, shop.longitude as number)}><MapPin aria-hidden="true" />{fa.shop.map}</TrackedAnchor>
        </Button>
      )}
      {shop.whatsappNumber && (
        <Button asChild variant="outline">
          <TrackedAnchor event="WHATSAPP_CLICK" shopSlug={shop.slug} href={whatsappLink(shop.whatsappNumber)} {...ext}><MessageCircle aria-hidden="true" />{fa.shop.whatsapp}</TrackedAnchor>
        </Button>
      )}
      {shop.instagramUrl && (
        <Button asChild variant="outline">
          <TrackedAnchor event="INSTAGRAM_CLICK" shopSlug={shop.slug} href={shop.instagramUrl} {...ext}><Instagram aria-hidden="true" />{fa.shop.instagram}</TrackedAnchor>
        </Button>
      )}
      {shop.telegramUrl && (
        <Button asChild variant="outline">
          <TrackedAnchor event="TELEGRAM_CLICK" shopSlug={shop.slug} href={shop.telegramUrl} {...ext}><Send aria-hidden="true" />{fa.shop.telegram}</TrackedAnchor>
        </Button>
      )}
    </div>
  );
}
