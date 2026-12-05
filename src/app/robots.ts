import type { MetadataRoute } from 'next';
import { resolvePublicSiteUrl } from '@/lib/site-url';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolvePublicSiteUrl();
  return {
    rules: {
      userAgent: '*',
      allow: [
        '/',
        '/fitur',
        '/panduan',
        '/tentang',
        '/favicon.ico',
        '/favicon-48x48.png',
        '/favicon-96x96.png',
        '/icon-192.png',
        '/icon-512.png',
        '/og-image.png',
      ],
      disallow: ['/api/', '/admin'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
