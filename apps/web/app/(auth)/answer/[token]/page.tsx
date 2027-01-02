import type { Metadata } from 'next'
import { AnswerPage } from '@/components/dash/pro/answer-page'

// The address is the key: it is not for search engines, nor for the sites he opens from here.
export const metadata: Metadata = { title: 'Booking request — Safar', description: 'Confirm, decline or change a booking request.', robots: { index: false, follow: false }, referrer: 'no-referrer' }

export default async function AnswerRequestPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ do?: string | string[] }> }) {
  const { token } = await params
  const { do: what } = await searchParams
  return <AnswerPage token={decodeURIComponent(token)} change={what === 'change'} cancel={what === 'cancel'} now={what === 'confirm' ? 'accept' : what === 'decline' ? 'decline' : undefined} />
}
