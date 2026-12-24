'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { AdminPartnersPage } from '@/components/admin/partners-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AdminPartnersPage />
    </Suspense>
  )
}
