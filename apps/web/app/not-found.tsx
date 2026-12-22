import { NotFoundView } from '@/components/landing/not-found-page'

/**
 * The site's 404. Without this file Next serves its own bare "404 | This page could not be
 * found." page: no header, no links, and the marketing title left in the tab.
 */
export default function NotFound() {
  return <NotFoundView />
}
