'use client'

import { PartnerCalendar } from '@/components/dash/partner-calendar'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="nav.account">
      {() => <PartnerCalendar />}
    </DashShell>
  )
}
