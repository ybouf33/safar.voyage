import type { Metadata } from 'next'
import { LegalPage } from '@/components/landing/legal-page'

export const metadata: Metadata = {
  title: 'Terms of use — Safar',
  description: 'How Safar plans a trip, what is confirmed, and what you pay: partner prices, no fee added, nothing booked until the partner confirms.',
}

export default function TermsPage() {
  return <LegalPage kind="terms" />
}
