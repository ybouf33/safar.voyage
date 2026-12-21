import { Suspense } from 'react'
import { TravellerLogin } from '@/components/auth/traveller-login'

export default function TravellerLoginPage() {
  return (
    <Suspense fallback={null}>
      <TravellerLogin />
    </Suspense>
  )
}
