'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent, type ReactNode } from 'react'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { homeFor, safeNextFor } from '@/components/dash/roles'
import { Button, ErrorNote, Field, Notice, inputClass } from '@/components/dash/ui'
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

export function LoginForm() {
  const { t } = useDash()
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/traveller/login'), {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      router.replace(safeNextFor(params.get('next'), me.role))
      router.refresh()
    } catch (caught) {
      setError(errorMessage(caught, t('common.errorTitle')))
      setBusy(false)
    }
  }

  return (
    <AuthCard title={t('auth.login.title')} subtitle={t('auth.login.subtitle')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <ErrorNote message={error} hint={t('common.connectionError')} /> : null}
        <Field label={t('auth.login.email')} htmlFor="login-email">
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            className={inputClass}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label={t('auth.login.password')} htmlFor="login-password">
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            className={inputClass}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
      <div className="flex flex-col gap-2 text-sm">
        <Link href="/forgot" className="text-dash-atlas hover:underline">
          {t('auth.login.forgotLink')}
        </Link>
        <p className="text-dash-muted">
          {t('auth.login.noAccount')}{' '}
          <Link href="/register" className="font-medium text-dash-atlas hover:underline">
            {t('auth.login.createLink')}
          </Link>
        </p>
        <p className="text-xs text-dash-faint">{t('auth.login.demoHint')}</p>
      </div>
    </AuthCard>
  )
}

export function RegisterForm() {
  const { t } = useDash()
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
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
      await apiFetch<UserDto>(apiPath('/auth/register'), {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      })
      router.replace('/me')
      router.refresh()
    } catch (caught) {
      setError(errorMessage(caught, t('common.errorTitle')))
      setBusy(false)
    }
  }

  return (
    <AuthCard title={t('auth.register.title')} subtitle={t('auth.register.subtitle')}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        {error ? <ErrorNote message={error} hint={t('common.connectionError')} /> : null}
        <Field label={t('auth.register.name')} htmlFor="register-name">
          <input
            id="register-name"
            autoComplete="name"
            required
            className={inputClass}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label={t('auth.register.email')} htmlFor="register-email">
          <input
            id="register-email"
            type="email"
            autoComplete="email"
            required
            className={inputClass}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label={t('auth.register.password')} hint={t('auth.register.passwordHint')} htmlFor="register-password">
          <input
            id="register-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            className={inputClass}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <Field label={t('auth.register.confirm')} htmlFor="register-confirm">
          <input
            id="register-confirm"
            type="password"
            autoComplete="new-password"
            required
            className={inputClass}
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
          />
        </Field>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
      <p className="text-sm text-dash-muted">
        {t('auth.register.haveAccount')}{' '}
        <Link href="/login/traveller" className="font-medium text-dash-atlas hover:underline">
          {t('auth.register.signInLink')}
        </Link>
      </p>
    </AuthCard>
  )
}

export function ForgotForm() {
  const { t } = useDash()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await apiFetch(apiPath('/auth/password/forgot'), {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      setSent(true)
    } catch (caught) {
      setError(errorMessage(caught, t('common.errorTitle')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title={t('auth.forgot.title')} subtitle={t('auth.forgot.subtitle')}>
      {sent ? (
        <Notice>{t('auth.forgot.sent')}</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? <ErrorNote message={error} hint={t('common.connectionError')} /> : null}
          <Field label={t('auth.forgot.email')} htmlFor="forgot-email">
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              className={inputClass}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
          </Button>
        </form>
      )}
      <Link href="/login/traveller" className="inline-block text-sm font-medium text-dash-atlas hover:underline">
        {t('auth.forgot.backToLogin')}
      </Link>
    </AuthCard>
  )
}

export function ResetForm({ token }: { token: string }) {
  const { t } = useDash()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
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
      await apiFetch(apiPath('/auth/password/reset'), {
        method: 'POST',
        body: JSON.stringify({ token, password }),
      })
      setDone(true)
    } catch (caught) {
      setError(errorMessage(caught, t('common.errorTitle')))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthCard title={t('auth.reset.title')} subtitle={t('auth.reset.subtitle')}>
      {!token ? (
        <ErrorNote message={t('auth.reset.missing')} />
      ) : done ? (
        <Notice>{t('auth.reset.done')}</Notice>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          {error ? (
            <ErrorNote
              message={error}
              action={
                <Link href="/forgot" className="text-xs font-medium text-dash-atlas hover:underline">
                  {t('auth.reset.requestNew')}
                </Link>
              }
            />
          ) : null}
          <Field label={t('auth.reset.password')} hint={t('auth.register.passwordHint')} htmlFor="reset-password">
            <input
              id="reset-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              className={inputClass}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          <Field label={t('auth.reset.confirm')} htmlFor="reset-confirm">
            <input
              id="reset-confirm"
              type="password"
              autoComplete="new-password"
              required
              className={inputClass}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </Field>
          <Button type="submit" disabled={busy} className="w-full">
            {busy ? t('auth.reset.submitting') : t('auth.reset.submit')}
          </Button>
        </form>
      )}
      <Link href="/login/traveller" className="inline-block text-sm font-medium text-dash-atlas hover:underline">
        {done ? t('auth.reset.goToLogin') : t('auth.forgot.backToLogin')}
      </Link>
    </AuthCard>
  )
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
