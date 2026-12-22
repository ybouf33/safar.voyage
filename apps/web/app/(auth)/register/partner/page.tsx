'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { ArrowRight, Lock, Mail, User } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { CodeStep, isIntlPhone, requestPhoneCode } from '@/components/auth/phone-verify'
import { useSi } from '@/components/auth/sign-in-i18n'
import { homeFor } from '@/components/dash/roles'
import { useDash } from '@/components/dash/i18n'
import { PhoneField } from '@/components/landing/phone-field'

const FIELD =
  'h-12 w-full rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] text-[14px] font-semibold text-[#1e2139] outline-none transition placeholder:font-normal placeholder:text-[#a1a5b3] focus:border-[#f97316] focus:bg-white focus:ring-4 focus:ring-[#f97316]/10'
const ICON = 'pointer-events-none absolute start-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-[#fff1e6] text-safar-orangeInk'

/** Partner sign-up in two steps: details with a WhatsApp number, then the code sent to it. */
export default function PartnerRegisterPage() {
  const router = useRouter()
  const si = useSi()
  const { locale } = useDash()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [stage, setStage] = useState<'details' | 'code'>('details')
  const [error, setError] = useState<string | null>(null)
  const [codeError, setCodeError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const message = (caught: unknown, fallback: string) => (caught instanceof Error && caught.message ? si(caught.message) : si(fallback))

  async function sendCode(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (name.trim().length < 2) return setError(si('Please enter your full name.'))
    if (!isIntlPhone(phone)) return setError(si('Enter your WhatsApp number with its country code.'))
    if (password.length < PASSWORD_MIN_LENGTH) return setError(si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }))
    setBusy(true)
    try {
      await requestPhoneCode({ phone, email, locale })
      setCodeError(null)
      setStage('code')
    } catch (caught) {
      setError(message(caught, 'We could not send the WhatsApp code.'))
    } finally {
      setBusy(false)
    }
  }

  async function verify(code: string) {
    setCodeError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/partner/register'), {
        method: 'POST',
        body: JSON.stringify({ email, password, name: name.trim(), phone, code }),
      })
      router.replace(homeFor(me.role))
      router.refresh()
    } catch (caught) {
      setCodeError(message(caught, 'This code is not correct.'))
      setBusy(false)
    }
  }

  return (
    <div className="rounded-[30px] border border-[#f3e7de] bg-white p-6 shadow-[0_36px_80px_-44px_rgba(143,63,31,0.45)] sm:p-8">
      {stage === 'code' ? (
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
              setCodeError(message(caught, 'We could not send the WhatsApp code.'))
            }
          }}
          onBack={() => {
            setStage('details')
            setCodeError(null)
          }}
          t={si}
        />
      ) : (
        <div className="tw-step">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-safar-orangeInk">{si('Partner portal')}</p>
          <h1 className="mt-1 font-serif text-[26px] font-bold leading-tight text-[#1e2139]">{si('Create your account')}</h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[#6b7280]">
            {si('Riads, guides and drivers: open your inbox, answer requests and manage services.')}
          </p>

          <form onSubmit={sendCode} className="mt-5 space-y-3" noValidate>
            {error && (
              <div role="alert" className="rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-semibold text-red-700">
                {error}
              </div>
            )}
            <div className="relative">
              <span className={ICON}><User className="h-4 w-4" aria-hidden="true" /></span>
              <input type="text" autoComplete="organization" placeholder={si('Full name')} value={name} onChange={(e) => setName(e.target.value)} className={cn(FIELD, 'pe-4 ps-12')} />
            </div>
            <div className="relative">
              <span className={ICON}><Mail className="h-4 w-4" aria-hidden="true" /></span>
              <input type="email" autoComplete="email" required placeholder={si('Email address')} value={email} onChange={(e) => setEmail(e.target.value)} className={cn(FIELD, 'pe-4 ps-12')} />
            </div>
            <div>
              <PhoneField
                id="partner-phone"
                value={phone}
                onChange={(next) => {
                  setPhone(next)
                  setError(null)
                }}
                locale={locale}
                searchLabel={si('Search a country or code')}
                noResults={si('No country found')}
                inputClassName={cn(FIELD, 'px-4')}
              />
              <p className="mt-1 px-1 text-[11.5px] text-[#9ca3af]">{si('We will send a verification code to this number on WhatsApp.')}</p>
            </div>
            <div className="relative">
              <span className={ICON}><Lock className="h-4 w-4" aria-hidden="true" /></span>
              <input type="password" autoComplete="new-password" required placeholder={si('Password')} value={password} onChange={(e) => setPassword(e.target.value)} className={cn(FIELD, 'pe-4 ps-12')} />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-[14px] font-bold text-white shadow-[0_14px_28px_-12px_rgba(234,88,12,0.95)] transition-all active:scale-[0.98] disabled:opacity-60"
            >
              {busy ? si('Sending the code…') : si('Send the WhatsApp code')}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden="true" />
            </button>
          </form>

          <div className="mt-5 flex items-center justify-between border-t border-[#f3e7de] pt-4 text-[12.5px] font-semibold text-[#6b7280]">
            <Link href="/login/partner" className="hover:text-safar-orangeInk">{si('Partner login')}</Link>
            <Link href="/login/traveller?tab=signup" className="hover:text-safar-orangeInk">{si('Sign Up')}</Link>
          </div>
        </div>
      )}
    </div>
  )
}
