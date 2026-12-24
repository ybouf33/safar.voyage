'use client'

import { Suspense } from 'react'
import { Wait } from '@/components/admin/kit'
import { AdminShell } from '@/components/admin/shell'
import { AdminUsersPage } from '@/components/admin/users-page'

export default function Page() {
  return (
    <Suspense fallback={<Wait />}>
      <AdminShell>{(user) => <AdminUsersPage me={user.id} />}</AdminShell>
    </Suspense>
  )
}
