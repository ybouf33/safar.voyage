import type { Metadata } from 'next'
import { Suspense } from 'react'

import { PartnerLogin } from '@/components/auth/partner-login'

// Staff and partner sign-in are not advertised: keep them out of search (finding 51).
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function PartnerLoginPage() {
  return (
    <Suspense fallback={null}>
      <PartnerLogin />
    </Suspense>
  )
}
