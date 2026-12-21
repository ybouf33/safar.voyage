'use client'

import { PartnerHome } from '@/components/dash/partner-home'
import { DashShell } from '@/components/dash/shell'

export default function PartnerPage() {
  return (
    <DashShell allowed={['partner']} section="sections.overview">
      {(user) => <PartnerHome user={user} />}
    </DashShell>
  )
}
