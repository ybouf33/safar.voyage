'use client'

import { Suspense } from 'react'
import { PartnerSessions } from '@/components/dash/modules/sessions'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerSessions />
        </Suspense>
      )}
    </DashShell>
  )
}
