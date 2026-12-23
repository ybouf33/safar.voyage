'use client'

import { Suspense } from 'react'
import { PartnerCalendar } from '@/components/dash/partner-calendar'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="nav.account">
      {() => (
        <Suspense fallback={null}>
          <PartnerCalendar />
        </Suspense>
      )}
    </DashShell>
  )
}
