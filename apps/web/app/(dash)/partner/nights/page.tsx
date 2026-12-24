'use client'

import { Suspense } from 'react'
import { PartnerNights } from '@/components/dash/modules/nights'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerNights />
        </Suspense>
      )}
    </DashShell>
  )
}
