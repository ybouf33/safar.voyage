'use client'

import { AccountPage } from '@/components/dash/account-page'
import { DashShell } from '@/components/dash/shell'

export default function Page() {
  return (
    <DashShell allowed={['traveller']} section="nav.account">
      {() => <AccountPage />}
    </DashShell>
  )
}
