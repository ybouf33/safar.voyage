'use client'

import { PartnerProfile } from '@/components/dash/partner-profile'
import { DashShell } from '@/components/dash/shell'

export default function PartnerProfilePage() {
  return (
    <DashShell allowed={['partner']} section="sections.profile">
      {() => <PartnerProfile />}
    </DashShell>
  )
}
