'use client'

import { AdminOverview } from '@/components/admin/overview'
import { AdminShell } from '@/components/admin/shell'

export default function AdminPage() {
  return <AdminShell>{(user) => <AdminOverview user={user} />}</AdminShell>
}
