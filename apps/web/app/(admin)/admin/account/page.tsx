'use client'

import { AdminShell } from '@/components/admin/shell'
import { AccountPage } from '@/components/dash/account-page'

export default function Page() {
  return <AdminShell>{() => <AccountPage />}</AdminShell>
}
