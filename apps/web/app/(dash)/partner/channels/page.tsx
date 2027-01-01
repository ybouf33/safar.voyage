'use client'

import { Suspense } from 'react'
import { PartnerChannels } from '@/components/dash/modules/channels'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerChannels />
        </Suspense>
      )}
    </DashShell>
  )
}
