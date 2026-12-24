'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { AdminCataloguePage } from '@/components/admin/catalogue-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AdminCataloguePage />
    </Suspense>
  )
}
