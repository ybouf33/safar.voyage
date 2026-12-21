'use client'

import { AdminHeroPage } from '@/components/admin/hero-page'
import { AdminShell } from '@/components/admin/shell'

export default function AdminHeroRoute() {
  return <AdminShell>{() => <AdminHeroPage />}</AdminShell>
}
