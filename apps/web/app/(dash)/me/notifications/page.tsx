import { Suspense } from 'react'
import { MeNotifications } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeNotifications />
    </Suspense>
  )
}
