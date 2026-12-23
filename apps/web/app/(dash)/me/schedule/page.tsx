import { Suspense } from 'react'
import { MeSchedule } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeSchedule />
    </Suspense>
  )
}
