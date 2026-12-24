'use client'

import { AdminDesk } from '@/components/admin/desk'
import { AdminShell } from '@/components/admin/shell'

export default function AdminPage() {
  return <AdminShell>{(user) => <AdminDesk user={user} />}</AdminShell>
}
