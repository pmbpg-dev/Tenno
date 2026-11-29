import Link from 'next/link';
import { MediaImage } from './media-image';
import { cn } from '@/lib/utils';
import type { PublicBanner } from '@/types/dashboard';

/**
 * Admin-managed banner. The API only stores internal paths or https links (never javascript: or protocol-relative URLs),
 * so a link is rendered as-is: internal ones with Next's Link, external ones in a new tab.
 */
export function BannerTile({ banner, className, priority = false }: { banner: PublicBanner; className?: string; priority?: boolean }) {
  const inner = (
    <>
      <MediaImage src={banner.imageUrl} alt="" priority={priority} sizes="(min-width:1024px) 50vw, 100vw" className="transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transform-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 space-y-1 p-5 text-white">
        <h2 className="text-xl font-semibold">{banner.title}</h2>
        {banner.description && <p className="line-clamp-2 text-sm opacity-85">{banner.description}</p>}
        {banner.ctaLabel && banner.linkUrl && <span className="mt-2 inline-flex rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black">{banner.ctaLabel}</span>}
      </div>
    </>
  );
  const cls = cn('group relative block min-h-52 overflow-hidden rounded-card border bg-muted', className);
  if (!banner.linkUrl) return <div className={cls}>{inner}</div>;
  return banner.linkUrl.startsWith('/')
    ? <Link href={banner.linkUrl} className={cls}>{inner}</Link>
    : <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>;
}
