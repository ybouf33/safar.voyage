import { PlanTimelinePage } from '@/components/landing/plan-timeline-page'

export default async function PlanPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PlanTimelinePage id={id} />
}
