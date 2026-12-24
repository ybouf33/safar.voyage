'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { RentalsPage } from '@/components/admin/rentals-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <RentalsPage />
    </Suspense>
  )
}
