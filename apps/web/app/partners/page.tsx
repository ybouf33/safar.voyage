import type { Metadata } from 'next'
import type { HeroSlideDto } from '@safar/shared'
import { PartnersLanding } from '@/components/landing/partners-page/partners-landing'

export const metadata: Metadata = {
  title: 'Safar for partners — riads, drivers, car rental and activities in Morocco',
  description: 'Receive travellers’ requests on WhatsApp, at your own price, with no listing fee and no commission. Apply as a stay, a driver, a rental agency or an activity.',
}

const API_BASE = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')

/** The photo behind the first screen is one of the hero slides kept in the admin. */
async function getPhoto(): Promise<{ src: string; focus: string } | null> {
  try {
    const response = await fetch(`${API_BASE}/v1/catalog/hero-slides`, { cache: 'no-store' })
    if (!response.ok) return null
    const slides = (await response.json()) as HeroSlideDto[]
    if (!Array.isArray(slides)) return null
    const slide = slides.find((one) => /ouarzazate/i.test(one.title)) ?? slides[0]
    return slide?.backdropUrl ? { src: slide.backdropUrl, focus: `${slide.cardFocusX}% 50%` } : null
  } catch {
    return null
  }
}

export default async function PartnersPage() {
  return <PartnersLanding photo={await getPhoto()} />
}
