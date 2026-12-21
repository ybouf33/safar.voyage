'use client'

import { useState, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import {
  ArrowRight,
  Compass,
  Eye,
  EyeOff,
  Heart,
  Lock,
  Mail,
  Plane,
  ShieldCheck,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { apiFetch, apiPath } from '@/lib/api'
import { safeNextFor } from '@/components/dash/roles'
import { DashLanguageSwitch } from '@/components/dash/i18n'
import { StarMark } from '@/components/landing/bits'
import { useSi } from './sign-in-i18n'

export function TravellerLogin() {
  const si = useSi()
  const router = useRouter()
  const params = useSearchParams()
  const [tab, setTab] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('traveller@demo.test')
  const [password, setPassword] = useState('safar-demo-2026')
  const [showPassword, setShowPassword] = useState(false)
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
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
        if (password.length < PASSWORD_MIN_LENGTH) {
          setError(si('Password must be at least {n} characters.', { n: PASSWORD_MIN_LENGTH }))
          setBusy(false)
          return
        }
        const me = await apiFetch<UserDto>(apiPath('/auth/traveller/register'), {
          method: 'POST',
          body: JSON.stringify({ email, password, name: name.trim() || undefined }),
        })
        router.replace(safeNextFor(params.get('next'), me.role))
        router.refresh()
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

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-[#fdf8f3] via-[#faeee3] to-[#f6e3d3] font-sans text-[#231914] antialiased">
      {/* Top-right Moroccan rosette watermark */}
      <StarMark
        className="pointer-events-none -end-16 -top-16 absolute h-80 w-80 text-[#c97c54]/10 sm:h-96 sm:w-96"
        aria-hidden="true"
      />

      {/* Bottom Marrakech medina & Koutoubia silhouette */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[28rem] opacity-55 [mask-image:linear-gradient(to_top,black_38%,transparent_100%)]"
        aria-hidden="true"
      >
        <Image
          src="/media/destinations/marrakech.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[35%_42%] saturate-[0.9] sepia-[0.12]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#faeee3]/45 via-transparent to-[#fdf8f3]/80" />
      </div>

      {/* Top navigation bar */}
      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-5 pt-6 sm:px-8 sm:pt-8">
        <Link href="/" className="group inline-flex items-center">
          <Image
            src="/logo-safar.png"
            alt="Safar"
            width={140}
            height={46}
            priority
            className="h-10 w-auto object-contain mix-blend-multiply"
          />
        </Link>

        <DashLanguageSwitch />
      </header>

      {/* Main 2-column content */}
      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-5 pb-10 pt-8 sm:px-8 lg:grid-cols-[1fr_440px] lg:gap-12 lg:pb-16 lg:pt-10">
        {/* Left column: headline & 3 trust pillars */}
        <div className="max-w-lg">
          <h1 className="font-serif text-4xl font-bold leading-[1.08] tracking-tight text-[#231914] sm:text-5xl">
            {si('Welcome back!')}
            <span className="mt-1 block text-[#d0642b]">{si('Continue your journey with Safar')}</span>
          </h1>
          <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#4b382d]/80 sm:text-base">
            {si('Explore Morocco, discover more, and create unforgettable memories.')}
          </p>

          <div className="mt-8 grid max-w-md grid-cols-3 divide-x divide-[#c97c54]/20">
            <div className="pe-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#fae6da] text-safar-clay">
                <Compass className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-xs font-bold text-[#231914]">{si('Discover')}</p>
              <p className="text-[11px] text-[#4b382d]/70">{si('Morocco')}</p>
            </div>
            <div className="px-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#fae6da] text-safar-clay">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-xs font-bold text-[#231914]">{si('Book with')}</p>
              <p className="text-[11px] text-[#4b382d]/70">{si('Confidence')}</p>
            </div>
            <div className="ps-4">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#fae6da] text-safar-clay">
                <Heart className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="mt-2.5 text-xs font-bold text-[#231914]">{si('Travel')}</p>
              <p className="text-[11px] text-[#4b382d]/70">{si('Together')}</p>
            </div>
          </div>
        </div>

        {/* Right column: white Login / Sign Up card */}
        <div className="rounded-[2rem] border border-white/90 bg-white/95 p-6 shadow-[0_32px_70px_-28px_rgba(120,65,35,0.28)] backdrop-blur-md sm:p-8">
          {/* Tabs */}
          <div className="grid grid-cols-2 border-b border-[#efe5dc]">
            <button
              type="button"
              onClick={() => {
                setTab('login')
                setError(null)
              }}
              className={cn(
                'pb-3 text-sm font-semibold transition-colors',
                tab === 'login'
                  ? 'border-b-2 border-[#d0642b] text-[#d0642b]'
                  : 'text-[#6c5b50] hover:text-[#231914]',
              )}
            >
              {si('Login')}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('signup')
                setError(null)
              }}
              className={cn(
                'pb-3 text-sm font-semibold transition-colors',
                tab === 'signup'
                  ? 'border-b-2 border-[#d0642b] text-[#d0642b]'
                  : 'text-[#6c5b50] hover:text-[#231914]',
              )}
            >
              {si('Sign Up')}
            </button>
          </div>

          <div className="mt-6">
            <h2 className="font-serif text-2xl font-bold tracking-tight text-[#231914]">
              {tab === 'login' ? si('Welcome back 👋') : si('Create your account')}
            </h2>
            <p className="mt-1 text-sm text-[#6c5b50]">
              {tab === 'login' ? si('Sign in to your account') : si('Start planning your Morocco trip')}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5" noValidate>
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {tab === 'signup' && (
              <div className="relative">
                <input
                  type="text"
                  autoComplete="name"
                  placeholder={si('Full name (optional)')}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-full border border-[#eadfd6] bg-[#fcfaf8] px-4 text-sm text-[#231914] outline-none transition placeholder:text-[#9c8c81] focus:border-[#d0642b] focus:bg-white"
                />
              </div>
            )}

            <div className="relative">
              <Mail
                className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c7a6e]"
                aria-hidden="true"
              />
              <input
                type="email"
                autoComplete="email"
                required
                placeholder={si('Email address')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11 w-full rounded-full border border-[#eadfd6] bg-[#fcfaf8] pe-4 ps-11 text-sm text-[#231914] outline-none transition placeholder:text-[#9c8c81] focus:border-[#d0642b] focus:bg-white"
              />
            </div>

            <div className="relative">
              <Lock
                className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c7a6e]"
                aria-hidden="true"
              />
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                required
                placeholder={si('Password')}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 w-full rounded-full border border-[#eadfd6] bg-[#fcfaf8] pe-11 ps-11 text-sm text-[#231914] outline-none transition placeholder:text-[#9c8c81] focus:border-[#d0642b] focus:bg-white"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? si('Hide password') : si('Show password')}
                className="absolute end-3.5 top-1/2 -translate-y-1/2 text-[#8c7a6e] hover:text-[#231914]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>

            {tab === 'login' && (
              <div className="flex items-center justify-between pt-0.5 text-xs">
                <label className="inline-flex cursor-pointer items-center gap-2 text-[#4b382d]">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-[#d8c7ba] accent-[#d0642b]"
                  />
                  <span>{si('Remember me')}</span>
                </label>
                <Link href="/forgot" className="font-semibold text-[#d0642b] hover:underline">
                  {si('Forgot password?')}
                </Link>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="group flex h-11 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#d86b2c] to-[#c45522] text-sm font-semibold text-white shadow-[0_14px_30px_-12px_rgba(208,100,43,0.9)] transition-opacity hover:opacity-95 disabled:opacity-60"
            >
              <span>
                {busy
                  ? tab === 'login'
                    ? si('Signing in…')
                    : si('Creating account…')
                  : tab === 'login'
                    ? si('Sign In')
                    : si('Create Account')}
              </span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3 text-[11px] text-[#8c7a6e]">
            <span className="h-px flex-1 bg-[#efe5dc]" aria-hidden="true" />
            <span>{si('or continue with')}</span>
            <span className="h-px flex-1 bg-[#efe5dc]" aria-hidden="true" />
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => setError(si('Social sign-in is coming soon. Please use email and password.'))}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#eadfd6] bg-white text-xs font-medium text-[#231914] transition-colors hover:bg-[#fcfaf8]"
            >
              <span className="font-bold text-[#ea4335]">G</span>
              <span>Google</span>
            </button>
            <button
              type="button"
              onClick={() => setError(si('Apple sign-in is coming soon. Please use email and password.'))}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#eadfd6] bg-white text-xs font-medium text-[#231914] transition-colors hover:bg-[#fcfaf8]"
            >
              <span className="font-bold"></span>
              <span>Apple</span>
            </button>
            <button
              type="button"
              onClick={() => document.querySelector<HTMLInputElement>('input[type="email"]')?.focus()}
              className="flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#eadfd6] bg-white text-xs font-medium text-[#231914] transition-colors hover:bg-[#fcfaf8]"
            >
              <Mail className="h-3.5 w-3.5 text-[#6c5b50]" aria-hidden="true" />
              <span>{si('Email')}</span>
            </button>
          </div>

          <p className="mt-5 text-center text-xs text-[#6c5b50]">
            {tab === 'login' ? si("Don't have an account?") : si('Already have an account?')}{' '}
            <button
              type="button"
              onClick={() => setTab(tab === 'login' ? 'signup' : 'login')}
              className="font-semibold text-[#d0642b] hover:underline"
            >
              {tab === 'login' ? si('Sign up') : si('Sign in')}
            </button>
          </p>

          <div className="mt-4 flex items-center justify-center gap-4 border-t border-[#f2e8df] pt-3.5 text-[11px] text-[#8c7a6e]">
            <Link href="/login/partner" className="hover:text-[#d0642b]">
              {si('Partner login')}
            </Link>
            <span aria-hidden="true">·</span>
            <Link href="/login/admin" className="hover:text-[#d0642b]">
              {si('Admin login')}
            </Link>
          </div>
        </div>
      </main>

      {/* Bottom dark security bar */}
      <footer className="relative z-10 mx-auto max-w-6xl px-5 pb-8 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#2c1f19]/95 via-[#3b2920]/90 to-[#2c1f19]/80 px-5 py-3.5 text-white shadow-lg backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d66d3e] text-[#e8875b]">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold">{si('Your data is secure with us')}</p>
              <p className="text-[11px] text-white/70">
                {si('We use industry-standard security to protect your information.')}
              </p>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
