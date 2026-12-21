'use client'

import { AdminCitiesPage } from '@/components/admin/cities-page'
import { AdminShell } from '@/components/admin/shell'

export default function AdminCitiesRoute() {
  return <AdminShell>{() => <AdminCitiesPage />}</AdminShell>
}
