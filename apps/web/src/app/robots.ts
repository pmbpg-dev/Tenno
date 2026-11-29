import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/** Public discovery pages are indexable; accounts, dashboards and the API are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/seller', '/admin', '/profile', '/saved', '/login', '/register'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
