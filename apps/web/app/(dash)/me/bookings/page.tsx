import { Suspense } from 'react'
import { MeBookings } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeBookings />
    </Suspense>
  )
}
