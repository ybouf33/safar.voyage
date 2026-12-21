'use client'

import { Suspense } from 'react'
import { AdminPlansPage } from '@/components/admin/plans-page'
import { AdminShell } from '@/components/admin/shell'
import { AdminSkeleton } from '@/components/admin/ui'
import { CARD } from '@/components/admin/styles'

export default function AdminPlansRoute() {
  return (
    <AdminShell>
      {() => (
        <Suspense
          fallback={
            <div className={`${CARD} p-5 sm:p-6`}>
              <AdminSkeleton rows={5} />
            </div>
          }
        >
          <AdminPlansPage />
        </Suspense>
      )}
    </AdminShell>
  )
}
