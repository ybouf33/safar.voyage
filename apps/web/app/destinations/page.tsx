import type { Metadata } from 'next'
import { buildDestinations } from '@/components/landing/destinations-data'
import { DestinationsIndex } from '@/components/landing/destination-page'
import { getCities } from '@/lib/cities'

export const metadata: Metadata = {
  title: 'Destinations — Safar',
  description:
    'Every city Safar knows, which ones we run trips to today, and which ones we are still signing partners in.',
}

export default async function DestinationsPage() {
  return <DestinationsIndex cities={buildDestinations(await getCities())} />
}
