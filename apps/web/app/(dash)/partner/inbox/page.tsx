'use client'

import { Suspense } from 'react'
import { PartnerInbox } from '@/components/dash/partner-inbox'
import { DashShell } from '@/components/dash/shell'

export default function PartnerInboxPage() {
  return (
    <DashShell allowed={['partner']} section="sections.inbox">
      {() => (
        <Suspense fallback={null}>
          <PartnerInbox />
        </Suspense>
      )}
    </DashShell>
  )
}
