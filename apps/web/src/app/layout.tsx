import type { Metadata, Viewport } from 'next';
import { Geist, Vazirmatn } from 'next/font/google';
import { fa } from '@/constants/fa';
import { ServiceWorkerRegister } from '@/components/pwa/sw-register';
import { Providers } from '@/providers/providers';
import './globals.css';

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });
const vazirmatn = Vazirmatn({ subsets: ['arabic', 'latin'], variable: '--font-vazirmatn', display: 'swap' });

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${fa.brand} | ${fa.tagline}`, template: `%s | ${fa.brand}` },
  description: 'تنو: کشف فروشگاه‌ها و محصولات پوشاک شهر ساوه. محصولات را ببینید و مستقیم به فروشگاه مراجعه کنید.',
  applicationName: 'TENNO',
  openGraph: {
    type: 'website', locale: 'fa_IR', siteName: 'TENNO', title: `${fa.brand} | ${fa.tagline}`,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'TENNO' }],
  },
  twitter: { card: 'summary_large_image', images: ['/og.png'] },
  icons: { apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'تنو', statusBarStyle: 'black-translucent' },
  alternates: { canonical: '/' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FAFAF8' },
    { media: '(prefers-color-scheme: dark)', color: '#0A0A0A' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: next-themes sets the theme class before first paint, which prevents a light/dark flash.
    <html lang="fa" dir="rtl" className={`${geist.variable} ${vazirmatn.variable}`} suppressHydrationWarning>
      <body>
        <a
          href="#main"
          className="sr-only z-[60] rounded-button bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
        >
          {fa.common.skip}
        </a>
        <Providers>{children}</Providers>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
