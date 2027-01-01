'use client'

import { useCallback, useEffect, useState } from 'react'
import { CHANNEX_SERVERS, type ChannexServer, type ChannexStateDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from './styles'
import { AdminError, AdminNotice, AdminSkeleton } from './ui'
import { useA } from './words'

const PATH = '/admin/settings/channex'
const SERVER: Record<ChannexServer, string> = { staging: 'Testing', live: 'Live' }
const SOURCE = { database: 'Saved here', environment: 'From the server environment', none: 'Not set' }
const CHECK = { ok: 'It works', refused: 'Channex refuses this key', unreachable: 'Channex does not answer' }
const FIRST = [
  'Create a free account on the Channex testing site and confirm your email.',
  'Open Organisation, then API Keys, and press “Create new API Key”.',
  'Give it a name, for example Safar, and keep “Access to all properties” ticked: every partner gets a property of their own there.',
  'Copy the key at once: Channex shows it only one time.',
  'Below, choose “Testing”, paste the key and save. Safar tries it before keeping it.',
  'Sign in as a stay partner and open “Airbnb and Booking”: the login buttons are there.',
]
const THEN = [
  'Do the Channex certification: they watch Safar work on a call, then open the live site to you.',
  'Take a paid plan on the live site, create a key there in the same way, choose “Live” here and save it.',
]
const LINKS = [
  ['Open the Channex testing site', 'https://staging.channex.io'],
  ['Certification steps', 'https://docs.channex.io/api-v.1-documentation/pms-certification-tests'],
  ['Prices of Channex', 'https://channex.io/pricing'],
] as const

function Steps({ steps, from = 1 }: { steps: string[]; from?: number }) {
  const a = useA()
  return (
    <ol className="space-y-2.5">
      {steps.map((step, at) => (
        <li key={step} className="flex gap-3 text-sm leading-relaxed text-sneat-ink">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--admin-teal-rgb)/0.12)] text-xs font-semibold text-sneat-teal">{from + at}</span>
          <span>{a(step)}</span>
        </li>
      ))}
    </ol>
  )
}

/** The key that lets partners log in to Airbnb and Booking.com, and how to get it. */
export function ChannexKey() {
  const a = useA()
  const [state, setState] = useState<ChannexStateDto | null>(null)
  const [server, setServer] = useState<ChannexServer>('staging')
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      const next = await apiFetch<ChannexStateDto>(apiPath(PATH))
      setState(next)
      setServer(next.server)
    } catch {
      setMessage({ ok: false, text: a('Could not read the key state.') })
    }
  }, [a])
  useEffect(() => void load(), [load])

  async function change(init: RequestInit, done: string, failed: string) {
    setBusy(true)
    setMessage(null)
    try {
      setState(await apiFetch<ChannexStateDto>(apiPath(PATH), init))
      setKey('')
      setMessage({ ok: true, text: a(done) })
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error && !(error instanceof TypeError) ? a(error.message) : a(failed) })
    } finally {
      setBusy(false)
    }
  }
  const remove = () => {
    if (state?.partners && !window.confirm(a('Removing the key stops reservations for {n} connected partners. Remove it?', { n: state.partners }))) return
    void change({ method: 'DELETE' }, 'Key removed. Connected partners stop receiving reservations.', 'The key was not removed.')
  }

  return (
    <div className="mb-5 max-w-2xl">
      {message && (message.ok ? <AdminNotice>{message.text}</AdminNotice> : <AdminError message={message.text} />)}
      {!state ? (
        <AdminSkeleton rows={4} />
      ) : (
        <section className={cn(CARD, 'space-y-5 p-5')}>
          <div>
            <h2 className="text-base font-semibold text-sneat-ink">{a('Airbnb and Booking.com')}</h2>
            <p className="mt-1 text-sm leading-relaxed text-sneat-muted">{a('Airbnb and Booking.com do not give API keys to new websites. One key from Channex, a company they both approve, opens the two of them.')}</p>
          </div>

          <details open={!state.configured} className="rounded-md border border-sneat-line p-4">
            <summary className="cursor-pointer text-sm font-semibold text-sneat-ink">{a('How to get the key')}</summary>
            <div className="mt-4 space-y-4">
              <Steps steps={FIRST} />
              <p className="text-sm font-semibold text-sneat-ink">{a('To open it to real partners')}</p>
              <Steps steps={THEN} from={FIRST.length + 1} />
              <p className="text-xs leading-relaxed text-sneat-muted">{a('Testing connects to real Airbnb and Booking.com accounts. Use a listing you can change: its prices and dates will be replaced.')}</p>
              <div className="flex flex-wrap gap-2">{LINKS.map(([label, href]) => <a key={href} href={href} target="_blank" rel="noreferrer" className={BTN_OUTLINE}>{a(label)}</a>)}</div>
            </div>
          </details>

          <div className="text-sm text-sneat-muted">
            {state.configured ? (
              <>
                <p>{a('Current key: {masked} — {source}', { masked: state.masked, source: a(SOURCE[state.source]) })} · {a(SERVER[state.server])}</p>
                {state.check && <p className={cn('mt-1 font-medium', state.check === 'ok' ? 'text-sneat-teal' : 'text-sneat-red')}>{a(CHECK[state.check])}</p>}
                <p className="mt-1">{a('Connected partners: {n}', { n: state.partners })}</p>
                {state.problem && <p className="mt-1 break-words">{a('Last refused call: {call}', { call: state.problem.call })}<br /><bdi dir="ltr" className="text-xs">{state.problem.text}</bdi></p>}
              </>
            ) : (
              <p>{a('No key yet. Partners can only use calendar links.')}</p>
            )}
          </div>

          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); void change({ method: 'POST', body: JSON.stringify({ server, key }) }, 'Key saved. Partners now see the login buttons.', 'The key was not saved.') }}>
            <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
              <div>
                <label className={LABEL} htmlFor="channex-server">{a('Server')}</label>
                <select id="channex-server" className={INPUT} value={server} onChange={(event) => setServer(event.target.value as ChannexServer)}>{CHANNEX_SERVERS.map((one) => <option key={one} value={one}>{a(SERVER[one])}</option>)}</select>
              </div>
              <div>
                <label className={LABEL} htmlFor="channex-key">{a('Channex API key')}</label>
                <input id="channex-key" type="password" dir="ltr" autoComplete="off" spellCheck={false} maxLength={200} value={key} onChange={(event) => setKey(event.target.value)} className={INPUT} />
                <p className="mt-1 text-xs text-sneat-muted">{a('The saved key is never shown again: paste a new one to replace it.')}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" disabled={busy || key.trim().length < 12} className={BTN_TEAL}>{a(busy ? 'Trying the key…' : 'Save key')}</button>
              <button type="button" disabled={busy || state.source !== 'database'} onClick={remove} className={BTN_OUTLINE}>{a('Remove saved key')}</button>
            </div>
          </form>
        </section>
      )}
    </div>
  )
}
