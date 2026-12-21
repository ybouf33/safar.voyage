'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminShell } from './shell'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT } from './styles'
import { useAgo, useTx } from './wa-i18n'
import { markWhatsappRead, useWhatsappLive, useWhatsappRead, type WhatsappMessageDto } from './whatsapp-live'

type WhatsappStateDto = {
  session: {
    status: 'disconnected' | 'connecting' | 'qr_ready' | 'connected' | 'error'
    phoneNumber: string | null
    pushName: string | null
  }
  messages: WhatsappMessageDto[]
}

export function AdminWhatsappInboxPage() {
  const tx = useTx()
  return <AdminShell>{() => <InboxContent />}</AdminShell>
}

function InboxContent() {
  const tx = useTx()
  const [state, setState] = useState<WhatsappStateDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedContact, setSelectedContact] = useState<string | null>(null)
  // ?contact=+212… (from "Open chat" links) opens that conversation.
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('contact')
    if (wanted) setSelectedContact(wanted)
  }, [])
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<WhatsappStateDto>(apiPath('/admin/whatsapp'))
      setState(data)
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Failed to load WhatsApp messages.',
      })
    } finally {
      setLoading(false)
    }
  }, [])

  // Real-time updates over the shared SSE stream (API origin), with a slow safety poll.
  const liveStream = useWhatsappLive((payload) => {
    if (payload.type === 'message') {
      setState((prev) => {
        if (!prev) return prev
        if (prev.messages.some((m) => m.id === payload.message.id)) return prev
        return { ...prev, messages: [payload.message, ...prev.messages] }
      })
      if (payload.message.direction === 'inbound') {
        setSelectedContact((curr) => curr ?? payload.message.toNumber)
      }
    } else if (payload.type === 'status') {
      setState((prev) =>
        prev
          ? {
              ...prev,
              session: { ...prev.session, status: payload.status, phoneNumber: payload.phoneNumber, pushName: payload.pushName },
            }
          : prev,
      )
    }
  })

  useEffect(() => {
    void load()
    const fallback = window.setInterval(() => void load(), liveStream ? 60_000 : 10_000)
    return () => window.clearInterval(fallback)
  }, [load, liveStream])

  const conversations = useMemo(() => {
    const map = new Map<
      string,
      {
        number: string
        name: string | null
        lastMessage: WhatsappMessageDto
        inboundCount: number
        messages: WhatsappMessageDto[]
      }
    >()

    const all = state?.messages ?? []
    for (const msg of all) {
      const key = msg.toNumber
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          number: key,
          name: msg.direction === 'inbound' ? msg.senderName : null,
          lastMessage: msg,
          inboundCount: msg.direction === 'inbound' ? 1 : 0,
          messages: [msg],
        })
      } else {
        existing.messages.push(msg)
        if (msg.direction === 'inbound') {
          existing.inboundCount += 1
          if (!existing.name && msg.senderName) existing.name = msg.senderName
        }
        if (new Date(msg.createdAt).getTime() > new Date(existing.lastMessage.createdAt).getTime()) {
          existing.lastMessage = msg
        }
      }
    }

    return Array.from(map.values())
      .map((c) => ({
        ...c,
        messages: [...c.messages].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        ),
      }))
      .sort((a, b) => new Date(b.lastMessage.createdAt).getTime() - new Date(a.lastMessage.createdAt).getTime())
  }, [state?.messages])

  const activeConversation =
    conversations.find((c) => c.number === selectedContact) ?? conversations[0] ?? null

  useEffect(() => {
    if (!selectedContact && conversations[0]) {
      setSelectedContact(conversations[0].number)
    }
  }, [conversations, selectedContact])

  // Opening a conversation marks its received messages as read (only while the tab is visible).
  const readIds = useWhatsappRead()
  useEffect(() => {
    if (!activeConversation || document.visibilityState !== 'visible') return
    markWhatsappRead(activeConversation.messages.filter((m) => m.direction === 'inbound').map((m) => m.id))
  }, [activeConversation])
  const unreadOf = (conv: { messages: WhatsappMessageDto[] }) =>
    conv.messages.filter((m) => m.direction === 'inbound' && !readIds.has(m.id)).length

  // Auto-scroll to latest message in the active thread.
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [activeConversation?.number, activeConversation?.messages.length])

  async function handleReply(event: FormEvent) {
    event.preventDefault()
    if (!activeConversation || !replyText.trim()) return
    setSending(true)
    setFeedback(null)
    try {
      await apiFetch(apiPath('/admin/whatsapp/send'), {
        method: 'POST',
        body: JSON.stringify({
          toNumber: activeConversation.number,
          message: replyText.trim(),
          kind: 'client',
        }),
      })
      setReplyText('')
      await load()
    } catch (caught) {
      setFeedback({
        tone: 'err',
        text: caught instanceof Error ? caught.message : 'Failed to send reply.',
      })
    } finally {
      setSending(false)
    }
  }

  const connected = state?.session.status === 'connected'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin/whatsapp" className="text-xs font-medium text-sneat-teal hover:underline">
            ← WhatsApp settings
          </Link>
          <h1 className="mt-2 text-xl font-bold tracking-tight text-sneat-ink">
            {tx('WhatsApp Received Messages')}
          </h1>
          <p className="mt-1 text-sm text-sneat-muted">
            {tx('Messages sent to your connected business WhatsApp appear here in real time.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
              liveStream ? 'bg-emerald-500/15 text-emerald-400' : 'bg-sneat-tint text-sneat-muted',
            )}
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                liveStream ? 'animate-pulse bg-emerald-400' : 'bg-sneat-faint',
              )}
            />
            {liveStream ? tx('Live') : tx('Syncing')}
          </span>

          <span
            className={cn(
              'rounded-full px-3 py-1 text-xs font-semibold',
              connected ? 'bg-emerald-500/15 text-emerald-400' : 'bg-sneat-tint text-sneat-muted',
            )}
          >
            {connected
              ? `Connected${state?.session.phoneNumber ? ` · ${state.session.phoneNumber}` : ''}`
              : tx('Disconnected')}
          </span>
          {!connected && (
            <Link href="/admin/whatsapp/link" className={BTN_TEAL}>
              {tx('Link WhatsApp')}
            </Link>
          )}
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

      {!conversations.length ? (
        <div className={`${CARD} p-10 text-center`}>
          <p className="text-base font-semibold text-sneat-ink">{tx('No received messages yet')}</p>
          <p className="mt-1 text-sm text-sneat-muted">
            {tx('Once someone sends a message to your connected business WhatsApp number, it will appear here instantaneously.')}
          </p>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[330px_1fr]">
          {/* Left: Conversations list showing username + phone number */}
          <aside className={`${CARD} overflow-hidden`}>
            <div className="border-b border-sneat-line px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-sneat-muted">
                Conversations ({conversations.length})
              </p>
            </div>
            <ul className="admin-feed max-h-[580px] divide-y divide-sneat-lineSoft overflow-y-auto">
              {conversations.map((conv) => {
                const isSelected = activeConversation?.number === conv.number
                const unread = unreadOf(conv)
                const initials = (conv.name || conv.number.replace(/\D/g, '')).slice(0, 2).toUpperCase()
                return (
                  <li key={conv.number}>
                    <button
                      type="button"
                      onClick={() => setSelectedContact(conv.number)}
                      className={cn(
                        'flex w-full items-start gap-3 px-4 py-3.5 text-start transition-colors',
                        isSelected ? 'bg-sneat-teal/15' : 'hover:bg-sneat-hover',
                      )}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sneat-teal/20 text-xs font-bold text-sneat-teal">
                        {initials}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className={cn('truncate text-sm text-sneat-ink', unread > 0 ? 'font-bold' : 'font-medium')}>
                            {conv.name || tx('WhatsApp User')}
                          </span>
                          {unread > 0 && (
                            <span className="admin-pop rounded-full bg-sneat-teal px-2 py-0.5 text-[10px] font-bold text-white">
                              {unread}
                            </span>
                          )}
                        </div>
                        <p dir="ltr" className="text-[11px] font-medium text-sneat-muted">
                          {conv.number}
                        </p>
                        <p className={cn('mt-1 truncate text-xs', unread > 0 ? 'font-semibold text-sneat-ink' : 'text-sneat-faint')}>
                          {conv.lastMessage.direction === 'inbound' ? '← ' : 'You: '}
                          {conv.lastMessage.message}
                        </p>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </aside>

          {/* Right: Full conversation thread between you and the user + reply box */}
          <section className={`${CARD} flex h-[580px] flex-col overflow-hidden`}>
            {activeConversation && (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-sneat-line px-5 py-3.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sneat-teal/20 text-xs font-bold text-sneat-teal">
                      {(activeConversation.name || activeConversation.number.replace(/\D/g, ''))
                        .slice(0, 2)
                        .toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-sneat-ink">
                        {activeConversation.name || tx('WhatsApp User')}
                      </p>
                      <p dir="ltr" className="text-xs text-sneat-muted">
                        {activeConversation.number}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-sneat-faint">
                    {activeConversation.messages.length} message{activeConversation.messages.length === 1 ? '' : 's'}
                  </span>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  {activeConversation.messages.map((msg) => {
                    const inbound = msg.direction === 'inbound'
                    return (
                      <div
                        key={msg.id}
                        className={cn('flex', inbound ? 'justify-start' : 'justify-end')}
                      >
                        <div
                          className={cn(
                            'max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-sm',
                            inbound
                              ? 'bg-sneat-tint text-sneat-ink'
                              : msg.status === 'failed'
                                ? 'bg-red-500/20 text-red-200'
                                : 'bg-sneat-teal text-white',
                          )}
                        >
                          <p className="mb-1 text-[10px] font-semibold opacity-80">
                            {inbound
                              ? `${msg.senderName || activeConversation.name || tx('WhatsApp User')} · ${msg.toNumber}`
                              : `You (${state?.session.pushName || 'Safar'})`}
                          </p>
                          <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                          <div className="mt-1 flex items-center justify-end gap-2 text-[10px] opacity-75">
                            <span>
                              {new Date(msg.createdAt).toLocaleString([], {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {!inbound && msg.status === 'failed' && <span>{tx('Failed')}</span>}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleReply}
                  className="flex items-center gap-2.5 border-t border-sneat-line p-4"
                >
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${activeConversation.name || activeConversation.number}…`}
                    className={INPUT}
                    disabled={sending}
                  />
                  <button type="submit" disabled={sending || !replyText.trim()} className={BTN_TEAL}>
                    {sending ? tx('Sending…') : tx('Send')}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
