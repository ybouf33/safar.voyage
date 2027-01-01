import type { MetadataRoute } from 'next'
import { SITE_ORIGIN } from '@/lib/site'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Private plan links, accounts and staff areas are not for search engines.
      disallow: ['/plan/', '/status/', '/me/', '/partner/', '/admin/', '/login/', '/register/', '/forgot', '/reset/', '/invite/', '/answer/'],
    },
    sitemap: `${SITE_ORIGIN}/sitemap.xml`,
  }
}
