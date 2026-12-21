'use client'

import { Suspense } from 'react'
import { AdminPartnersPage } from '@/components/admin/partners-page'
import { AdminShell } from '@/components/admin/shell'
import { AdminSkeleton } from '@/components/admin/ui'
import { CARD } from '@/components/admin/styles'

export default function AdminPartnersRoute() {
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
          <AdminPartnersPage />
        </Suspense>
      )}
    </AdminShell>
  )
}
