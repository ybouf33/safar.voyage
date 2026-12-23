'use client'

import { PartnerReviews } from '@/components/dash/partner-reviews'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="nav.account">
      {() => <PartnerReviews />}
    </DashShell>
  )
}
