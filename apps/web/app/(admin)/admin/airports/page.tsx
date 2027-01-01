'use client'

import { Suspense } from 'react'
import { AirportsPage } from '@/components/admin/airports-page'
import { Wait } from '@/components/admin/kit'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AirportsPage />
    </Suspense>
  )
}
