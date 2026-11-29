import type { MetadataRoute } from 'next';

/** Web app manifest: makes TENNO installable ("Add to Home screen") with a standalone, right-to-left Persian UI. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'تنو | کشف مد و پوشاک ساوه',
    short_name: 'تنو',
    description: 'کشف فروشگاه‌ها و محصولات پوشاک شهر ساوه',
    id: '/',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    dir: 'rtl',
    lang: 'fa',
    background_color: '#FAFAF8', // shown on the splash screen while the app starts
    theme_color: '#000000',
    categories: ['shopping', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'جستجو', short_name: 'جستجو', url: '/search' },
      { name: 'ذخیره‌ها', short_name: 'ذخیره‌ها', url: '/saved' },
    ],
  };
}
