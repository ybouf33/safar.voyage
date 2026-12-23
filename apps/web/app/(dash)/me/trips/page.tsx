import { Suspense } from 'react'
import { MeTrips } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeTrips />
    </Suspense>
  )
}
