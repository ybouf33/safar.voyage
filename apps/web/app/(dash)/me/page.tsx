'use client'

import { DashShell } from '@/components/dash/shell'
import { TravellerHome } from '@/components/dash/traveller-home'

export default function MePage() {
  return (
    <DashShell allowed={['traveller']} section="sections.trips">
      {(user) => <TravellerHome user={user} />}
    </DashShell>
  )
}
