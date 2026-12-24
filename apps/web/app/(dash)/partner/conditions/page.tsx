'use client'

import { Suspense } from 'react'
import { PartnerConditions } from '@/components/dash/modules/conditions'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerConditions />
        </Suspense>
      )}
    </DashShell>
  )
}
