'use client'

import { Suspense } from 'react'
import { PartnerServices } from '@/components/dash/partner-services'
import { DashShell } from '@/components/dash/shell'

export default function PartnerServicesPage() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerServices />
        </Suspense>
      )}
    </DashShell>
  )
}
