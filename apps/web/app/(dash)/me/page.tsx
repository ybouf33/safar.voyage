import { Suspense } from 'react'
import { MeHome } from '@/components/dash/me/home'

export default function Page() {
  return (
    <Suspense>
      <MeHome />
    </Suspense>
  )
}
