'use client'

import { useCallback, useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminShell } from './shell'
import { ConfirmationsPanel, MessagesPanel } from './whatsapp-history'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT } from './styles'
import { useHub } from './kit'
import { useAgo, useTx } from './wa-i18n'
import { useA } from './words'
import {
  useWhatsappLive,
  type WhatsappConfirmationDto,
  type WhatsappMessageDto,
  type WhatsappSessionStatus,
} from './whatsapp-live'

type WhatsappSessionDto = {
  id: string
  sessionKey: string
  status: WhatsappSessionStatus
  phoneNumber: string | null
  pushName: string | null
  qrDataUrl: string | null
  lastError: string | null
  connectedAt: string | null
  updatedAt: string
  liveClientReady: boolean
  autoReconnect: boolean
}

type WhatsappStateDto = {
  session: WhatsappSessionDto
  messages: WhatsappMessageDto[]
  confirmations: WhatsappConfirmationDto[]
}

type SendMode = 'message' | 'confirm'

const STATUS_BADGE: Record<WhatsappSessionStatus, { label: string; className: string }> = {
  disconnected: { label: 'Disconnected', className: 'bg-sneat-tint text-sneat-muted' },
  connecting: { label: 'Connecting…', className: 'bg-amber-500/15 text-amber-400' },
  qr_ready: { label: 'Scan QR Code', className: 'bg-sky-500/15 text-sky-400' },
  connected: { label: 'Connected', className: 'bg-sneat-green/10 text-sneat-green' },
  error: { label: 'Error', className: 'bg-red-500/15 text-sneat-red' },
}

const CONFIRM_BADGE: Record<WhatsappConfirmationDto['status'], { label: string; className: string }> = {
  pending: { label: 'Waiting for reply', className: 'bg-amber-500/15 text-amber-400' },
  confirmed: { label: 'Confirmed', className: 'bg-sneat-green/10 text-sneat-green' },
  declined: { label: 'Declined', className: 'bg-red-500/15 text-sneat-red' },
  expired: { label: 'Expired', className: 'bg-sneat-tint text-sneat-muted' },
}

export function AdminWhatsappPage() {
  const tx = useTx()
  return <AdminShell>{() => <WhatsappContent />}</AdminShell>
}

function WhatsappContent() {
  const tx = useTx()
  const a = useA()
  const { ask } = useHub()
  const [state, setState] = useState<WhatsappStateDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [actionBusy, setActionBusy] = useState(false)
  const [sendBusy, setSendBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)

  const [mode, setMode] = useState<SendMode>('message')
  const [toNumber, setToNumber] = useState('+212600000000')
  const [message, setMessage] = useState('Hello from Safar! This is a WhatsApp test message.')
  const [question, setQuestion] = useState('Hello from Safar 👋 Can you confirm your booking for tomorrow?')
  const [kind, setKind] = useState<'test' | 'client' | 'partner'>('test')
  const [directionFilter, setDirectionFilter] = useState<'all' | 'inbound' | 'outbound'>('all')

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp'))
      setState(data)
    } catch (caught) {
      setFeedback({ tone: 'err', text: caught instanceof Error ? caught.message : 'Failed to load WhatsApp status.' })
    } finally {
      setLoading(false)
    }
  }, [])

  const live = useWhatsappLive((event) => {
    if (event.type === 'message') {
      setState((prev) =>
        prev && !prev.messages.some((m) => m.id === event.message.id)
          ? { ...prev, messages: [event.message, ...prev.messages] }
          : prev,
      )
    } else if (event.type === 'confirmation') {
      setState((prev) => {
        if (!prev) return prev
        const exists = prev.confirmations.some((c) => c.id === event.confirmation.id)
        return {
          ...prev,
          confirmations: exists
            ? prev.confirmations.map((c) => (c.id === event.confirmation.id ? event.confirmation : c))
            : [event.confirmation, ...prev.confirmations],
        }
      })
    } else if (event.type === 'status') {
      // The QR payload and timestamps are only in the full state.
      void load()
    }
  })

  useEffect(() => {
    void load()
  }, [load])

  // Safety poll: fast while pairing, slow once the live stream is up.
  const status = state?.session.status
  useEffect(() => {
    const pairing = status === 'connecting' || status === 'qr_ready'
    const ms = pairing ? 3000 : live ? 60_000 : 8000
    const timer = window.setInterval(() => void load(), ms)
    return () => window.clearInterval(timer)
  }, [status, live, load])

  async function handleDisconnect() {
    if (!(await ask({ title: a('Unlink this WhatsApp number?'), body: a('No message leaves or arrives until you scan a new QR code.'), yes: a('Unlink'), bad: true }))) return
    setActionBusy(true)
    setFeedback(null)
    try {
      const data = await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp/disconnect'), { method: 'POST' })
      setState(data)
      setFeedback({ tone: 'ok', text: tx('WhatsApp session disconnected.') })
    } catch (caught) {
      setFeedback({ tone: 'err', text: caught instanceof Error ? caught.message : 'Could not disconnect WhatsApp session.' })
    } finally {
      setActionBusy(false)
    }
  }

  async function handleSend(event: FormEvent) {
    event.preventDefault()
    setSendBusy(true)
    setFeedback(null)
    try {
      if (mode === 'confirm') {
        const res = await apiFetch<{ ok: boolean; confirmation: WhatsappConfirmationDto }>(apiPath('/admin/whatsapp/confirm'), {
          method: 'POST',
          body: JSON.stringify({ toNumber, question }),
        })
        setFeedback({
          tone: 'ok',
          text: a('Confirmation request sent to {number}. The answer appears below as soon as it arrives.', { number: res.confirmation.toNumber }),
        })
      } else {
        const endpoint = kind === 'test' ? '/admin/whatsapp/test' : '/admin/whatsapp/send'
        const res = await apiFetch<{ ok: boolean; message: WhatsappMessageDto }>(apiPath(endpoint), {
          method: 'POST',
          body: JSON.stringify({ toNumber, message, kind }),
        })
        setFeedback({ tone: 'ok', text: a('Message sent to {number}.', { number: res.message.toNumber }) })
      }
      await load()
    } catch (caught) {
      setFeedback({ tone: 'err', text: caught instanceof Error ? caught.message : 'Failed to send WhatsApp message.' })
      await load()
    } finally {
      setSendBusy(false)
    }
  }

  const session = state?.session
  const reconnecting = session?.status === 'connecting' && session.autoReconnect
  const badge = session
    ? reconnecting
      ? { label: tx('Reconnecting…'), className: STATUS_BADGE.connecting.className }
      : STATUS_BADGE[session.status]
    : STATUS_BADGE.disconnected
  const confirmations = state?.confirmations ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-sneat-ink">{a('Settings and test')}</h1>
          <p className="mt-1 text-sm text-sneat-muted">
            {tx('Link your WhatsApp once — it stays connected on the server, receives messages in real time and collects confirmations.')}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
              live ? 'bg-sneat-green/10 text-sneat-green' : 'bg-sneat-tint text-sneat-muted',
            )}
          >
            <span className={cn('h-2 w-2 rounded-full', live ? 'animate-pulse bg-sneat-green' : 'bg-sneat-faint')} />
            {live ? tx('Live') : tx('Syncing')}
          </span>
          <button type="button" onClick={() => void load()} className={BTN_OUTLINE} disabled={loading}>
            {tx('Refresh status')}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            'rounded-lg border px-4 py-3 text-sm font-medium',
            feedback.tone === 'ok'
              ? 'border-transparent bg-sneat-green/10 text-sneat-green'
              : 'border-transparent bg-sneat-red/10 text-sneat-red',
          )}
        >
          {feedback.text}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        {/* Link WhatsApp Card */}
        <section className={`${CARD} p-6`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-sneat-ink">{a('Linked phone')}</h2>
            <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', badge.className)}>{a(badge.label)}</span>
          </div>

          <p className="mt-2 text-xs leading-relaxed text-sneat-muted">
            {a('The link stays on the server and comes back by itself after a restart, so this page and your phone can be closed. It ends when you disconnect here or unlink the device on your phone.')}
          </p>

          {session?.status === 'connected' && (
            <div className="mt-5 rounded-xl border border-emerald-500/25 bg-sneat-green/10 p-4">
              <p className="text-sm font-semibold text-sneat-green">{tx('WhatsApp is linked and ready')}</p>
              <p className="mt-1 text-xs text-sneat-ink">
                {tx('Number:')} <strong dir="ltr">{session.phoneNumber ?? tx('Connected')}</strong>
                {session.pushName ? ` (${session.pushName})` : ''}
              </p>
              {session.connectedAt && (
                <p className="mt-1 text-xs text-sneat-muted">{a('Connected since {when}', { when: new Date(session.connectedAt).toLocaleString() })}</p>
              )}
            </div>
          )}

          {session?.status === 'qr_ready' && (
            <div className="mt-5 rounded-xl border border-sneat-line bg-sneat-tint p-5 text-center text-xs text-sneat-muted">
              {tx('QR code ready — open')} <strong>{tx('Link WhatsApp')}</strong> below to scan it.
            </div>
          )}

          {session?.status === 'connecting' && (
            <div className="mt-5 rounded-xl border border-sneat-line bg-sneat-tint p-5 text-center text-xs text-sneat-muted">
              {reconnecting
                ? tx('Connection dropped — reconnecting automatically. No action needed.')
                : tx('Starting the WhatsApp session… This can take 10–20 seconds.')}
            </div>
          )}

          {session?.lastError && (
            <div className="mt-4 rounded-lg border border-transparent bg-sneat-red/10 px-3.5 py-2.5 text-xs text-sneat-red">
              {session.lastError}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            {session?.status !== 'connected' && !reconnecting ? (
              <Link href="/admin/whatsapp/link" className={BTN_TEAL}>
                {session?.status === 'connecting' || session?.status === 'qr_ready' ? tx('Open Link WhatsApp Page') : tx('Link WhatsApp')}
              </Link>
            ) : null}
            {session && session.status !== 'disconnected' && (
              <button type="button" onClick={handleDisconnect} disabled={actionBusy} className={BTN_OUTLINE}>
                {actionBusy ? tx('Disconnecting…') : tx('Disconnect WhatsApp')}
              </button>
            )}
            <Link href="/admin/whatsapp/inbox" className={BTN_OUTLINE}>
              {tx('Received messages')}
            </Link>
          </div>
        </section>

        {/* Send Test / Confirmation Card */}
        <section className={`${CARD} p-6`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-sneat-ink">{a('Send a test')}</h2>
            <div className="flex items-center gap-1 rounded-lg bg-sneat-tint p-1 text-xs" role="group" aria-label={tx('Send mode')}>
              {(
                [
                  ['message', tx('Message')],
                  ['confirm', tx('Ask for confirmation')],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    'rounded-md px-3 py-1 font-medium transition-colors',
                    mode === value ? 'bg-sneat-card text-sneat-ink shadow-sm' : 'text-sneat-muted hover:text-sneat-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="mt-1 text-xs text-sneat-muted">
            {mode === 'confirm'
              ? tx('Sends a question the person answers in WhatsApp with 1 (confirm) or 2 (decline). Their answer is recorded here instantly.')
              : tx('Send a plain WhatsApp message. Every message is saved in the database.')}
          </p>

          <form onSubmit={handleSend} className="mt-5 space-y-4">
            <div className={cn('grid gap-4', mode === 'message' && 'sm:grid-cols-[1fr_150px]')}>
              <div>
                <label htmlFor="wa-number" className="mb-1.5 block text-xs font-medium text-sneat-ink">
                  {tx('Recipient WhatsApp Number')}
                </label>
                <input
                  id="wa-number"
                  type="text"
                  dir="ltr"
                  required
                  value={toNumber}
                  onChange={(e) => setToNumber(e.target.value)}
                  placeholder="+212600000000"
                  className={INPUT}
                />
              </div>
              {mode === 'message' ? (
                <div>
                  <label htmlFor="wa-kind" className="mb-1.5 block text-xs font-medium text-sneat-ink">
                    {tx('Message Type')}
                  </label>
                  <select
                    id="wa-kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as 'test' | 'client' | 'partner')}
                    className={INPUT}
                  >
                    <option value="test">{tx('Test')}</option>
                    <option value="client">{tx('Client')}</option>
                    <option value="partner">{tx('Partner')}</option>
                  </select>
                </div>
              ) : null}
            </div>

            {mode === 'message' ? (
              <div>
                <label htmlFor="wa-message" className="mb-1.5 block text-xs font-medium text-sneat-ink">
                  {tx('Message')}
                </label>
                <textarea
                  id="wa-message"
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className={`${INPUT} !h-auto py-2.5`}
                />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="wa-question" className="mb-1.5 block text-xs font-medium text-sneat-ink">
                    {tx('Question to confirm')}
                  </label>
                  <textarea
                    id="wa-question"
                    rows={5}
                    required
                    maxLength={1500}
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    className={`${INPUT} !h-auto py-2.5`}
                  />
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-medium text-sneat-ink">{tx('What they receive')}</p>
                  <div className="rounded-lg bg-[#0b141a] p-3">
                    {/* WhatsApp poll bubble: the person taps an option to answer. */}
                    <div className="ms-auto max-w-[95%] rounded-lg rounded-tr-none bg-[#005c4b] px-3 py-2.5 text-[#e9edef]">
                      <p className="whitespace-pre-wrap break-words text-[13px] font-semibold leading-snug">
                        {question.trim().length > 250 ? 'Do you confirm?' : question.trim() || '…'}
                      </p>
                      <p className="mt-0.5 text-xs text-[#e9edef]/60">{tx('Select one')}</p>
                      {['✅ Confirm', '❌ Decline'].map((option) => (
                        <div key={option} className="mt-2 flex items-center gap-2.5">
                          <span className="h-[18px] w-[18px] shrink-0 rounded-full border-2 border-[#e9edef]/60" />
                          <span className="flex-1 text-[13px]">{option}</span>
                          <span className="text-xs text-[#e9edef]/60">0</span>
                        </div>
                      ))}
                      <div className="mt-2.5 border-t border-white/10 pt-2 text-center text-[12px] font-medium text-[#53bdeb]">
                        {tx('View votes')}
                      </div>
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-sneat-faint">
                    {tx('They tap Confirm or Decline in the chat. Typed answers still work: 1 / 2, yes / no, oui / non, نعم / لا.')}
                  </p>
                </div>
              </div>
            )}

            <button type="submit" disabled={sendBusy} className={BTN_TEAL}>
              {sendBusy
                ? tx('Sending…')
                : mode === 'confirm'
                  ? tx('Send confirmation request')
                  : kind === 'test'
                    ? tx('Send Test Message')
                    : tx('Send WhatsApp Message')}
            </button>
          </form>
        </section>
      </div>

      <ConfirmationsPanel items={confirmations} onFeedback={setFeedback} />
      <MessagesPanel items={state?.messages ?? []} onFeedback={setFeedback} />
    </div>
  )
}
