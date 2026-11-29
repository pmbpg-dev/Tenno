import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Fills its (relatively positioned) parent. Shows a neutral placeholder when there is no image. */
export function MediaImage({
  src, alt, sizes, className, priority = false,
}: { src: string | null | undefined; alt: string; sizes: string; className?: string; priority?: boolean }) {
  if (!src) {
    return (
      <div className={cn('absolute inset-0 flex items-center justify-center bg-muted text-muted-foreground', className)} role="img" aria-label={alt}>
        <ImageOff className="size-8 opacity-50" aria-hidden="true" />
      </div>
    );
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn('object-cover', className)} />;
}
