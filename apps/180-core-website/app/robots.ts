import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/urls';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/pay', '/identity', '/security', '/contact'],
        disallow: ['/api/', '/dashboard/', '/admin/'],
      },
      {
        userAgent: ['OAI-SearchBot', 'ChatGPT-User', 'PerplexityBot', 'Claude-SearchBot'],
        allow: ['/', '/pay', '/identity', '/security', '/contact', '/llms.txt'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
