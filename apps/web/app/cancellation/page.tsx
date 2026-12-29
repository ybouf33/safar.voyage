import type { Metadata } from 'next'
import { LegalPage } from '@/components/landing/legal-page'

export const metadata: Metadata = {
  title: 'Cancellation — Safar',
  description: 'Nothing is booked until a partner confirms it, so cancelling while a plan is being confirmed costs nothing.',
}

export default function CancellationPage() {
  return <LegalPage kind="cancellation" />
}
