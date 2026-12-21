'use client'

import { useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { UserDto } from '@safar/shared'
import { PASSWORD_MIN_LENGTH } from '@safar/shared'
import { ArrowRight, Lock, Mail, User } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import { homeFor } from '@/components/dash/roles'

export default function PartnerRegisterPage() {
  const router = useRouter()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (password.length < PASSWORD_MIN_LENGTH) {
      setError(`Password must be at least ${PASSWORD_MIN_LENGTH} characters.`)
      return
    }
    setError(null)
    setBusy(true)
    try {
      const me = await apiFetch<UserDto>(apiPath('/auth/partner/register'), {
        method: 'POST',
        body: JSON.stringify({ email, password, name: name.trim() || undefined }),
      })
      router.replace(homeFor(me.role))
      router.refresh()
    } catch (caught) {
      setError(
        caught instanceof Error && caught.message ? caught.message : 'Could not create partner account.',
      )
      setBusy(false)
    }
  }

  return (
    <div className="rounded-2xl border border-dash-line bg-dash-card p-6 shadow-[0_8px_30px_rgba(26,23,18,0.06)] sm:p-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-safar-clay">
        Partner Registration
      </p>
      <h1 className="mt-2 font-serif text-2xl font-bold tracking-tight text-dash-ink">
        Create a Partner Account
      </h1>
      <p className="mt-1.5 text-sm leading-relaxed text-dash-muted">
        Register to manage your riad, tour, or transport services on Safar.
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="relative">
          <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dash-muted" />
          <input
            type="text"
            placeholder="Business or contact name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-11 w-full rounded-xl border border-dash-line bg-white pe-4 ps-10 text-sm outline-none focus:border-safar-clay"
          />
        </div>

        <div className="relative">
          <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dash-muted" />
          <input
            type="email"
            required
            placeholder="partner@riad.ma"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full rounded-xl border border-dash-line bg-white pe-4 ps-10 text-sm outline-none focus:border-safar-clay"
          />
        </div>

        <div className="relative">
          <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-dash-muted" />
          <input
            type="password"
            required
            placeholder="Password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-xl border border-dash-line bg-white pe-4 ps-10 text-sm outline-none focus:border-safar-clay"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="group flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-safar-clay text-sm font-semibold text-white transition-colors hover:bg-safar-clayDark disabled:opacity-60"
        >
          <span>{busy ? 'Creating account…' : 'Register as Partner'}</span>
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between border-t border-dash-line pt-4 text-xs text-dash-muted">
        <Link href="/login/partner" className="hover:text-safar-clay">
          Already a partner? Sign in
        </Link>
        <Link href="/register" className="hover:text-safar-clay">
          Traveller sign up
        </Link>
      </div>
    </div>
  )
}
