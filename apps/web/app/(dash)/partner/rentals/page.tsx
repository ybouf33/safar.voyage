'use client'

import { Suspense } from 'react'
import { PartnerRentals } from '@/components/dash/modules/rentals'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerRentals />
        </Suspense>
      )}
    </DashShell>
  )
}
