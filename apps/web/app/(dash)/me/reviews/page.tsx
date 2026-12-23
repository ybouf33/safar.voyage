import { Suspense } from 'react'
import { MeReviews } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeReviews />
    </Suspense>
  )
}
