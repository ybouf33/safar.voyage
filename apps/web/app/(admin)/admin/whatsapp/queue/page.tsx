'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { QueuePage } from '@/components/admin/queue-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <QueuePage />
    </Suspense>
  )
}
