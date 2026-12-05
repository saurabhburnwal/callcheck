import type { MetadataRoute } from 'next';

import { SITE_URL } from '@/lib/site';

/** Allow every crawler, including AI readers, on the public pages. The API is not for crawling. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
