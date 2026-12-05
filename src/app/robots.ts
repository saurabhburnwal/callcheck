import type { MetadataRoute } from 'next';

export const SITE_URL = 'https://callcheck-543269756387.asia-south1.run.app';

/** Allow every crawler, including AI readers, on the public pages. The API is not for crawling. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
