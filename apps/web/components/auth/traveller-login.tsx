'use client'

import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { AlertCircle, ArrowRight, BellRing, Eye, EyeOff, LoaderCircle, Lock, Mail, Map as MapIcon, PencilLine, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { ADMIN_THEME_KEY } from '@/components/admin/theme'
import { apiFetch, apiPath } from '@/lib/api'
import { safeNextFor } from '@/components/dash/roles'
import { DashLanguageSwitch, useDash } from '@/components/dash/i18n'
import { PhoneField } from '@/components/landing/phone-field'
import { CodeStep, isIntlPhone, requestPhoneCode } from './phone-verify'
import { useCities } from '@/components/dash/use-cities'
import { useSi } from './sign-in-i18n'
import '@/components/dash/me/me.css'
import './traveller-login.css'

/** One field: its name above it, its sign inside it. */
function Field({ id, label, Icon, note, end, children }: { id: string; label: string; Icon?: LucideIcon; note?: string; end?: ReactNode; children: ReactNode }) {
  return (
    <div className="tl-field">
      <label htmlFor={id}>{label}</label>
      {Icon ? (
        <div className="tl-box">
          <Icon size={18} aria-hidden="true" />
          {children}
          {end}
        </div>
      ) : (
        children
      )}
      {note && <small>{note}</small>}
    </div>
  )
}

/** The door to the traveller's dashboard, in the same clothes: night blue, white cards, the orange dot, light or dark. */
export function TravellerLogin() {
  const si = useSi()
  const router = useRouter()
  const params = useSearchParams()
  const { locale, dir } = useDash()
  const id = useId()
  const [tab, setTab] = useState<'login' | 'signup'>(() => (params.get('tab') === 'signup' ? 'signup' : 'login'))
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<'details' | 'code'>('details')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The WhatsApp send itself failed: the traveller needs a way forward on screen.
  const [sendFailed, setSendFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const { cities } = useCities()
  const backdrop = cities.find((c) => c.image && /marrakech/i.test(c.city)) ?? cities.find((c) => c.image && !c.comingSoon)

  // The dashboard is light unless he chose otherwise, and so is its door.
  useEffect(() => {
    try {
      if (!localStorage.getItem(ADMIN_THEME_KEY)) document.documentElement.dataset.adminTheme = 'light'
    } catch {
      document.documentElement.dataset.adminTheme = 'light'
    }
  }, [])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setSendFailed(false)
    setBusy(true)
    try {
      if (tab === 'login') {
        const me = await apiFetch<UserDto>(apiPath('/auth/traveller/login'), {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        })
        router.replace(safeNextFor(params.get('next'), me.role))
        router.refresh()
      } else {
        // Sign-up step 1: check the form, then send the WhatsApp code.
        if (name.trim().length < 2) {
          setError(si('Please enter your full name.'))
          setBusy(false)
          return
        }
        if (!isIntlPhone(phone)) {
          setError(si('Enter your WhatsApp number with its country code.'))
          setBusy(false)
          return
        }
        if (password.length < PASSWORD_MIN_LENGTH) {
          setError(si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }))
          setBusy(false)
          return
        }
        try {
          await requestPhoneCode({ phone, email, locale })
        } catch (caught) {
          setSendFailed(true)
          throw caught
        }
        setCodeError(null)
        setStage('code')
        setBusy(false)
      }
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message
          ? si(caught.message)
          : si('Could not sign in. Please check your credentials.'),
      )
      setBusy(false)
    }
  }

  const switchTab = (next: 'login' | 'signup') => {
    setTab(next)
    setError(null)
    setSendFailed(false)
    setStage('details')
  }

  // Sign-up step 2: the code from WhatsApp creates the account.
  async function verify(code: string) {
    setCodeError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/traveller/register'), {
        method: 'POST',
        body: JSON.stringify({ email, password, name: name.trim(), phone, code }),
      })
      router.replace(safeNextFor(params.get('next'), me.role))
      router.refresh()
    } catch (caught) {
      setCodeError(caught instanceof Error && caught.message ? si(caught.message) : si('This code is not correct.'))
      setBusy(false)
    }
  }
  const signup = tab === 'signup'
  const points: [LucideIcon, string][] = [
    [MapIcon, si('Your whole trip on one map')],
    [BellRing, si('Every partner answer as it arrives')],
    [PencilLine, si('Change dates, stays and activities')],
  ]

  return (
    <div dir={dir} lang={locale} className="sd tl role-scope role-traveller">
      <div className="tl-card">
        <aside className="tl-side">
          {backdrop && <Image src={backdrop.image} alt="" fill priority sizes="(min-width: 960px) 520px, 100vw" style={{ objectPosition: backdrop.focus || 'center' }} />}
          <header>
            <Link href="/" aria-label={si('Back to home')}>
              <Image src="/logo-safar-trim.png" alt="Safar" width={222} height={100} priority />
            </Link>
            <DashLanguageSwitch tone="glass" />
          </header>
          <div className="tl-say">
            <p>{si('Continue your journey with Safar')}</p>
            <ul>
              {points.map(([Icon, text]) => (
                <li key={text}>
                  <i>
                    <Icon size={18} aria-hidden="true" />
                  </i>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </aside>

        <main className="tl-main">
          {signup && stage === 'code' ? (
            <CodeStep
              phone={phone}
              busy={busy}
              error={codeError}
              onComplete={(code) => void verify(code)}
              onResend={async () => {
                setCodeError(null)
                try {
                  await requestPhoneCode({ phone, email, locale })
                } catch (caught) {
                  const base = caught instanceof Error && caught.message ? si(caught.message) : si('We could not send the WhatsApp code.')
                  setCodeError(`${base} ${si('You can still plan a trip and open it from the link we send on WhatsApp.')}`)
                }
              }}
              onBack={() => {
                setStage('details')
                setCodeError(null)
              }}
              t={si}
            />
          ) : (
            <>
              <h1>{signup ? si('Create your account') : si('Welcome back!')}</h1>
              <p className="tl-lead">{signup ? si('Start planning your Morocco trip') : si('Sign in to your account')}</p>

              <div role="tablist" className="tl-tabs" data-at={tab}>
                {(['login', 'signup'] as const).map((key) => (
                  <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => switchTab(key)}>
                    {key === 'login' ? si('Login') : si('Sign Up')}
                  </button>
                ))}
              </div>

              <form key={tab} onSubmit={handleSubmit} noValidate>
                {error && (
                  <div role="alert" className="tl-error">
                    <AlertCircle size={18} aria-hidden="true" />
                    <p>
                      {error}
                      {sendFailed && <span>{si('You can still plan a trip and open it from the link we send on WhatsApp.')}</span>}
                    </p>
                  </div>
                )}
                {signup && (
                  <Field id={`${id}name`} label={si('Full name')} Icon={UserRound}>
                    <input id={`${id}name`} type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
                  </Field>
                )}
                <Field id={`${id}email`} label={si('Email address')} Icon={Mail}>
                  <input id={`${id}email`} type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                {signup && (
                  <Field id={`${id}phone`} label="WhatsApp" note={si('We will send a verification code to this number on WhatsApp.')}>
                    <PhoneField
                      id={`${id}phone`}
                      value={phone}
                      onChange={(next) => {
                        setPhone(next)
                        setError(null)
                      }}
                      locale={locale}
                      searchLabel={si('Search a country or code')}
                      noResults={si('No country found')}
                      inputClassName="tl-input"
                      look="tl-phone"
                    />
                  </Field>
                )}
                <Field
                  id={`${id}password`}
                  label={si('Password')}
                  Icon={Lock}
                  note={signup ? si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }) : undefined}
                  end={
                    <button type="button" className="sd-icon" onClick={() => setShowPassword((prev) => !prev)} aria-label={showPassword ? si('Hide password') : si('Show password')} aria-pressed={showPassword}>
                      {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  }
                >
                  <input id={`${id}password`} type={showPassword ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                {!signup && (
                  <Link href="/forgot" className="tl-link">
                    {si('Forgot password?')}
                  </Link>
                )}
                <button type="submit" className="tl-go" disabled={busy}>
                  {busy ? (signup ? si('Sending the code…') : si('Signing in…')) : signup ? si('Send the WhatsApp code') : si('Sign In')}
                  <i>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />}</i>
                </button>
              </form>

              <p className="tl-note">{si('Accounts open with the WhatsApp confirmation we send to your number. Your trips appear here after your first plan, and the trip link works without an account: we send it on WhatsApp, so you can open your plan from there.')}</p>
            </>
          )}
          <footer>
            <span>
              <ShieldCheck size={15} aria-hidden="true" />
              {si('Your data is secure with us')}
            </span>
            <Link href="/login/partner">{si('Partner login')}</Link>
          </footer>
        </main>
      </div>
    </div>
  )
}
