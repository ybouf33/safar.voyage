'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { AdminPlansPage } from '@/components/admin/plans-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AdminPlansPage />
    </Suspense>
  )
}
