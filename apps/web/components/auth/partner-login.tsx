'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useId, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Eye, EyeOff, LoaderCircle, Lock, Mail } from 'lucide-react'
import type { UserDto } from '@safar/shared'
import { safeNextFor } from '@/components/dash/roles'
import { apiFetch, apiPath } from '@/lib/api'
import { PartnerDoor } from './partner-door'
import { useAlreadySignedIn } from './already-signed-in'
import { useSi } from './sign-in-i18n'

/** The partner's sign-in. His email is written on the pass as he types it. */
export function PartnerLogin() {
  useAlreadySignedIn('partner')
  const si = useSi()
  const router = useRouter()
  const params = useSearchParams()
  const id = useId()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState<'idle' | 'asking' | 'in'>('idle')
  const busy = stage !== 'idle'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (!email.trim() || !password) return setError(si('Write your email address and your password.'))
    setStage('asking')
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/partner/login'), { method: 'POST', body: JSON.stringify({ email, password }) })
      setStage('in')
      router.replace(safeNextFor(params.get('next'), me.role))
      router.refresh()
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? si(caught.message) : si('Could not sign in. Please check your credentials.'))
      setStage('idle')
    }
  }

  return (
    <PartnerDoor
      page="login"
      pass={{ name: email.trim() || si('Your business'), line: stage === 'in' ? si('Welcome back!') : si('Requests, calendar and offer') }}
      open={stage === 'in'}
      points={[si('Every request with its dates, guests and price'), si('Your answer reaches the traveller at once'), si('Your calendar and your offer in one place')]}
      foot={<Link href="/login/traveller">{si('Traveller login')}</Link>}
    >
      <h1>{si('Welcome back!')}</h1>
      <p className="tl-lead">{si('Sign in to your partner space')}</p>
      <form onSubmit={submit} noValidate>
        {error && (
          <div role="alert" className="tl-error">
            <AlertCircle size={18} aria-hidden="true" />
            <p>{error}</p>
          </div>
        )}
        <div className="tl-field">
          <label htmlFor={`${id}email`}>{si('Email address')}</label>
          <div className="tl-box">
            <Mail size={18} aria-hidden="true" />
            <input id={`${id}email`} type="email" inputMode="email" dir="ltr" autoComplete="email" placeholder="contact@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
        </div>
        <div className="tl-field">
          <label htmlFor={`${id}password`}>{si('Password')}</label>
          <div className="tl-box">
            <Lock size={18} aria-hidden="true" />
            <input id={`${id}password`} type={shown ? 'text' : 'password'} autoComplete="current-password" placeholder={si('Your password')} value={password} onChange={(event) => setPassword(event.target.value)} />
            <button type="button" className="sd-icon" onClick={() => setShown(!shown)} aria-label={si(shown ? 'Hide password' : 'Show password')} aria-pressed={shown}>
              {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
            </button>
          </div>
        </div>
        <Link href="/forgot?for=partner" className="tl-link">
          {si('Forgot password?')}
        </Link>
        <button type="submit" className="tl-go" disabled={busy}>
          {stage === 'in' ? si('Opening your space…') : stage === 'asking' ? si('Signing in…') : si('Sign In')}
          <i>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />}</i>
        </button>
      </form>
      <p className="tl-row">
        {si('Not a partner yet?')}
        <Link href="/register/partner">{si('Become a partner')}</Link>
      </p>
    </PartnerDoor>
  )
}
