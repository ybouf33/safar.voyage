import { Suspense } from 'react'
import { MeMessages } from '@/components/dash/me/pages'

export default function Page() {
  return (
    <Suspense>
      <MeMessages />
    </Suspense>
  )
}
