'use client'

import { useState, type FormEvent } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { ArrowRight, Building2, Eye, EyeOff, Lock, Mail, MessageSquare, Shield } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import { safeNextFor } from '@/components/dash/roles'
import { StarMark, ZelligePattern } from '@/components/landing/bits'

export function PartnerLogin() {
  const router = useRouter()
  const params = useSearchParams()
  const [email, setEmail] = useState('partner@demo.test')
  const [password, setPassword] = useState('safar-demo-2026')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/partner/login'), {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      router.replace(safeNextFor(params.get('next'), me.role))
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message ? caught.message : 'Invalid partner credentials.',
      )
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-[#f5efe8] font-sans text-[#1c1917] lg:grid-cols-[1.05fr_0.95fr]">
      {/* Left editorial terracotta showcase panel */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#231712] p-12 text-white lg:flex">
        <Image
          src="/media/destinations/essaouira.jpg"
          alt="Morocco Partner Portal"
          fill
          priority
          sizes="50vw"
          className="object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#8c3d1d]/90 via-[#2b1a12]/85 to-[#17110e]/95" />
        <ZelligePattern
          id="partner-login-zellige"
          className="pointer-events-none absolute -end-12 -top-12 h-80 w-80 text-white/10"
        />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3">
            <Image
              src="/logo-safar.png"
              alt="Safar"
              width={132}
              height={44}
              className="h-9 w-auto object-contain brightness-0 invert"
            />
            <span className="rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#f0a882]">
              Partners
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#f0a882]">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Partner Inbox
          </span>
          <h1 className="font-serif text-4xl font-bold leading-tight">
            Confirm requests, set your final price, and manage your services.
          </h1>
          <p className="text-sm leading-relaxed text-white/75">
            Built for Moroccan riads, local guides, and drivers. Zero listing fees, zero hidden commissions.
          </p>
          <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
            <MessageSquare className="h-5 w-5 shrink-0 text-[#f0a882]" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-white/85">
              Respond to traveller requests within 24 hours directly from your partner inbox.
            </p>
          </div>
        </div>

        <p className="relative z-10 text-xs text-white/50">© {new Date().getFullYear()} Safar. Partner Portal</p>
      </div>

      {/* Right clean form panel */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" className="font-serif text-2xl font-bold text-[#231914]">
              Safar Partners
            </Link>
            <Link href="/login/traveller" className="text-xs font-semibold text-safar-clay hover:underline">
              Traveller login
            </Link>
          </div>

          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-safar-clay">
            Partner Access
          </p>
          <h2 className="mt-2 font-serif text-3xl font-bold tracking-tight text-[#1c1917]">
            Sign in to your inbox
          </h2>
          <p className="mt-2 text-sm text-[#6c5b50]">
            Use the partner account email and password provided during onboarding.
          </p>

          <form onSubmit={submit} className="mt-7 space-y-4" noValidate>
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <div>
              <label htmlFor="partner-email" className="mb-1.5 block text-xs font-semibold text-[#3f3129]">
                Partner email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c7a6e]" />
                <input
                  id="partner-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="partner@riad.ma"
                  className="h-11 w-full rounded-xl border border-[#dfd3c7] bg-white pe-4 ps-10 text-sm outline-none transition focus:border-safar-clay"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="partner-password" className="block text-xs font-semibold text-[#3f3129]">
                  Password
                </label>
                <Link href="/forgot" className="text-xs font-semibold text-safar-clay hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8c7a6e]" />
                <input
                  id="partner-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="h-11 w-full rounded-xl border border-[#dfd3c7] bg-white pe-10 ps-10 text-sm outline-none transition focus:border-safar-clay"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="Toggle password"
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-[#8c7a6e]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-safar-clay text-sm font-semibold text-white transition-colors hover:bg-safar-clayDark disabled:opacity-60"
            >
              <span>{busy ? 'Signing in…' : 'Open Partner Inbox'}</span>
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </form>

          <div className="mt-8 flex items-center justify-between border-t border-[#e5dad0] pt-5 text-xs text-[#6c5b50]">
            <Link href="/login/traveller" className="hover:text-safar-clay">
              ← Traveller login
            </Link>
            <Link href="/login/admin" className="inline-flex items-center gap-1 hover:text-safar-clay">
              <Shield className="h-3.5 w-3.5" />
              Admin console
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
