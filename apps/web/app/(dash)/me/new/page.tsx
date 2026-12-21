'use client'

import { DashShell } from '@/components/dash/shell'
import { DashTripPlanner } from '@/components/dash/trip-planner'

export default function MeNewTripPage() {
  return (
    <DashShell allowed={['traveller']} section="nav.newTrip">
      {() => <DashTripPlanner />}
    </DashShell>
  )
}
