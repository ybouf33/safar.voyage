'use client'

import { useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { AlertTriangle, ArrowRight, Check, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useDash } from '@/components/dash/i18n'
import { safeNextFor } from '@/components/dash/roles'
import { AdminThemeProvider, useAdminTheme } from '@/components/admin/theme'
import { LanguageMenu, ThemeToggle } from '@/components/admin/topbar-tools'
import { useTx } from '@/components/admin/wa-i18n'

/** Admin sign-in: a centered popup card over an animated backdrop, in the admin panel's look. */
export function AdminLogin() {
  return (
    <AdminThemeProvider>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <LoginInner />
    </AdminThemeProvider>
  )
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function LoginInner() {
  const { dir } = useDash()
  const tx = useTx()
  const { theme } = useAdminTheme()
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState('admin@demo.test')
  const [password, setPassword] = useState('safar-demo-2026')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [shake, setShake] = useState(0)
  const [caps, setCaps] = useState(false)
  const [focus, setFocus] = useState<'email' | 'password' | null>(null)
  const [pulse, setPulse] = useState({ email: 0, password: 0 })
  const cardRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<HTMLDivElement>(null)

  const emailOk = EMAIL_RE.test(email)

  // Backdrop glow + card tilt follow the pointer (no re-render: CSS variables).
  function onPointerMove(event: ReactPointerEvent) {
    const scene = sceneRef.current
    if (!scene || event.pointerType !== 'mouse') return
    const x = event.clientX / window.innerWidth
    const y = event.clientY / window.innerHeight
    scene.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`)
    scene.style.setProperty('--my', `${(y * 100).toFixed(1)}%`)
    const card = cardRef.current
    if (card) {
      card.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`)
      card.style.setProperty('--ry', `${((x - 0.5) * 7).toFixed(2)}deg`)
    }
  }

  useEffect(() => {
    if (!shake) return
    const t = window.setTimeout(() => setShake(0), 520)
    return () => window.clearTimeout(t)
  }, [shake])

  function bump(field: 'email' | 'password') {
    setPulse((p) => ({ ...p, [field]: p[field] + 1 }))
    if (error) setError(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || done) return
    if (!emailOk || !password) {
      setError(tx(!emailOk ? 'Enter a valid email address.' : 'Enter your password.'))
      setShake((s) => s + 1)
      return
    }
    setError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/admin/login'), {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      setDone(true)
      window.setTimeout(() => {
        router.replace(safeNextFor(params.get('next'), me.role))
        router.refresh()
      }, 650)
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : tx('Authentication failed.'))
      setShake((s) => s + 1)
      setBusy(false)
    }
  }

  const strength = Math.min(4, Math.floor(password.length / 3))

  return (
    <div
      ref={sceneRef}
      dir={dir}
      onPointerMove={onPointerMove}
      className="al-scene relative flex min-h-screen flex-col overflow-hidden bg-sneat-bg font-sneat text-sneat-ink antialiased"
    >
      {/* Animated backdrop */}
      <div className="al-grid pointer-events-none absolute inset-0" aria-hidden />
      <div className="al-orb al-orb--a pointer-events-none absolute" aria-hidden />
      <div className="al-orb al-orb--b pointer-events-none absolute" aria-hidden />
      <div className="al-orb al-orb--c pointer-events-none absolute" aria-hidden />
      <div className="al-spot pointer-events-none absolute inset-0" aria-hidden />

      {/* Top bar */}
      <header className="relative z-10 flex items-center justify-between px-5 pt-4 sm:px-8">
        <Link href="/" className="al-rise inline-flex" style={{ animationDelay: '60ms' }}>
          <Image
            src="/logo-safar.png"
            alt="Safar"
            width={160}
            height={52}
            priority
            className={cn('h-10 w-auto object-contain sm:h-11', theme === 'dark' ? 'brightness-0 invert' : 'brightness-0')}
          />
        </Link>
        <div className="al-rise flex items-center gap-1" style={{ animationDelay: '120ms' }}>
          <LanguageMenu />
          <ThemeToggle />
        </div>
      </header>

      {/* Popup */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8">
        <div className="al-perspective w-full max-w-[440px]">
          <div
            ref={cardRef}
            key={shake}
            className={cn('al-card relative rounded-2xl border border-sneat-line bg-sneat-card p-7 sm:p-9', shake ? 'al-shake' : 'al-pop', done && 'al-card--done')}
            role="dialog"
            aria-labelledby="admin-login-title"
          >
            <span className="al-card-glow pointer-events-none absolute inset-0 rounded-2xl" aria-hidden />

            <div className="al-stagger relative">
              <div className="flex items-center gap-3">
                <span className="al-badge flex h-12 w-12 items-center justify-center rounded-xl bg-[rgb(var(--admin-teal-rgb)/0.16)] text-sneat-teal">
                  {done ? <Check className="al-check h-6 w-6" /> : <ShieldCheck className="h-6 w-6" />}
                </span>
                <span className="inline-flex w-fit items-center rounded bg-[rgb(var(--admin-teal-rgb)/0.16)] px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-sneat-teal">
                  {tx('Staff only')}
                </span>
              </div>

              <h1 id="admin-login-title" className="mt-5 text-2xl font-semibold text-sneat-ink">
                {done ? tx('Signed in') : tx('Welcome back! 👋')}
              </h1>
              <p className="mt-1.5 text-sm text-sneat-muted">
                {tx('Sign in to the Safar admin console to manage trips, partners and WhatsApp.')}
              </p>

              <form onSubmit={submit} className="mt-7 space-y-5" noValidate>
                <div className={cn('al-alert grid transition-[grid-template-rows,opacity] duration-300', error ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                  <div className="overflow-hidden">
                    <div role="alert" className="flex items-start gap-2 rounded-lg border border-sneat-red/40 bg-sneat-red/10 px-4 py-3 text-sm font-medium text-sneat-red">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  </div>
                </div>

                {/* Email */}
                <div className={cn('al-field', focus === 'email' && 'is-focus', email && 'is-filled', email && (emailOk ? 'is-ok' : 'is-bad'))}>
                  <Mail className="al-field-icon h-4 w-4" />
                  <input
                    id="admin-email"
                    type="email"
                    required
                    autoComplete="username"
                    value={email}
                    onFocus={() => setFocus('email')}
                    onBlur={() => setFocus(null)}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      bump('email')
                    }}
                    placeholder=" "
                    className="al-input"
                  />
                  <label htmlFor="admin-email" className="al-label">
                    {tx('Email')}
                  </label>
                  <span key={pulse.email} className="al-type-pulse" aria-hidden />
                  <span className="al-ok" aria-hidden>
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span className="al-underline" aria-hidden />
                </div>

                {/* Password */}
                <div>
                  <div className={cn('al-field', focus === 'password' && 'is-focus', password && 'is-filled')}>
                    <Lock className="al-field-icon h-4 w-4" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onFocus={() => setFocus('password')}
                      onBlur={() => {
                        setFocus(null)
                        setCaps(false)
                      }}
                      onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        bump('password')
                      }}
                      placeholder=" "
                      className="al-input pe-12"
                    />
                    <label htmlFor="admin-password" className="al-label">
                      {tx('Password')}
                    </label>
                    <span key={pulse.password} className="al-type-pulse" aria-hidden />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={tx(showPassword ? 'Hide password' : 'Show password')}
                      className="al-eye absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-sneat-faint transition hover:bg-sneat-hover hover:text-sneat-ink"
                    >
                      <span key={String(showPassword)} className="al-eye-swap">
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </span>
                    </button>
                    <span className="al-underline" aria-hidden />
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <div className="flex flex-1 gap-1" aria-hidden>
                      {[0, 1, 2, 3].map((i) => (
                        <span key={i} className={cn('al-meter h-1 flex-1 rounded-full', i < strength && 'is-on')} style={{ transitionDelay: `${i * 40}ms` }} />
                      ))}
                    </div>
                    <Link href="/forgot" className="shrink-0 text-xs font-medium text-sneat-teal hover:underline">
                      {tx('Forgot password?')}
                    </Link>
                  </div>
                  <p className={cn('al-caps mt-2 flex items-center gap-1.5 text-xs font-medium text-[#ffab00]', caps && 'is-on')} aria-live="polite">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    {caps ? tx('Caps Lock is on') : ''}
                  </p>
                </div>

                <button type="submit" disabled={busy} className={cn('al-submit admin-ripple group relative flex h-12 w-full items-center justify-center gap-2 overflow-hidden rounded-lg text-sm font-semibold text-white', done && 'is-done')}>
                  <span className="al-shine" aria-hidden />
                  {done ? (
                    <Check className="al-check h-5 w-5" />
                  ) : busy ? (
                    <span className="al-spinner" aria-hidden />
                  ) : (
                    <>
                      {tx('Sign in')}
                      <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                    </>
                  )}
                  <span className="sr-only">{busy ? tx('Signing in…') : ''}</span>
                </button>
              </form>

              <div className="mt-7 flex items-center justify-center gap-4 border-t border-sneat-line pt-5 text-sm">
                <Link href="/login/traveller" className="al-link text-sneat-muted">
                  {tx('Traveller login')}
                </Link>
                <span className="h-4 w-px bg-sneat-line" />
                <Link href="/login/partner" className="al-link text-sneat-muted">
                  {tx('Partner login')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <p className="al-rise relative z-10 pb-5 text-center text-xs text-sneat-faint" style={{ animationDelay: '500ms' }}>
        © {new Date().getFullYear()} Safar
      </p>
    </div>
  )
}
