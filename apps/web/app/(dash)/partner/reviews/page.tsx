'use client'

import { ReviewsPage } from '@/components/dash/trip-care'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['partner']} section="nav.account">
      {() => <ReviewsPage as="partner" />}
    </DashShell>
  )
}
