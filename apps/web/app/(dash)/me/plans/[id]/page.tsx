'use client'

import { useParams } from 'next/navigation'
import { PlanDetail } from '@/components/dash/plan-detail'
import { DashShell } from '@/components/dash/shell'

export default function MePlanPage() {
  const params = useParams<{ id: string }>()
  return (
    <DashShell allowed={['traveller']} section="sections.plan">
      {() => <PlanDetail planId={params.id} />}
    </DashShell>
  )
}
