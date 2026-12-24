'use client'

import { Suspense } from 'react'
import { PartnerTariff } from '@/components/dash/modules/tariff'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="sections.services">
      {() => (
        <Suspense fallback={null}>
          <PartnerTariff />
        </Suspense>
      )}
    </DashShell>
  )
}
