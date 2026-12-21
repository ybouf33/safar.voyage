import { Suspense } from 'react'
import { AdminLogin } from '@/components/auth/admin-login'

export default function AdminLoginPage() {
  return (
    <Suspense fallback={null}>
      <AdminLogin />
    </Suspense>
  )
}
