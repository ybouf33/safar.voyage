'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { AdminReviewsPage } from '@/components/admin/reviews-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AdminReviewsPage />
    </Suspense>
  )
}
