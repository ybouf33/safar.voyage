'use client'

import Link from 'next/link'
import { useMemo, useState, type ReactNode } from 'react'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, CARD, INPUT } from './styles'
import { useAgo, useTx } from './wa-i18n'
import type { WhatsappConfirmationDto, WhatsappMessageDto } from './whatsapp-live'

const PAGE = 12


function dayLabel(iso: string, tx: (s: string) => string): string {
  const d = new Date(iso)
  const today = new Date()
  const yesterday = new Date(Date.now() - 86400000)
  if (d.toDateString() === today.toDateString()) return tx('Today')
  if (d.toDateString() === yesterday.toDateString()) return tx('Yesterday')
  return d.toLocaleDateString(document.documentElement.lang || undefined, { weekday: 'long', day: 'numeric', month: 'short' })
}

function initials(name: string | null, number: string) {
  return (name || number.replace(/\D/g, '').slice(-2)).slice(0, 2).toUpperCase()
}

const chatHref = (number: string) => `/admin/whatsapp/inbox?contact=${encodeURIComponent(number)}`

function Icon({ d, className }: { d: string; className?: string }) {
  const tx = useTx()
  return (
    <svg viewBox="0 0 24 24" className={cn('h-4 w-4', className)} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}
const I = {
  search: 'M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z',
  chat: 'M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.6A8.4 8.4 0 1 1 21 11.5Z',
  resend: 'M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  in: 'M17 7 7 17M7 8v9h9',
  out: 'M7 17 17 7M8 7h9v9',
  check: 'M20 6 9 17l-5-5',
}

function IconAction({ label, d, onClick, href, tone }: { label: string; d: string; onClick?: () => void; href?: string; tone?: 'danger' }) {
  const tx = useTx()
  const cls = cn(
    'inline-flex h-8 w-8 items-center justify-center rounded-md text-sneat-muted transition-all duration-150 hover:-translate-y-px hover:bg-[rgb(var(--admin-teal-rgb)/0.12)] hover:text-sneat-teal',
    tone === 'danger' && 'hover:bg-sneat-red/10 hover:text-sneat-red',
  )
  return href ? (
    <Link href={href} title={label} aria-label={label} className={cls}>
      <Icon d={d} />
    </Link>
  ) : (
    <button type="button" title={label} aria-label={label} onClick={onClick} className={cls}>
      <Icon d={d} />
    </button>
  )
}

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const tx = useTx()
  return (
    <label className="relative block w-full sm:w-64">
      <Icon d={I.search} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-sneat-faint" />
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${INPUT} h-9 ps-9 text-xs`} />
    </label>
  )
}

function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string; count: number; dot?: string }[]
  value: T
  onChange: (key: T) => void
}) {
  const tx = useTx()
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          onClick={() => onChange(o.key)}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-all duration-200',
            value === o.key
              ? 'border-sneat-teal bg-sneat-teal text-white shadow-[0_2px_6px_0_rgb(var(--admin-teal-rgb)/0.4)]'
              : 'border-sneat-line text-sneat-muted hover:border-sneat-teal hover:text-sneat-teal',
          )}
        >
          {o.dot ? <span className={cn('h-1.5 w-1.5 rounded-full', value === o.key ? 'bg-white' : o.dot)} /> : null}
          {tx(o.label)}
          <span className={cn('rounded-full px-1.5 text-[10px] leading-4', value === o.key ? 'bg-white/25' : 'bg-sneat-tint')}>{o.count}</span>
        </button>
      ))}
    </div>
  )
}

function ShowMore({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  const tx = useTx()
  if (shown >= total) return null
  return (
    <div className="mt-4 flex justify-center">
      <button type="button" onClick={onMore} className={BTN_OUTLINE}>
        {tx('Show more ({n} left)', { n: total - shown })}
      </button>
    </div>
  )
}

function Empty({ children }: { children: ReactNode }) {
  const tx = useTx()
  return <div className="rounded-lg border border-dashed border-sneat-line px-4 py-10 text-center text-sm text-sneat-muted">{children}</div>
}

// ---------------------------------------------------------------------------
// Confirmation requests
// ---------------------------------------------------------------------------

type CStatus = 'all' | WhatsappConfirmationDto['status']
const C_META: Record<WhatsappConfirmationDto['status'], { label: string; badge: string; dot: string; bar: string }> = {
  pending: { label: 'Waiting', badge: 'bg-sneat-gold/15 text-sneat-gold', dot: 'bg-sneat-gold', bar: 'bg-sneat-gold' },
  confirmed: { label: 'Confirmed', badge: 'bg-sneat-green/15 text-sneat-green', dot: 'bg-sneat-green', bar: 'bg-sneat-green' },
  declined: { label: 'Declined', badge: 'bg-sneat-red/15 text-sneat-red', dot: 'bg-sneat-red', bar: 'bg-sneat-red' },
  expired: { label: 'Expired', badge: 'bg-sneat-tint text-sneat-muted', dot: 'bg-sneat-faint', bar: 'bg-sneat-faint' },
}

export function ConfirmationsPanel({
  items,
  onFeedback,
}: {
  items: WhatsappConfirmationDto[]
  onFeedback: (f: { tone: 'ok' | 'err'; text: string }) => void
}) {
  const tx = useTx()
  const [filter, setFilter] = useState<CStatus>('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const ago = useAgo()
  const [busyId, setBusyId] = useState<string | null>(null)

  const count = (s: CStatus) => (s === 'all' ? items.length : items.filter((c) => c.status === s).length)
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter(
      (c) =>
        (filter === 'all' || c.status === filter) &&
        (!q || `${c.toNumber} ${c.replyName ?? ''} ${c.question}`.toLowerCase().includes(q)),
    )
  }, [items, filter, query])

  const answered = count('confirmed') + count('declined')
  const rate = answered ? Math.round((count('confirmed') / answered) * 100) : 0

  async function resend(item: WhatsappConfirmationDto) {
    setBusyId(item.id)
    try {
      await apiFetch(apiPath('/admin/whatsapp/confirm'), {
        method: 'POST',
        body: JSON.stringify({ toNumber: item.toNumber, question: item.question }),
      })
      onFeedback({ tone: 'ok', text: tx('Confirmation request sent again to {n}.', { n: item.toNumber }) })
    } catch (caught) {
      onFeedback({ tone: 'err', text: caught instanceof Error ? caught.message : tx('Could not resend.') })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-sneat-ink">{tx('Confirmation requests')}</h2>
          <p className="mt-0.5 text-xs text-sneat-muted">{tx('Updates live when the person taps Confirm or Decline in WhatsApp.')}</p>
        </div>
        <SearchBox value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} placeholder={tx('Search number, name or question')} />
      </div>

      {/* Summary */}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(['pending', 'confirmed', 'declined'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setFilter(filter === s ? 'all' : s)}
            className={cn(
              'rounded-lg border p-3 text-start transition-all duration-200 hover:-translate-y-0.5',
              filter === s ? 'border-sneat-teal bg-[rgb(var(--admin-teal-rgb)/0.06)]' : 'border-sneat-lineSoft hover:border-sneat-line',
            )}
          >
            <span className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-sneat-faint">
              <span className={cn('h-2 w-2 rounded-full', C_META[s].dot)} />
              {tx(C_META[s].label)}
            </span>
            <span className="mt-1 block text-2xl font-semibold tabular-nums text-sneat-ink">{count(s)}</span>
          </button>
        ))}
        <div className="rounded-lg border border-sneat-lineSoft p-3">
          <span className="text-[11px] font-medium uppercase tracking-wide text-sneat-faint">{tx('Confirm rate')}</span>
          <span className="mt-1 block text-2xl font-semibold tabular-nums text-sneat-ink">{answered ? `${rate}%` : '—'}</span>
          <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-sneat-tint">
            <span className="block h-full rounded-full bg-sneat-green transition-all duration-700" style={{ width: `${rate}%` }} />
          </span>
        </div>
      </div>

      <div className="mt-4">
        <FilterChips<CStatus>
          value={filter}
          onChange={(k) => { setFilter(k); setLimit(PAGE) }}
          options={[
            { key: 'all', label: tx('All'), count: count('all') },
            ...(['pending', 'confirmed', 'declined', 'expired'] as const).map((s) => ({ key: s, label: C_META[s].label, count: count(s), dot: C_META[s].dot })),
          ]}
        />
      </div>

      <div className="mt-4">
        {!list.length ? (
          <Empty>{items.length ? tx('Nothing matches this filter.') : <>{tx('No confirmation requests yet. Choose')} <strong>{tx('Ask for confirmation')}</strong> above to send one.</>}</Empty>
        ) : (
          <ul className="admin-feed space-y-2">
            {list.slice(0, limit).map((item) => {
              const meta = C_META[item.status]
              return (
                <li
                  key={item.id}
                  className="group relative flex items-start gap-3 overflow-hidden rounded-lg border border-sneat-lineSoft py-3 pe-3 ps-4 transition-all duration-200 hover:border-sneat-line hover:shadow-[0_2px_8px_0_var(--admin-shadow)]"
                >
                  <span className={cn('absolute inset-y-0 start-0 w-1', meta.bar)} />
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--admin-teal-rgb)/0.14)] text-[11px] font-bold text-sneat-teal">
                    {initials(item.replyName, item.toNumber)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="text-sm font-semibold text-sneat-ink" dir="ltr">{item.toNumber}</span>
                      {item.replyName ? <span className="text-xs text-sneat-muted">{item.replyName}</span> : null}
                      <span className={cn('rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide', meta.badge)}>{tx(meta.label)}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-sneat-muted">{item.question}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-sneat-faint">
                      <span title={new Date(item.createdAt).toLocaleString()}>{tx('Sent {t}', { t: ago(item.createdAt) })}</span>
                      {item.answeredAt ? (
                        <span title={new Date(item.answeredAt).toLocaleString()}>{tx('Answered {t}', { t: ago(item.answeredAt) })}</span>
                      ) : null}
                      {item.replyText ? (
                        <span className="rounded bg-sneat-tint px-1.5 py-0.5 text-sneat-ink">“{item.replyText}”</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5 transition-opacity sm:opacity-50 sm:group-hover:opacity-100">
                    <IconAction label="Open chat" d={I.chat} href={chatHref(item.toNumber)} />
                    {item.status !== 'confirmed' ? (
                      <IconAction label={busyId === item.id ? tx('Sending…') : tx('Send again')} d={I.resend} onClick={() => busyId || void resend(item)} />
                    ) : null}
                    <IconAction
                      label="Copy number"
                      d={I.copy}
                      onClick={() => void navigator.clipboard?.writeText(item.toNumber).then(() => onFeedback({ tone: 'ok', text: tx('Number copied.') }))}
                    />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <ShowMore shown={limit} total={list.length} onMore={() => setLimit((l) => l + PAGE)} />
      </div>
    </section>
  )
}

// ---------------------------------------------------------------------------
// Messages (sent & received)
// ---------------------------------------------------------------------------

type MFilter = 'all' | 'inbound' | 'outbound' | 'failed'

export function MessagesPanel({
  items,
  onFeedback,
}: {
  items: WhatsappMessageDto[]
  onFeedback: (f: { tone: 'ok' | 'err'; text: string }) => void
}) {
  const tx = useTx()
  const [filter, setFilter] = useState<MFilter>('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)

  const match = (m: WhatsappMessageDto, f: MFilter) =>
    f === 'all' || (f === 'failed' ? m.status === 'failed' : m.direction === f)
  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...items]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .filter((m) => match(m, filter) && (!q || `${m.toNumber} ${m.senderName ?? ''} ${m.message}`.toLowerCase().includes(q)))
  }, [items, filter, query])
  const count = (f: MFilter) => items.filter((m) => match(m, f)).length

  async function retry(m: WhatsappMessageDto) {
    setRetrying(m.id)
    try {
      await apiFetch(apiPath('/admin/whatsapp/send'), {
        method: 'POST',
        body: JSON.stringify({ toNumber: m.toNumber, message: m.message, kind: m.kind }),
      })
      onFeedback({ tone: 'ok', text: tx('Message sent again to {n}.', { n: m.toNumber }) })
    } catch (caught) {
      onFeedback({ tone: 'err', text: caught instanceof Error ? caught.message : tx('Could not resend.') })
    } finally {
      setRetrying(null)
    }
  }

  const visible = list.slice(0, limit)
  let lastDay = ''

  return (
    <section className={`${CARD} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-sneat-ink">{tx('Messages')}</h2>
          <p className="mt-0.5 text-xs text-sneat-muted">{tx('Everything sent and received on the linked number. Click a message to read it in full.')}</p>
        </div>
        <SearchBox value={query} onChange={(v) => { setQuery(v); setLimit(PAGE) }} placeholder={tx('Search number, name or text')} />
      </div>

      <div className="mt-4">
        <FilterChips<MFilter>
          value={filter}
          onChange={(k) => { setFilter(k); setLimit(PAGE) }}
          options={[
            { key: 'all', label: tx('All'), count: count('all') },
            { key: 'inbound', label: tx('Received'), count: count('inbound'), dot: 'bg-sneat-sky' },
            { key: 'outbound', label: tx('Sent'), count: count('outbound'), dot: 'bg-sneat-green' },
            { key: 'failed', label: tx('Failed'), count: count('failed'), dot: 'bg-sneat-red' },
          ]}
        />
      </div>

      <div className="mt-4">
        {!visible.length ? (
          <Empty>{items.length ? tx('Nothing matches this filter.') : tx('No WhatsApp messages yet.')}</Empty>
        ) : (
          <ul className="admin-feed">
            {visible.map((m) => {
              const day = dayLabel(m.createdAt, tx)
              const header = day !== lastDay
              lastDay = day
              const inbound = m.direction === 'inbound'
              const failed = m.status === 'failed'
              const open = expanded === m.id
              return (
                <li key={m.id}>
                  {header ? (
                    <div className="sticky top-0 z-[1] mb-1 mt-3 flex items-center gap-3 bg-sneat-card py-1 first:mt-0">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-sneat-faint">{day}</span>
                      <span className="h-px flex-1 bg-sneat-lineSoft" />
                    </div>
                  ) : null}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpanded(open ? null : m.id)}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setExpanded(open ? null : m.id))}
                    className={cn(
                      'group flex cursor-pointer items-start gap-3 rounded-lg px-3 py-2.5 transition-colors duration-150 hover:bg-sneat-hover',
                      open && 'bg-sneat-hover',
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full',
                        failed ? 'bg-sneat-red/15 text-sneat-red' : inbound ? 'bg-sneat-sky/15 text-sneat-sky' : 'bg-sneat-green/15 text-sneat-green',
                      )}
                      title={failed ? tx('Failed') : inbound ? tx('Received') : tx('Sent')}
                    >
                      <Icon d={inbound ? I.in : I.out} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="text-sm font-semibold text-sneat-ink">{m.senderName || <span dir="ltr">{m.toNumber}</span>}</span>
                        {m.senderName ? <span className="text-[11px] text-sneat-faint" dir="ltr">{m.toNumber}</span> : null}
                        <span className="rounded bg-sneat-tint px-1.5 py-px text-[10px] font-medium uppercase tracking-wide text-sneat-faint">{m.kind}</span>
                        {failed ? <span className="rounded bg-sneat-red/15 px-1.5 py-px text-[10px] font-semibold uppercase text-sneat-red">{tx('Failed')}</span> : null}
                        <span className="ms-auto text-[11px] text-sneat-faint" title={new Date(m.createdAt).toLocaleString()}>
                          {new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className={cn('mt-0.5 whitespace-pre-wrap break-words text-xs text-sneat-muted', !open && 'line-clamp-1')}>{m.message}</p>
                      {failed && m.error ? <p className="mt-1 text-[11px] text-sneat-red">{m.error}</p> : null}
                      {open ? (
                        <div className="admin-pop mt-2 flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                          <Link href={chatHref(m.toNumber)} className={BTN_OUTLINE}>
                            <Icon d={I.chat} className="h-3.5 w-3.5" /> {inbound ? tx('Reply in chat') : tx('Open chat')}
                          </Link>
                          {failed ? (
                            <button type="button" disabled={retrying === m.id} onClick={() => void retry(m)} className={BTN_OUTLINE}>
                              <Icon d={I.resend} className="h-3.5 w-3.5" /> {retrying === m.id ? tx('Sending…') : tx('Retry')}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => void navigator.clipboard?.writeText(m.message).then(() => onFeedback({ tone: 'ok', text: tx('Message copied.') }))}
                            className={BTN_OUTLINE}
                          >
                            <Icon d={I.copy} className="h-3.5 w-3.5" /> {tx('Copy text')}
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        <ShowMore shown={limit} total={list.length} onMore={() => setLimit((l) => l + PAGE)} />
      </div>
    </section>
  )
}
