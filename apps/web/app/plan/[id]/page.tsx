import type { Metadata } from 'next'
import { PlanTimelinePage } from '@/components/landing/plan-timeline-page'

// The plan link is a private trip page: the title and description stay generic so a
// shared browser tab, a bookmark or a link preview never carries the traveller's
// name, city, dates or contact details.
export const metadata: Metadata = {
  title: 'Your trip plan — Safar',
  description:
    'The day-by-day plan for one Safar trip, with each item, its partner price and whether the partner has confirmed it.',
}

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PlanTimelinePage id={id} />
}
