import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { buildDestinations } from '@/components/landing/destinations-data'
import { DestinationView } from '@/components/landing/destination-page'
import { getCities } from '@/lib/cities'

/** The slug is the same key the wizard and the map use, so one city has one address. */
async function resolve(slug: string) {
  const destinations = buildDestinations(await getCities())
  const key = slug.toLowerCase()
  return {
    city: destinations.find((destination) => destination.key === key),
    others: destinations.filter((destination) => destination.key !== key),
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const { city } = await resolve(slug)
  if (!city) return { title: 'Destination not found — Safar' }
  return {
    title: `${city.name} — Safar`,
    description:
      city.description ||
      `${city.name}: what Safar plans there, and whether trips to the city are open yet.`,
  }
}

export default async function DestinationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { city, others } = await resolve(slug)
  if (!city) notFound()
  return <DestinationView city={city} others={others} />
}
