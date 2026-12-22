'use client'

import { useState, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { ArrowRight, Compass, Eye, EyeOff, Heart, Lock, Mail, ShieldCheck, UserRound } from 'lucide-react'
import { cn } from '@/lib/utils'
import { apiFetch, apiPath } from '@/lib/api'
import { safeNextFor } from '@/components/dash/roles'
import { DashLanguageSwitch, useDash } from '@/components/dash/i18n'
import { PhoneField } from '@/components/landing/phone-field'
import { CodeStep, isIntlPhone, requestPhoneCode } from './phone-verify'
import { useCities } from '@/components/dash/use-cities'
import { useSi } from './sign-in-i18n'

export function TravellerLogin() {
  const si = useSi()
  const router = useRouter()
  const params = useSearchParams()
  const { locale } = useDash()
  const [tab, setTab] = useState<'login' | 'signup'>(() => (params.get('tab') === 'signup' ? 'signup' : 'login'))
  const [phone, setPhone] = useState('')
  const [stage, setStage] = useState<'details' | 'code'>('details')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // The WhatsApp send itself failed: the traveller needs a way forward on screen.
  const [sendFailed, setSendFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const { cities } = useCities()
  const backdrop = cities.find((c) => c.image && /marrakech/i.test(c.city)) ?? cities.find((c) => c.image && !c.comingSoon)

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
  const field =
    'h-12 w-full rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] text-[14px] font-semibold text-[#1e2139] outline-none transition placeholder:font-normal placeholder:text-[#a1a5b3] focus:border-[#f97316] focus:bg-white focus:ring-4 focus:ring-[#f97316]/10'
  const iconTile = 'pointer-events-none absolute start-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-xl bg-[#fff1e6] text-safar-orangeInk'

  const form = (
    <>
      {/* Liquid tabs: an orange lens slides between Login and Sign up. */}
      <div role="tablist" className="tw-glass relative grid grid-cols-2 rounded-full p-1">
        <span
          aria-hidden="true"
          className="absolute inset-y-1 start-1 w-[calc(50%-0.25rem)] rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] shadow-[0_10px_20px_-10px_rgba(234,88,12,0.9)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.3,0.64,1)] rtl:-scale-x-100"
          style={{ transform: tab === 'signup' ? 'translateX(100%)' : 'translateX(0)' }}
        />
        {(['login', 'signup'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => switchTab(key)}
            className={cn('relative z-10 h-10 rounded-full text-[13.5px] font-bold transition-colors duration-300', tab === key ? 'text-white' : 'text-[#6b7280] hover:text-[#1e2139]')}
          >
            {key === 'login' ? si('Login') : si('Sign Up')}
          </button>
        ))}
      </div>

      {/* How a trip actually reaches a traveller: no account needed for the link itself.
          It sits above the branches, so no tab or stage can hide it (finding 55). */}
      <p className="mt-3 text-[12.5px] leading-snug text-[#6b7280]">
        {si('Accounts open with the WhatsApp confirmation we send to your number. Your trips appear here after your first plan, and the trip link works without an account: we send it on WhatsApp, so you can open your plan from there.')}
      </p>

      {tab === 'signup' && stage === 'code' ? (
        <div className="mt-5">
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
        </div>
      ) : (
      <div key={tab} className="tw-step mt-5">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-safar-orangeInk">{tab === 'login' ? si('Welcome back!') : si('Start planning your Morocco trip')}</p>
        <h2 className="mt-1 font-serif text-[26px] font-bold leading-tight text-[#1e2139]">
          {tab === 'login' ? si('Sign in to your account') : si('Create your account')}
        </h2>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
          {error && (
            <div role="alert" className="rounded-[18px] border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] font-semibold text-red-700">
              {error}
              {sendFailed && (
                <p className="mt-1.5 font-medium">
                  {si('You can still plan a trip and open it from the link we send on WhatsApp.')}
                </p>
              )}
            </div>
          )}

          {tab === 'signup' && (
            <div className="relative">
              <span className={iconTile}><UserRound className="h-4 w-4" aria-hidden="true" /></span>
              <input type="text" autoComplete="name" placeholder={si('Full name')} value={name} onChange={(e) => setName(e.target.value)} className={cn(field, 'pe-4 ps-12')} />
            </div>
          )}

          <div className="relative">
            <span className={iconTile}><Mail className="h-4 w-4" aria-hidden="true" /></span>
            <input type="email" autoComplete="email" required placeholder={si('Email address')} value={email} onChange={(e) => setEmail(e.target.value)} className={cn(field, 'pe-4 ps-12')} />
          </div>

          {tab === 'signup' && (
            <div>
              <PhoneField
                id="signup-phone"
                value={phone}
                onChange={(next) => {
                  setPhone(next)
                  setError(null)
                }}
                locale={locale}
                searchLabel={si('Search a country or code')}
                noResults={si('No country found')}
                inputClassName={cn(field, 'px-4')}
              />
              <p className="mt-1 px-1 text-[11.5px] text-[#9ca3af]">{si('We will send a verification code to this number on WhatsApp.')}</p>
            </div>
          )}

          <div className="relative">
            <span className={iconTile}><Lock className="h-4 w-4" aria-hidden="true" /></span>
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              required
              placeholder={si('Password')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={cn(field, 'pe-12 ps-12')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? si('Hide password') : si('Show password')}
              className="absolute end-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-[#6b7280] transition-colors hover:bg-[#fff1e6] hover:text-safar-orangeInk"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {tab === 'login' && (
            <div className="flex items-center justify-between px-1 text-[12.5px]">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-[#4b5563]">
                <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 rounded accent-[#ea580c]" />
                <span>{si('Remember me')}</span>
              </label>
              <Link href="/forgot" className="font-bold text-safar-orangeInk hover:underline">
                {si('Forgot password?')}
              </Link>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="group flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c] text-[14px] font-bold text-white shadow-[0_14px_28px_-12px_rgba(234,88,12,0.95)] transition-all hover:-translate-y-px active:scale-[0.98] disabled:opacity-60"
          >
            <span>
              {busy ? (tab === 'login' ? si('Signing in…') : si('Sending the code…')) : tab === 'login' ? si('Sign In') : si('Send the WhatsApp code')}
            </span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180" aria-hidden="true" />
          </button>
        </form>
      </div>
      )}

      <div className="my-4 flex items-center gap-3 text-[11px] font-semibold text-[#9ca3af]">
        <span className="h-px flex-1 bg-[#f0e4da]" aria-hidden="true" />
        <span>{si('or continue with')}</span>
        <span className="h-px flex-1 bg-[#f0e4da]" aria-hidden="true" />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setError(si('Social sign-in is coming soon. Please use email and password.'))}
          className="flex h-11 items-center justify-center gap-2 rounded-full border border-[#f0e4da] bg-white text-[13px] font-bold text-[#1e2139] transition-all hover:border-[#f7c7a4] active:scale-[0.97]"
        >
          <span className="font-extrabold text-[#ea4335]">G</span>
          Google
        </button>
        <button
          type="button"
          onClick={() => setError(si('Apple sign-in is coming soon. Please use email and password.'))}
          className="flex h-11 items-center justify-center gap-2 rounded-full border border-[#f0e4da] bg-white text-[13px] font-bold text-[#1e2139] transition-all hover:border-[#f7c7a4] active:scale-[0.97]"
        >
          <span className="font-extrabold"></span>
          Apple
        </button>
      </div>

      <p className="mt-4 text-center text-[12.5px] text-[#6b7280]">
        {tab === 'login' ? si("Don't have an account?") : si('Already have an account?')}{' '}
        <button type="button" onClick={() => switchTab(tab === 'login' ? 'signup' : 'login')} className="font-bold text-safar-orangeInk hover:underline">
          {tab === 'login' ? si('Sign up') : si('Sign in')}
        </button>
      </p>

      <div className="mt-3 flex items-center justify-center gap-3 text-[11.5px] font-semibold text-[#9ca3af]">
        <Link href="/login/partner" className="hover:text-safar-orangeInk">{si('Partner login')}</Link>
        <span aria-hidden="true">·</span>
        <Link href="/login/admin" className="hover:text-[#ea580c]">{si('Admin login')}</Link>
      </div>
    </>
  )

  const pillars = [
    { Icon: Compass, title: si('Discover'), sub: si('Morocco') },
    { Icon: ShieldCheck, title: si('Book with'), sub: si('Confidence') },
    { Icon: Heart, title: si('Travel'), sub: si('Together') },
  ]

  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-[radial-gradient(900px_600px_at_85%_10%,rgba(249,115,22,0.45),transparent_60%),radial-gradient(800px_600px_at_10%_100%,rgba(253,186,116,0.35),transparent_60%),linear-gradient(160deg,#1e2139,#2a1f2e_55%,#5a2a14)] font-sans text-[#1e2139] antialiased">
      {/* Backdrop: a city photo, like the planner's map behind its sheet. */}
      {backdrop ? (
        <Image src={backdrop.image} alt="" fill priority sizes="100vw" className="object-cover" style={{ objectPosition: backdrop.focus || 'center' }} />
      ) : null}
      <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-[#0f1424]/70 via-[#0f1424]/20 to-[#0f1424]/55 lg:bg-gradient-to-r lg:from-[#0f1424]/80 lg:via-[#0f1424]/35 lg:to-transparent" />

      <header className="relative z-40 mx-auto flex max-w-6xl items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] sm:px-8 sm:pt-7">
        <Link href="/" className="inline-flex items-center">
          <Image src="/logo-safar.png" alt="Safar" width={240} height={80} priority className="h-14 w-auto object-contain brightness-0 invert drop-shadow-[0_2px_8px_rgba(0,0,0,0.35)] sm:h-16" />
        </Link>
        <DashLanguageSwitch tone="glass" />
      </header>

      <main className="relative z-10 mx-auto grid min-h-[calc(100dvh-5rem)] max-w-6xl items-end gap-10 lg:grid-cols-[1fr_460px] lg:items-center lg:px-8 lg:pb-12">
        {/* Headline over the photo */}
        <div className="tw-step px-5 pb-4 pt-10 text-white lg:px-0 lg:pb-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#fdba74]">Safar · {si('Morocco')}</p>
          <h1 className="mt-2 max-w-xl font-serif text-[34px] font-bold leading-[1.05] sm:text-[48px]">
            {si('Continue your journey with Safar')}
          </h1>
          <p className="mt-3 max-w-md text-[14.5px] leading-relaxed text-white/80 max-sm:hidden">
            {si('Explore Morocco, discover more, and create unforgettable memories.')}
          </p>
          <div className="mt-6 flex flex-wrap gap-2 max-sm:hidden">
            {pillars.map(({ Icon, title, sub }) => (
              <span key={title} className="inline-flex items-center gap-2 py-1.5 pe-3 text-[12.5px] font-bold">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-[#fb923c] to-[#ea580c]"><Icon className="h-3.5 w-3.5" aria-hidden="true" /></span>
                {title} {sub}
              </span>
            ))}
          </div>
        </div>

        {/* Phone: a glass bottom sheet, as in the planner steps. Desktop: a floating glass card. */}
        <section className="pp-sheet max-sm:tw-sheet-glass relative rounded-t-[30px] px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2 sm:mx-auto sm:mb-10 sm:w-full sm:max-w-[460px] sm:rounded-[30px] sm:bg-white/95 sm:p-7 sm:shadow-[0_40px_80px_-40px_rgba(15,20,36,0.8)] sm:backdrop-blur-xl lg:mb-0">
          <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#e7dcd3] sm:hidden" aria-hidden="true" />
          {form}
          <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-[#9ca3af]">
            <ShieldCheck className="h-3.5 w-3.5 text-safar-orangeInk" aria-hidden="true" />
            {si('Your data is secure with us')}
          </p>
        </section>
      </main>
    </div>
  )
}
