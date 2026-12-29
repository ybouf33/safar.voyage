import type { MetadataRoute } from 'next'
import { DESTINATIONS } from '@/components/landing/destinations-data'
import { SITE_ORIGIN } from '@/lib/site'

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [
    '',
    '/start',
    '/destinations',
    ...DESTINATIONS.map((dest) => `/destinations/${dest.key}`),
    '/partners',
    '/terms',
    '/privacy',
    '/cancellation',
  ]
  return paths.map((path) => ({
    url: `${SITE_ORIGIN}${path}`,
    changeFrequency: path === '' || path === '/start' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : path === '/start' ? 0.9 : 0.6,
  }))
}
