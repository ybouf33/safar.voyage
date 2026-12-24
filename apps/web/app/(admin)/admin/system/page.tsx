'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { SystemPage } from '@/components/admin/system-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <SystemPage />
    </Suspense>
  )
}
