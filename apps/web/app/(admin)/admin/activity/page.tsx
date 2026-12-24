'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { ActivityPage } from '@/components/admin/activity-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <ActivityPage />
    </Suspense>
  )
}
