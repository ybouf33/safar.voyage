import type { Metadata } from 'next'
import { NotFoundView } from '@/components/landing/not-found-page'

export const metadata: Metadata = { title: 'Page not found — Safar' }

/**
 * The site's 404. Without this file Next serves its own bare "404 | This page could not be
 * found." page: no header, no links, and the marketing title left in the tab.
 */
export default function NotFound() {
  return <NotFoundView />
}
