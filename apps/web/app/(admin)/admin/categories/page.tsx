'use client'

import { AdminCategoriesPage } from '@/components/admin/categories-page'
import { AdminShell } from '@/components/admin/shell'

export default function AdminCategoriesRoute() {
  return <AdminShell>{() => <AdminCategoriesPage />}</AdminShell>
}
