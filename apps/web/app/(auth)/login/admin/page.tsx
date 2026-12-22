import type { Metadata } from 'next'
import { Suspense } from 'react'

import { AdminLogin } from '@/components/auth/admin-login'

// Staff and partner sign-in are not advertised: keep them out of search (finding 51).
export const metadata: Metadata = { robots: { index: false, follow: false } }

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLogin />
    </Suspense>
  )
}
