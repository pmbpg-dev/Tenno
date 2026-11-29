'use client';
import { A11y, Keyboard, Pagination } from 'swiper/modules';
import { Swiper, SwiperSlide } from 'swiper/react';
import { MediaImage } from '@/components/common/media-image';
import { fa } from '@/constants/fa';

/** Touch-swipe gallery (RTL aware). The first image is loaded eagerly because it is the largest content on the page. */
export function ProductGallery({ images, name }: { images: { imageUrl: string }[]; name: string }) {
  if (images.length === 0) {
    return (
      <div className="relative aspect-[4/5] overflow-hidden rounded-card border bg-muted">
        <MediaImage src={null} alt={fa.product.noImage} sizes="50vw" />
      </div>
    );
  }
  return (
    <Swiper
      dir="rtl"
      modules={[A11y, Keyboard, Pagination]}
      keyboard
      pagination={{ clickable: true }}
      slidesPerView={1}
      className="aspect-[4/5] w-full overflow-hidden rounded-card border bg-muted"
    >
      {images.map((img, i) => (
        <SwiperSlide key={img.imageUrl}>
          <div className="relative size-full">
            <MediaImage src={img.imageUrl} alt={`${name} (${i + 1}/${images.length})`} priority={i === 0} sizes="(min-width:1024px) 50vw, 100vw" />
          </div>
        </SwiperSlide>
      ))}
    </Swiper>
  );
}
