import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    // Private/account pages carry noindex metadata. Allow crawlers to read
    // that directive rather than blocking them before they can see it.
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/'] }],
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/news-sitemap.xml`, `${SITE_URL}/feed.xml`],
  };
}
