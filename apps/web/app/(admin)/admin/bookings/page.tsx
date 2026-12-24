'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { BookingsPage } from '@/components/admin/bookings-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <BookingsPage />
    </Suspense>
  )
}
