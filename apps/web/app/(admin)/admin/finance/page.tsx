'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { FinancePage } from '@/components/admin/finance-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <FinancePage />
    </Suspense>
  )
}
