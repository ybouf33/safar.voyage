'use client'

import Link from 'next/link'
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { AlertCircle, ArrowRight, Check, Eye, EyeOff, KeyRound, LoaderCircle, Lock, Mail, MessageCircle } from 'lucide-react'
import { PASSWORD_MIN_LENGTH, type Role } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { loginFor } from '@/components/dash/roles'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { CONTACT_EMAIL } from '@/lib/site'
import { PartnerDoor } from './partner-door'
import { CodeStep } from './phone-verify'
import { useSi } from './sign-in-i18n'
import { TravellerDoor } from './traveller-door'

const HELP = CONTACT_EMAIL
const STEPS = [
  { Icon: Mail, text: 'Your email' },
  { Icon: MessageCircle, text: 'The code from WhatsApp' },
  { Icon: KeyRound, text: 'Your new password' },
] as const

/** The door he came from, so the way to a new password looks like the way in. */
function Door({ who, step, email = '', children }: { who: Role; /** 3 once it is saved. */ step: number; email?: string; children: ReactNode }) {
  const si = useSi()
  const foot = <Link href={loginFor(who)}>{si('Back to sign in')}</Link>
  const steps = (
    <ol className="np-steps" aria-label={si('Step {n} of {all}', { n: Math.min(step, 2) + 1, all: STEPS.length })}>
      {STEPS.map(({ text }, index) => (
        <li key={text} data-at={index < step ? 'done' : index === step ? 'now' : 'next'} aria-current={index === step ? 'step' : undefined}>
          <span className="sr-only">{si(text)}</span>
        </li>
      ))}
    </ol>
  )
  if (who === 'partner')
    return (
      <PartnerDoor page="login" pass={{ name: email.trim().split('@')[0] || si('Your business'), line: si(step > 2 ? 'Your password is changed' : STEPS[step]!.text) }} points={STEPS.map(({ text }) => si(text))} foot={foot}>
        {steps}
        {children}
      </PartnerDoor>
    )
  return (
    <TravellerDoor say={si('A new key for your trips')} points={STEPS.map(({ Icon, text }, index) => ({ Icon: index < step ? Check : Icon, text: si(text), at: index < step ? 'done' : index === step ? 'now' : 'next' }))} foot={foot}>
      {steps}
      {children}
    </TravellerDoor>
  )
}

function Problem({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="tl-error">
      <AlertCircle size={18} aria-hidden="true" />
      <p>{children}</p>
    </div>
  )
}

function Go({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button type="submit" className="tl-go" disabled={busy}>
      {children}
      <i>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />}</i>
    </button>
  )
}

/** `/forgot`: his email, the code from his WhatsApp, the new password. */
export function ForgotPassword({ who }: { who: Role }) {
  const si = useSi()
  const { locale } = useDash()
  const id = useId()
  const [email, setEmail] = useState('')
  const [stage, setStage] = useState<'email' | 'code' | 'down'>('email')
  const [token, setToken] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const said = (caught: unknown) => si(caught instanceof ApiError ? caught.message : 'Connection lost. Please try again.')
  const send = () => apiFetch(apiPath('/auth/password/forgot'), { method: 'POST', body: JSON.stringify({ email: email.trim(), locale }) })

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError(si('Write your email address.'))
    setBusy(true)
    try {
      const methods = await apiFetch<{ whatsapp: boolean }>(apiPath('/auth/methods')).catch(() => ({ whatsapp: true }))
      await send()
      // No WhatsApp line: a reset link is issued for email delivery, and no code will
      // arrive — say that instead of asking for one.
      setStage(methods.whatsapp ? 'code' : 'down')
    } catch (caught) {
      setError(said(caught))
    }
    setBusy(false)
  }

  async function check(code: string) {
    setError(null)
    setBusy(true)
    try {
      const found = await apiFetch<{ token: string }>(apiPath('/auth/password/code'), { method: 'POST', body: JSON.stringify({ email: email.trim(), code }) })
      setToken(found.token)
    } catch (caught) {
      setError(said(caught))
    }
    setBusy(false)
  }

  if (token)
    return (
      <ResetPassword
        who={who}
        token={token}
        email={email}
        onOver={() => {
          setToken('')
          setStage('email')
        }}
      />
    )
  return (
    <Door who={who} step={stage === 'email' ? 0 : 1} email={email}>
      {stage === 'down' ? (
        <>
          <h1>{si('We cannot send WhatsApp codes right now')}</h1>
          <p className="tl-lead">
            {si('Your reset request is saved. Write to us and we will send you a link to choose a new password:')}{' '}
            <a href={`mailto:${HELP}`} dir="ltr">{HELP}</a>
          </p>
          <p className="tl-note">{si('You can still plan a trip without an account, and open it from its link.')}</p>
          <Link href="/start" className="tl-go">
            {si('Plan a trip')}
            <i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i>
          </Link>
        </>
      ) : stage === 'email' ? (
        <>
          <h1>{si('Forgot password?')}</h1>
          <p className="tl-lead">{si('Write the email of your account. The code arrives on its WhatsApp number.')}</p>
          <form onSubmit={submit} noValidate>
            {error && <Problem>{error}</Problem>}
            <div className="tl-field">
              <label htmlFor={`${id}email`}>{si('Email address')}</label>
              <div className="tl-box">
                <Mail size={18} aria-hidden="true" />
                <input id={`${id}email`} type="email" inputMode="email" dir="ltr" autoComplete="email" placeholder="name@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
            </div>
            <Go busy={busy}>{busy ? si('Sending the code…') : si('Send the WhatsApp code')}</Go>
          </form>
        </>
      ) : (
        <CodeStep
          said={si('If this email has an account, the code is on its WhatsApp in a few seconds.')}
          go="Continue"
          back="Change email"
          busy={busy}
          error={error}
          onComplete={(code) => void check(code)}
          onResend={async () => {
            setError(null)
            await send().catch((caught) => setError(said(caught)))
          }}
          onBack={() => {
            setStage('email')
            setError(null)
          }}
          help={
            <p className="tl-note">
              {si('Nothing after a minute? Check the email address, or write to us:')} <a href={`mailto:${HELP}`} dir="ltr">{HELP}</a>
            </p>
          }
          t={si}
        />
      )}
    </Door>
  )
}

/** The last step, and what the link of `/reset/<token>` opens. */
export function ResetPassword({ who, token, email = '', onOver }: { who: Role; token: string; email?: string; /** Starts again where he is, instead of on the page for it. */ onOver?: () => void }) {
  const si = useSi()
  const { locale } = useDash()
  const id = useId()
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState<'idle' | 'saving' | 'over' | 'done'>('idle')
  /** Whose password it was, as the server says: the link may have been opened at another door. */
  const [role, setRole] = useState(who)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (stage === 'saving') return
    setError(null)
    if (password.length < PASSWORD_MIN_LENGTH) return setError(si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }))
    setStage('saving')
    try {
      const saved = await apiFetch<{ role: Role }>(apiPath('/auth/password/reset'), { method: 'POST', body: JSON.stringify({ token, password, locale }) })
      setRole(saved.role)
      setStage('done')
    } catch (caught) {
      const over = caught instanceof ApiError && /reset link/i.test(caught.message)
      if (!over) setError(si(caught instanceof ApiError ? caught.message : 'Connection lost. Please try again.'))
      setStage(over ? 'over' : 'idle')
    }
  }

  if (stage === 'done')
    return (
      <Door who={who} step={3} email={email}>
        <span className="np-done">
          <Check size={34} aria-hidden="true" />
        </span>
        <h1>{si('Your password is changed')}</h1>
        <p className="tl-lead" role="status">{si('Sign in with it from now on. Your other phones and computers are signed out.')}</p>
        <Link href={loginFor(role)} className="tl-go">
          {si('Sign In')}
          <i>
            <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />
          </i>
        </Link>
      </Door>
    )
  if (stage === 'over')
    return (
      <Door who={who} step={0} email={email}>
        <h1>{si('This link no longer works')}</h1>
        <p className="tl-lead">{si('It was used already, or its hour is over. Ask for a new code on WhatsApp.')}</p>
        {onOver ? (
          <button type="button" className="tl-go" onClick={onOver}>{si('Send the WhatsApp code')}</button>
        ) : (
          <Link href={who === 'traveller' ? '/forgot' : `/forgot?for=${who}`} className="tl-go">{si('Send the WhatsApp code')}</Link>
        )}
      </Door>
    )
  return (
    <Door who={who} step={2} email={email}>
      <h1>{si('Choose a new password')}</h1>
      <p className="tl-lead">{si('Make it one you use nowhere else.')}</p>
      <form onSubmit={submit} noValidate>
        {error && <Problem>{error}</Problem>}
        {/* Read by password managers, so the password is saved under the right email. */}
        {email && <input type="email" autoComplete="username" value={email} readOnly hidden />}
        <div className="tl-field">
          <label htmlFor={`${id}password`}>{si('Your new password')}</label>
          <div className="tl-box">
            <Lock size={18} aria-hidden="true" />
            <input id={`${id}password`} autoFocus type={shown ? 'text' : 'password'} autoComplete="new-password" maxLength={128} placeholder={si('At least {n} characters', { n: PASSWORD_MIN_LENGTH })} aria-describedby={`${id}count`} value={password} onChange={(event) => setPassword(event.target.value)} />
            <button type="button" className="sd-icon" onClick={() => setShown(!shown)} aria-label={si(shown ? 'Hide password' : 'Show password')} aria-pressed={shown}>
              {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
          <small id={`${id}count`} className="np-count" data-ok={password.length >= PASSWORD_MIN_LENGTH || undefined}>
            <i style={{ scale: `${Math.min(password.length / PASSWORD_MIN_LENGTH, 1)} 1` }} aria-hidden="true" />
            <span>{password.length >= PASSWORD_MIN_LENGTH ? si('Long enough') : si('At least {n} characters', { n: PASSWORD_MIN_LENGTH })}</span>
          </small>
        </div>
        <Go busy={stage === 'saving'}>{stage === 'saving' ? si('Saving…') : si('Save my password')}</Go>
      </form>
    </Door>
  )
}
