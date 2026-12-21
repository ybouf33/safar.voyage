import { Suspense } from 'react'
import { PartnerLogin } from '@/components/auth/partner-login'

export default function PartnerLoginPage() {
  return (
    <Suspense fallback={null}>
      <PartnerLogin />
    </Suspense>
  )
}
