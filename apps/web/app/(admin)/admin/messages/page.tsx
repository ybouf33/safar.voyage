'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { MessagesPage } from '@/components/admin/messages-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <MessagesPage />
    </Suspense>
  )
}
