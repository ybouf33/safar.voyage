'use client'

import { AdminInterestsPage } from '@/components/admin/interests-page'
import { AdminShell } from '@/components/admin/shell'

export default function AdminInterestsRoute() {
  return <AdminShell>{() => <AdminInterestsPage />}</AdminShell>
}
