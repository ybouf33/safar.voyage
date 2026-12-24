'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Eye, EyeOff, LoaderCircle, Lock, UserRound } from 'lucide-react'
import { PASSWORD_MIN_LENGTH, type InviteLookDto, type UserDto } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { homeFor } from '@/components/dash/roles'
import { placeName } from '@/components/landing/home/names'
import { KIND } from '@/components/modules/labels'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { PlainFrame } from './auth-frame'
import { InviteForm } from './forms'
import { PartnerDoor } from './partner-door'
import { useSi } from './sign-in-i18n'

/**
 * What an invite link opens. A partner comes from the message on his WhatsApp: his pass is already
 * made out in the name of his business, and he only chooses a password. An admin gets the plain form.
 */
export function Invite({ token }: { token: string }) {
  const si = useSi()
  const router = useRouter()
  const { locale } = useDash()
  const id = useId()
  /** Null once the link turned out to be used or over. */
  const [look, setLook] = useState<InviteLookDto | null | undefined>(undefined)
  const [offline, setOffline] = useState(false)
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [shown, setShown] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState<'idle' | 'asking' | 'in'>('idle')
  const busy = stage !== 'idle'

  const [round, setRound] = useState(0)
  useEffect(() => {
    let gone = false
    setOffline(false)
    apiFetch<InviteLookDto>(apiPath('/auth/invites/look'), { method: 'POST', body: JSON.stringify({ token }) })
      .then((next) => !gone && setLook(next))
      .catch((caught) => {
        if (gone) return
        if (caught instanceof ApiError && caught.status === 400) setLook(null)
        else setOffline(true)
      })
    return () => {
      gone = true
    }
  }, [token, round])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError(null)
    if (name.trim().length < 2) return setError(si('Please enter your full name.'))
    if (password.length < PASSWORD_MIN_LENGTH) return setError(si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }))
    setStage('asking')
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/invites/accept'), { method: 'POST', body: JSON.stringify({ token, name: name.trim(), password }) })
      setStage('in')
      router.replace(homeFor(me.role))
      router.refresh()
    } catch (caught) {
      setError(caught instanceof ApiError ? si(caught.message) : si('Connection lost. Please try again.'))
      setStage('idle')
    }
  }

  if (look && look.role !== 'partner')
    return (
      <PlainFrame>
        <InviteForm token={token} />
      </PlainFrame>
    )

  const partner = look?.partner
  return (
    <PartnerDoor
      page="login"
      pass={{
        name: partner?.name ?? si('Your business'),
        line: partner ? [partner.kind && si(KIND[partner.kind].label), placeName(partner.city, locale)].filter(Boolean).join(' · ') : si('Requests, calendar and offer'),
      }}
      open={stage === 'in'}
      points={[si('Every request with its dates, guests and price'), si('Your answer reaches the traveller at once'), si('Your calendar and your offer in one place')]}
      foot={<Link href="/login/partner">{si('Partner login')}</Link>}
    >
      {look === undefined ? (
        offline ? (
          <>
            <h1>{si('We could not open your link')}</h1>
            <p className="tl-lead">{si('Connection lost. Please try again.')}</p>
            <button type="button" className="tl-go" onClick={() => setRound(round + 1)}>{si('Try again')}</button>
          </>
        ) : (
          <p className="tl-lead" role="status">{si('Opening your link…')}</p>
        )
      ) : look === null ? (
        <>
          <h1>{si('This link no longer works')}</h1>
          <p className="tl-lead">{si('It was used already, or its 7 days are over. If you have chosen your password, sign in. If not, apply again to get a new link.')}</p>
          <Link href="/login/partner" className="tl-go">{si('Sign In')}</Link>
          <p className="tl-row"><Link href="/register/partner">{si('Become a partner')}</Link></p>
        </>
      ) : (
        <>
          <h1>{si('Choose your password')}</h1>
          <p className="tl-lead">
            {si('You will sign in with')} <bdi dir="ltr">{look.email}</bdi>
          </p>
          <form onSubmit={submit} noValidate>
            {error && (
              <div role="alert" className="tl-error">
                <AlertCircle size={18} aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}
            {/* Read by password managers, so the password is saved under the right email. */}
            <input type="email" autoComplete="username" value={look.email} readOnly hidden />
            <div className="tl-field">
              <label htmlFor={`${id}name`}>{si('Full name')}</label>
              <div className="tl-box">
                <UserRound size={18} aria-hidden="true" />
                <input id={`${id}name`} autoComplete="name" maxLength={120} placeholder={si('Your full name')} value={name} onChange={(event) => setName(event.target.value)} />
              </div>
            </div>
            <div className="tl-field">
              <label htmlFor={`${id}password`}>{si('Password')}</label>
              <div className="tl-box">
                <Lock size={18} aria-hidden="true" />
                <input id={`${id}password`} type={shown ? 'text' : 'password'} autoComplete="new-password" maxLength={128} placeholder={si('At least {n} characters', { n: PASSWORD_MIN_LENGTH })} value={password} onChange={(event) => setPassword(event.target.value)} />
                <button type="button" className="sd-icon" onClick={() => setShown(!shown)} aria-label={si(shown ? 'Hide password' : 'Show password')} aria-pressed={shown}>
                  {shown ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </div>
            </div>
            <button type="submit" className="tl-go" disabled={busy}>
              {busy ? si('Opening your space…') : si('Open my partner space')}
              <i>{busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />}</i>
            </button>
          </form>
        </>
      )}
    </PartnerDoor>
  )
}
