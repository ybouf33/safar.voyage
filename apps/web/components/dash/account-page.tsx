'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { PASSWORD_MIN_LENGTH, type UserDto } from '@safar/shared'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from '@/components/admin/styles'
import { AdminError, AdminNotice, AdminPageHeader, AdminSkeleton } from '@/components/admin/ui'
import { useTx } from '@/components/admin/wa-i18n'
import { apiFetch, apiPath } from '@/lib/api'
import { USER_CHANGED_EVENT } from '@/lib/prefs'
import { loginFor } from './roles'

/** Which panel's session this page speaks for: sessions are separate per role. */
function panelRole(): string {
  const path = window.location.pathname
  return path.startsWith('/partner') ? 'partner' : path.startsWith('/admin') ? 'admin' : 'traveller'
}

/** Account settings, the same page in the traveller, partner and admin panels. */
export function AccountPage() {
  const tx = useTx()
  const router = useRouter()
  const [user, setUser] = useState<UserDto | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiFetch<UserDto>(apiPath(`/me/profile?role=${panelRole()}`))
      .then((me) => {
        setUser(me)
        setName(me.name)
        setPhone(me.phone ?? '')
      })
      .catch(() => setError(tx('Connection lost. Please try again.')))
  }, [tx])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setNotice(null)
    setError(null)
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? tx(caught.message) : tx('Something went wrong.'))
    } finally {
      setBusy(false)
    }
  }

  function saveProfile(event: FormEvent) {
    event.preventDefault()
    void run(async () => {
      setUser(await apiFetch<UserDto>(apiPath(`/me/profile?role=${panelRole()}`), { method: 'PATCH', body: JSON.stringify({ name, phone }) }))
      window.dispatchEvent(new Event(USER_CHANGED_EVENT))
      setNotice(tx('Your details are saved.'))
    })
  }

  function savePassword(event: FormEvent) {
    event.preventDefault()
    if (next !== repeat) {
      setNotice(null)
      setError(tx('The two new passwords are not the same.'))
      return
    }
    void run(async () => {
      await apiFetch(apiPath(`/auth/password/change?role=${panelRole()}`), { method: 'POST', body: JSON.stringify({ currentPassword: current, newPassword: next }) })
      setCurrent('')
      setNext('')
      setRepeat('')
      setNotice(tx('Password changed. Other devices were signed out.'))
    })
  }

  return (
    <div>
      <AdminPageHeader title={tx('My account')} subtitle={tx('Your details, password and signed-in devices.')} />
      {error ? <AdminError message={error} className="mb-5" /> : null}
      {notice ? <AdminNotice className="mb-5">{notice}</AdminNotice> : null}
      {!user ? (
        <div className={`${CARD} p-6`}><AdminSkeleton rows={3} /></div>
      ) : (
        <div className="grid items-start gap-6 md:grid-cols-2">
          <form onSubmit={saveProfile} className={`${CARD} space-y-4 p-6`}>
            <h2 className="text-lg font-semibold text-sneat-ink">{tx('Personal details')}</h2>
            <label className="block"><span className={LABEL}>{tx('Name')}</span>
              <input className={INPUT} required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="block"><span className={LABEL}>{tx('Email')}</span>
              <input className={`${INPUT} opacity-70`} dir="ltr" readOnly value={user.email} />
            </label>
            <label className="block"><span className={LABEL}>{tx('Phone')}</span>
              <input className={INPUT} dir="ltr" type="tel" maxLength={40} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
            </label>
            <button type="submit" disabled={busy} className={BTN_TEAL}>{tx('Save')}</button>
          </form>

          <div className="space-y-6">
            <form onSubmit={savePassword} className={`${CARD} space-y-4 p-6`}>
              <h2 className="text-lg font-semibold text-sneat-ink">{tx('Password')}</h2>
              <label className="block"><span className={LABEL}>{tx('Current password')}</span>
                <input className={INPUT} type="password" required autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
              </label>
              <label className="block"><span className={LABEL}>{tx('New password ({n} characters or more)', { n: PASSWORD_MIN_LENGTH })}</span>
                <input className={INPUT} type="password" required minLength={PASSWORD_MIN_LENGTH} maxLength={128} autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} />
              </label>
              <label className="block"><span className={LABEL}>{tx('Repeat the new password')}</span>
                <input className={INPUT} type="password" required autoComplete="new-password" value={repeat} onChange={(event) => setRepeat(event.target.value)} />
              </label>
              <button type="submit" disabled={busy} className={BTN_TEAL}>{tx('Change password')}</button>
            </form>
            <section className={`${CARD} p-6`}>
              <h2 className="text-lg font-semibold text-sneat-ink">{tx('Signed-in devices')}</h2>
              <p className="mt-1 text-sm text-sneat-muted">{tx('Sign out everywhere, including this browser.')}</p>
              <button
                type="button"
                disabled={busy}
                className={`${BTN_OUTLINE} mt-4`}
                onClick={() =>
                  void run(async () => {
                    await apiFetch(apiPath(`/auth/logout-all?role=${panelRole()}`), { method: 'POST' })
                    router.replace(loginFor(user.role))
                  })
                }
              >
                {tx('Sign out of all devices')}
              </button>
            </section>
          </div>
        </div>
      )}
    </div>
  )
}
