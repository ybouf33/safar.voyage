import type { Metadata } from 'next'
import { PartnersLanding } from '@/components/landing/partners-page/partners-landing'

export const metadata: Metadata = {
  title: 'Safar for partners — riads, drivers, car rental and activities in Morocco',
  description: 'Receive travellers’ requests on WhatsApp, at your own price, with no listing fee. Safar takes a commission only on confirmed bookings. Apply as a stay, a driver, a rental agency, an activity or a private chef.',
}

export default function PartnersPage() {
  return <PartnersLanding />
}
