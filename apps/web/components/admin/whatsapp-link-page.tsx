'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminShell } from './shell'
import { BTN_OUTLINE, BTN_TEAL, CARD } from './styles'
import { useAgo, useTx } from './wa-i18n'

type SessionStatus = 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'error'

type WhatsappSessionDto = {
  id: string
  sessionKey: string
  status: SessionStatus
  phoneNumber: string | null
  pushName: string | null
  qrDataUrl: string | null
  lastError: string | null
  connectedAt: string | null
  updatedAt: string
  liveClientReady: boolean
}

type WhatsappStateDto = { session: WhatsappSessionDto; messages: unknown[] }

const BADGE: Record<SessionStatus, { label: string; className: string }> = {
  disconnected: { label: 'Disconnected', className: 'bg-sneat-tint text-sneat-muted' },
  connecting: { label: 'Starting browser…', className: 'bg-amber-500/15 text-amber-400' },
  qr_ready: { label: 'Ready to scan', className: 'bg-sky-500/15 text-sky-400' },
  connected: { label: 'Connected', className: 'bg-emerald-500/15 text-emerald-400' },
  error: { label: 'Error', className: 'bg-red-500/15 text-red-400' },
}

export function WhatsappLinkPage() {
  const tx = useTx()
  return (
    <AdminShell>
      {() => <LinkContent />}
    </AdminShell>
  )
}

function LinkContent() {
  const tx = useTx()
  const [state, setState] = useState<WhatsappStateDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const started = useRef(false)

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp'))
      setState(data)
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Failed to load WhatsApp status.',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  const start = useCallback(async () => {
    setStarting(true)
    setFeedback(null)
    try {
      await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp/connect'), { method: 'POST' })
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Could not start the WhatsApp session.',
      })
    } finally {
      setStarting(false)
      await load()
    }
  }, [load])

  useEffect(() => {
    if (started.current) return
    started.current = true
    void start()
  }, [start])

  // Poll while the browser boots or a QR code is waiting to be scanned.
  useEffect(() => {
    const status = state?.session.status
    if (status !== 'connecting' && status !== 'qr_ready') return
    const timer = window.setInterval(() => void load(), 2000)
    return () => window.clearInterval(timer)
  }, [state?.session.status, load])

  async function restart() {
    setStarting(true)
    setFeedback(null)
    try {
      await apiFetch(apiPath('/admin/whatsapp/disconnect'), { method: 'POST' })
      await load()
      await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp/connect'), { method: 'POST' })
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Could not regenerate the QR code.',
      })
    } finally {
      setStarting(false)
      await load()
    }
  }

  async function disconnect() {
    setStarting(true)
    setFeedback(null)
    try {
      await apiFetch(apiPath('/admin/whatsapp/disconnect'), { method: 'POST' })
      await load()
      setFeedback({ tone: 'ok', text: tx('WhatsApp session disconnected.') })
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Could not disconnect WhatsApp.',
      })
    } finally {
      setStarting(false)
      await load()
    }
  }

  const session = state?.session
  const status = session?.status ?? 'disconnected'
  const badge = BADGE[status]
  const qrReady = status === 'qr_ready' && Boolean(session?.qrDataUrl)
  const ageSec = session ? Math.max(0, Math.round((Date.now() - new Date(session.updatedAt).getTime()) / 1000)) : 0
  const slowLaunch = status === 'connecting' && ageSec > 45

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/whatsapp" className="text-xs font-medium text-sneat-teal hover:underline">
            ← WhatsApp settings
          </Link>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-sneat-ink">
            {tx('Link WhatsApp — scan this code')}
          </h1>
          <p className="mt-1 text-sm text-sneat-muted">
            {tx('This tab stays open while you scan. Keep it visible until WhatsApp says the device is linked.')}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className={cn('rounded-full px-3 py-1 text-xs font-semibold', badge.className)}>
            {tx(badge.label)}
          </span>
          <button type="button" onClick={() => void load()} className={BTN_OUTLINE} disabled={loading}>
            {tx('Refresh')}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            'rounded-lg border px-4 py-3 text-sm font-medium',
            feedback.tone === 'ok'
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
              : 'border-red-500/30 bg-red-500/10 text-red-400',
          )}
        >
          {feedback.text}
        </div>
      )}

      <section className={`${CARD} p-6`}>
        {status === 'connected' && (
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-5">
            <p className="text-sm font-semibold text-emerald-400">{tx('WhatsApp is linked and ready')}</p>
            <p className="mt-1 text-xs text-sneat-ink">
              {tx('Number:')} <strong dir="ltr">{session?.phoneNumber ?? tx('Connected')}</strong>
              {session?.pushName ? ` (${session.pushName})` : ''}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link href="/admin" className={BTN_TEAL}>
                {tx('Back to dashboard')}
              </Link>
              <button type="button" onClick={() => void disconnect()} disabled={starting} className={BTN_OUTLINE}>
                {starting ? tx('Disconnecting…') : tx('Disconnect')}
              </button>
            </div>
          </div>
        )}

        {qrReady && session?.qrDataUrl && (
          <div className="flex flex-col items-center rounded-xl border border-sneat-line bg-white p-6 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={
                session.qrDataUrl.startsWith('data:image')
                  ? session.qrDataUrl
                  : `https://api.qrserver.com/v1/create-qr-code/?size=288x288&data=${encodeURIComponent(session.qrDataUrl)}`
              }
              alt="WhatsApp link QR code"
              className="h-72 w-72 rounded-lg object-contain"
            />
            <p className="mt-4 text-sm font-medium text-[#1c1917]">
              {tx('On your phone: WhatsApp → Settings → Linked devices → Link a device → point the camera at this code.')}
            </p>
            <p className="mt-1 text-xs text-sneat-muted">
              {tx('The code rotates on its own. If it expires, use “New QR code” below.')}
            </p>
          </div>
        )}

        {!qrReady && status !== 'connected' && (
          <div className="rounded-xl border border-sneat-line bg-sneat-tint p-8 text-center">
            <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-sneat-teal/30 border-t-sneat-teal" />
            <p className="mt-4 text-sm font-medium text-sneat-ink">
              {status === 'connecting'
                ? slowLaunch
                  ? tx('Still launching the browser… this is taking longer than usual.')
                  : tx('Launching the WhatsApp browser and generating a QR code…')
                : 'Not started yet.'}
            </p>
            <p className="mt-1 text-xs text-sneat-muted">
              {tx('First launch can take up to a minute while Chromium boots. This tab will show the code automatically.')}
            </p>
            {session?.lastError && (
              <p className="mt-3 break-words rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                {session.lastError}
              </p>
            )}
          </div>
        )}

        {status === 'error' && session?.lastError && (
          <div className="mt-5 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-400">
            {session.lastError}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {status !== 'connected' && (
            <button
              type="button"
              onClick={() => void (status === 'qr_ready' ? restart() : start())}
              disabled={starting}
              className={BTN_TEAL}
            >
              {starting ? 'Working…' : status === 'qr_ready' ? tx('New QR code') : tx('Start linking')}
            </button>
          )}
          {status === 'connecting' || status === 'qr_ready' ? (
            <button type="button" onClick={() => void disconnect()} disabled={starting} className={BTN_OUTLINE}>
              {starting ? tx('Stopping…') : tx('Stop & reset')}
            </button>
          ) : null}
        </div>
      </section>

      <section className={`${CARD} p-6`}>
        <h2 className="text-base font-semibold text-sneat-ink">{tx('What happens next')}</h2>
        <ol className="mt-3 space-y-2 text-xs leading-relaxed text-sneat-muted">
          <li>1. Keep this tab open and unlocked.</li>
          <li>2. On your phone open WhatsApp → Settings → Linked devices → Link a device.</li>
          <li>3. Scan the QR code above. WhatsApp flips to “Connected” on its own — no need to refresh.</li>
          <li>4. Once connected you can send test and client messages from the main WhatsApp page.</li>
        </ol>
      </section>
    </div>
  )
}
