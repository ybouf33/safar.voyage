'use client'

import { AdminShell } from '@/components/admin/shell'
import { AdminUsersPage } from '@/components/admin/users-page'

export default function Page() {
  return <AdminShell>{() => <AdminUsersPage />}</AdminShell>
}
