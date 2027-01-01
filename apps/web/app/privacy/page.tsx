import type { Metadata } from 'next'
import { LegalPage } from '@/components/landing/legal-page'

export const metadata: Metadata = {
  title: 'Privacy — Safar',
  description: 'What Safar collects to plan your trip, which partners see it, and how to ask for your data or its deletion.',
}

export default function PrivacyPage() {
  return <LegalPage kind="privacy" />
}
