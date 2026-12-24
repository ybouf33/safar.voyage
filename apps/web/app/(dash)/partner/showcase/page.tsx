'use client'

import { Suspense } from 'react'
import { PartnerShowcase } from '@/components/dash/modules/business'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerShowcase />
        </Suspense>
      )}
    </DashShell>
  )
}
