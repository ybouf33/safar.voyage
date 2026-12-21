'use client'

import { useCallback, useEffect, useState } from 'react'
import { ROLES, type AdminUserDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, CARD, CHIP, INPUT, TD, TH, TH_END, THEAD_ROW, TR } from './styles'
import { AdminError, AdminModal, AdminPageHeader, AdminSkeleton } from './ui'
import { useTx } from './wa-i18n'

const ROLE_LABEL = { traveller: 'Traveller', partner: 'Partner', admin: 'Administrator' } as const

/** /admin/users — every account: search, block, and create a password reset link. */
export function AdminUsersPage() {
  const tx = useTx()
  const { date } = useDash()
  const [users, setUsers] = useState<AdminUserDto[] | null>(null)
  const [role, setRole] = useState('')
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reset, setReset] = useState<{ user: AdminUserDto; link: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const closeReset = useCallback(() => setReset(null), [])

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setBusy(true)
      setError(null)
      try {
        await action()
      } catch (caught) {
        setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
      } finally {
        setBusy(false)
      }
    },
    [tx],
  )
  useEffect(() => void run(async () => setUsers(await apiFetch<AdminUserDto[]>(apiPath('/admin/users')))), [run])

  function toggle(user: AdminUserDto) {
    if (user.active && !window.confirm(tx('Block {name}? They are signed out at once and cannot sign in.', { name: user.name }))) return
    void run(async () =>
      setUsers(await apiFetch<AdminUserDto[]>(apiPath(`/admin/users/${user.id}`), { method: 'PATCH', body: JSON.stringify({ active: !user.active }) })),
    )
  }

  const needle = search.trim().toLowerCase()
  const shown = (users ?? []).filter(
    (user) => (!role || user.role === role) && (!needle || `${user.name} ${user.email} ${user.phone ?? ''}`.toLowerCase().includes(needle)),
  )

  return (
    <div>
      <AdminPageHeader title={tx('Users')} subtitle={tx('Travellers, partners and administrators with an account.')} />
      {error ? <AdminError message={error} className="mb-5" /> : null}
      <section className={`${CARD} p-5 sm:p-6`}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <input type="search" aria-label={tx('Search by name, email or phone')} placeholder={tx('Search by name, email or phone')} value={search} onChange={(event) => setSearch(event.target.value)} className={`${INPUT} sm:max-w-sm`} />
          <select aria-label={tx('Role')} value={role} onChange={(event) => setRole(event.target.value)} className={`${INPUT} sm:w-48`}>
            <option value="">{tx('All roles')}</option>
            {ROLES.map((value) => <option key={value} value={value}>{tx(ROLE_LABEL[value])}</option>)}
          </select>
        </div>
        {!users ? <div className="mt-5"><AdminSkeleton rows={5} /></div> : null}
        {users && shown.length === 0 ? <p className="py-10 text-center text-sm text-sneat-muted">{tx('No account found.')}</p> : null}
        {shown.length > 0 ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead><tr className={THEAD_ROW}>
                <th className={TH}>{tx('Name')}</th><th className={TH}>{tx('Phone')}</th><th className={TH}>{tx('Role')}</th><th className={TH}>{tx('Trips')}</th>
                <th className={TH}>{tx('Joined')}</th><th className={TH}>{tx('Last sign-in')}</th><th className={TH}>{tx('Status')}</th><th className={TH_END}>{tx('Actions')}</th>
              </tr></thead>
              <tbody>
                {shown.map((user) => (
                  <tr key={user.id} className={TR}>
                    <td className={TD}><p className="font-medium text-sneat-ink">{user.name}</p><p dir="ltr" className="text-xs text-sneat-muted rtl:text-right">{user.email}</p></td>
                    <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}><span dir="ltr">{user.phone ?? '—'}</span></td>
                    <td className={cn(TD, 'text-sneat-muted')}>{tx(ROLE_LABEL[user.role])}</td>
                    <td className={cn(TD, 'tabular-nums text-sneat-muted')}>{user.tripsCount}</td>
                    <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}>{date(user.createdAt)}</td>
                    <td className={cn(TD, 'whitespace-nowrap text-sneat-muted')}>{user.lastLoginAt ? date(user.lastLoginAt) : '—'}</td>
                    <td className={TD}><span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-medium', user.active ? 'bg-sneat-green/10 text-sneat-green' : CHIP)}>{user.active ? tx('Active') : tx('Blocked')}</span></td>
                    <td className="whitespace-nowrap py-3 text-end">
                      <button
                        type="button"
                        disabled={busy}
                        className={`${BTN_OUTLINE} me-2 h-8`}
                        onClick={() =>
                          void run(async () => {
                            const { link } = await apiFetch<{ link: string }>(apiPath(`/admin/users/${user.id}/reset-link`), { method: 'POST' })
                            setCopied(false)
                            setReset({ user, link })
                          })
                        }
                      >
                        {tx('Reset password')}
                      </button>
                      <button type="button" disabled={busy} onClick={() => toggle(user)} className={`${BTN_OUTLINE} h-8`}>{user.active ? tx('Block') : tx('Unblock')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <AdminModal open={reset !== null} onClose={closeReset} title={tx('Password reset link')} subtitle={reset ? tx('Send this link to {name}. It works once, for 60 minutes.', { name: reset.user.name }) : undefined}>
        <div className="mt-5 flex gap-2">
          <input readOnly dir="ltr" aria-label={tx('Password reset link')} value={reset?.link ?? ''} onFocus={(event) => event.target.select()} className={`${INPUT} flex-1 font-mono text-xs`} />
          <button type="button" className={`${BTN_OUTLINE} h-10`} onClick={() => reset && void navigator.clipboard.writeText(reset.link).then(() => setCopied(true)).catch(() => undefined)}>{copied ? tx('Copied') : tx('Copy')}</button>
        </div>
      </AdminModal>
    </div>
  )
}
