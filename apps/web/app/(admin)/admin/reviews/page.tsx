'use client'

import { AdminShell } from '@/components/admin/shell'
import { ReviewsPage } from '@/components/dash/trip-care'

export default function Page() {
  return <AdminShell>{() => <ReviewsPage as="admin" />}</AdminShell>
}
