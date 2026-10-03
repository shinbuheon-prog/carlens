import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/public/labels';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/admin', '/api/', '/preview', '/login', '/auth'] }],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
