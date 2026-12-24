'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { homeFor } from '@/components/dash/roles'
import { Button, ErrorNote, Field, inputClass } from '@/components/dash/ui'
import { useDash } from '@/components/dash/i18n'

function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <div className="rounded-2xl border border-dash-line bg-dash-card p-6 shadow-[0_8px_30px_rgba(26,23,18,0.06)] sm:p-8">
      <h1 className="text-xl font-semibold tracking-tight text-dash-ink">{title}</h1>
      <p className="mt-1.5 text-sm leading-relaxed text-dash-muted">{subtitle}</p>
      <div className="mt-6 space-y-4">{children}</div>
    </div>
  )
}

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof Error && caught.message ? caught.message : fallback
}

export function InviteForm({ token }: { token: string }) {
  const { t } = useDash()
  const router = useRouter()
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(t('auth.register.passwordHint'))
      return
    }
    if (password !== confirm) {
      setError(t('auth.register.mismatch'))
      return
    }
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/invites/accept'), {
        method: 'POST',
        body: JSON.stringify({ token, name, password }),
      })
      router.replace(homeFor(me.role))
      router.refresh()
    } catch (caught) {
      setError(errorMessage(caught, t('auth.invite.invalid')))
      setBusy(false)
    }
  }

  return (
    <AuthCard title={t('auth.invite.title')} subtitle={t('auth.invite.subtitle')}>
      {!token ? (
        <ErrorNote message={t('auth.invite.invalid')} />
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? <ErrorNote message={error} /> : null}
          <Field label={t('auth.invite.name')} htmlFor="invite-name">
            <input
              id="invite-name"
              autoComplete="name"
              required
              className={inputClass}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label={t('auth.invite.password')} hint={t('auth.register.passwordHint')} htmlFor="invite-password">
            <input
              id="invite-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              className={inputClass}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label={t('auth.register.confirm')} htmlFor="invite-confirm">
            <input
              id="invite-confirm"
              type="password"
              autoComplete="new-password"
              required
              className={inputClass}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? t('auth.invite.submitting') : t('auth.invite.submit')}
          </Button>
        </form>
      )}
      <Link href="/" className="inline-block text-sm font-medium text-dash-atlas hover:underline">
        {t('auth.backHome')}
      </Link>
    </AuthCard>
  )
}
