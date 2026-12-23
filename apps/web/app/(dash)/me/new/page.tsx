import { Suspense } from 'react'
import { MePlanner } from '@/components/dash/me/planner'

export default function Page() {
  return (
    <Suspense>
      <MePlanner />
    </Suspense>
  )
}
