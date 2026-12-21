'use client'

import { Suspense } from 'react'
import { AdminCataloguePage } from '@/components/admin/catalogue-page'
import { AdminShell } from '@/components/admin/shell'
import { AdminSkeleton } from '@/components/admin/ui'
import { CARD } from '@/components/admin/styles'

export default function AdminCatalogueRoute() {
  return (
    <AdminShell>
      {() => (
        <Suspense
          fallback={
            <div className={`${CARD} p-5 sm:p-6`}>
              <AdminSkeleton rows={6} />
            </div>
          }
        >
          <AdminCataloguePage />
        </Suspense>
      )}
    </AdminShell>
  )
}
