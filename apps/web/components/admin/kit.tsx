'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, Download, RefreshCw, Search, X, type LucideIcon } from 'lucide-react'
import type { AdminBookingDto, AdminDeskDto } from '@safar/shared'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { Empty, Pill, type Tone } from '@/components/dash/me/parts'
import { ApiError, apiFetch, apiPath } from '@/lib/api'
import { useA } from './words'

/* ---------- What every page shares: the counts of the menu, messages, questions ---------- */
export type Question = { title: string; body?: string; yes: string; bad?: boolean }
type Hub = {
  /** What waits for an admin. Null until it is loaded. */
  desk: AdminDeskDto | null
  refresh: () => void
  say: (text: string, bad?: boolean) => void
  /** Asks before something that cannot be taken back. */
  ask: (question: Question) => Promise<boolean>
}
export const HubContext = createContext<Hub | null>(null)
export function useHub(): Hub {
  const hub = useContext(HubContext)
  if (!hub) throw new Error('useHub must be used inside AdminFrame')
  return hub
}

/** Reads a list, again every minute and when the admin comes back to the tab. */
export function useLoad<T>(path: string, everyMs = 60_000) {
  const [data, setData] = useState<T | null>(null)
  const [failed, setFailed] = useState<{ status: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const turn = useRef(0)
  const load = useCallback(
    async (quiet = false) => {
      const mine = ++turn.current
      if (!quiet) setBusy(true)
      try {
        const next = await apiFetch<T>(apiPath(path))
        if (mine !== turn.current) return
        setData(next)
        setFailed(null)
      } catch (error) {
        // What is on the page stays there when only a repeat fails.
        if (mine === turn.current && !quiet) setFailed({ status: error instanceof ApiError ? error.status : 0 })
      } finally {
        if (mine === turn.current) setBusy(false)
      }
    },
    [path],
  )
  useEffect(() => {
    void load()
    const again = () => {
      if (document.visibilityState === 'visible') void load(true)
    }
    const timer = window.setInterval(again, everyMs)
    window.addEventListener('focus', again)
    return () => {
      turn.current += 1
      window.clearInterval(timer)
      window.removeEventListener('focus', again)
    }
  }, [load, everyMs])
  return { data, failed, busy, load, setData }
}

/** Sends a change, says how it went and brings the counts up to date. Null when it was refused. */
export function useAct() {
  const { say, refresh } = useHub()
  const a = useA()
  const [busy, setBusy] = useState<string | null>(null)
  const act = async <T,>(key: string, path: string, send: { method?: string; body?: unknown } = {}, done?: string): Promise<T | null> => {
    setBusy(key)
    try {
      const result = await apiFetch<T>(apiPath(path), { method: send.method ?? 'POST', ...(send.body === undefined ? {} : { body: JSON.stringify(send.body) }) })
      if (done) say(done)
      refresh()
      return result ?? ({} as T)
    } catch (error) {
      say(error instanceof ApiError ? a(error.message) : a('Something went wrong.'), true)
      return null
    } finally {
      setBusy(null)
    }
  }
  return { busy, act }
}

/** Filters live in the address, so a filtered page can be reloaded, linked and left with "back". */
export function useFilters() {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  const get = (key: string) => params.get(key) ?? ''
  const set = (changes: Record<string, string>) => {
    const next = new URLSearchParams(params.toString())
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    const text = next.toString()
    router.replace(text ? `${path}?${text}` : path, { scroll: false })
  }
  return { get, set, clear: () => router.replace(path, { scroll: false }) }
}

/** What is typed in the search box. A link that carries `?q=` fills it. */
export function useTyped() {
  const linked = useSearchParams().get('q') ?? ''
  const [typed, setTyped] = useState(linked)
  useEffect(() => setTyped(linked), [linked])
  return [typed, setTyped] as const
}

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** True when every word that was typed is somewhere in these texts. */
export function fits(typed: string, ...texts: (string | null | undefined)[]): boolean {
  const all = plain(texts.filter(Boolean).join(' '))
  return plain(typed).split(/\s+/).every((word) => all.includes(word))
}

/** A table as a file for Excel. Text that would run as a formula is kept as text. */
export function saveCsv(name: string, rows: (string | number | null)[][]) {
  const cell = (value: string | number | null) => {
    const text = String(value ?? '')
    const safe = typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !/^\+?[\d\s-]+$/.test(text) ? `'${text}` : text
    return `"${safe.replaceAll('"', '""')}"`
  }
  const url = URL.createObjectURL(new Blob([`\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export const euros = (cents: number | null) => (cents === null ? null : (cents / 100).toFixed(2))

/* ---------- States ---------- */
export const TRIP_TONE: Record<string, Tone> = { draft: 'grey', planned: 'sun', sent: 'peach', partially_confirmed: 'sky', confirmed: 'mint', expired: 'grey', cancelled: 'rose' }
export function TripState({ status }: { status: string }) {
  const { t } = useDash()
  return <Pill tone={TRIP_TONE[status] ?? 'grey'}>{t(`status.${status}` as DashKey)}</Pill>
}
/** The states of a booking as an admin counts them: another price is a state of its own. */
export type BookingState = AdminBookingDto['status'] | 'offered'
export const BOOKING_STATE: Record<BookingState, [string, Tone]> = {
  proposed: ['To send', 'sun'],
  sent: ['Waiting for the partner', 'peach'],
  offered: ['Proposal, the traveller decides', 'sky'],
  accepted: ['Confirmed', 'mint'],
  declined: ['Declined', 'rose'],
  expired: ['No answer', 'grey'],
}
export const bookingState = (one: Pick<AdminBookingDto, 'status' | 'offeredPriceCents'>): BookingState => (one.status === 'sent' && one.offeredPriceCents !== null ? 'offered' : one.status)

/* ---------- Pieces of a page ---------- */
export function PageHead({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="sd-head">
      <div>
        <h1>{title}</h1>
        {body && <p>{body}</p>}
      </div>
      {children && <div className="ad-acts">{children}</div>}
    </div>
  )
}

export function Refresh({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useDash()
  return (
    <button type="button" className="sd-soft" disabled={busy} onClick={onClick}>
      <RefreshCw size={17} aria-hidden="true" />
      {t(busy ? 'admin.refreshing' : 'admin.refresh')}
    </button>
  )
}
export function CsvButton({ disabled, onClick }: { disabled?: boolean; onClick: () => void }) {
  const a = useA()
  return (
    <button type="button" className="sd-soft" disabled={disabled} onClick={onClick}>
      <Download size={17} aria-hidden="true" />
      {a('Export')}
    </button>
  )
}

export function Failed({ onRetry }: { onRetry: () => void }) {
  const { t } = useDash()
  return (
    <div className="sd-problem" role="alert">
      <p>
        <b>{t('admin.loadError')}</b>
        <span>{t('common.connectionError')}</span>
      </p>
      <button type="button" className="sd-soft" onClick={onRetry}>{t('common.retry')}</button>
    </div>
  )
}

/** Shows the page of a list: what failed, the wait, nothing yet, or the list itself. */
export function Listed<T>({ from, Icon, empty, body, children }: { from: { data: T[] | null; failed: unknown; load: () => void }; Icon: LucideIcon; empty: string; body?: string; children: (rows: T[]) => ReactNode }) {
  if (from.data === null) return from.failed ? <Failed onRetry={() => from.load()} /> : <Wait />
  if (from.data.length === 0) return <Empty Icon={Icon} title={empty} body={body} />
  return <>{children(from.data)}</>
}
export const Wait = ({ rows = 5 }: { rows?: number }) => <div className="sd-wait" aria-hidden="true">{Array.from({ length: rows }, (_, at) => <span key={at} />)}</div>

export function FindBox({ value, label, onChange }: { value: string; label: string; onChange: (text: string) => void }) {
  return (
    <div className="sd-search">
      <Search size={18} strokeWidth={1.8} aria-hidden="true" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}
export function Pick({ value, label, options, onPick }: { value: string; label: string; options: [value: string, text: string][]; onPick: (value: string) => void }) {
  return (
    <span className="sd-select">
      <select aria-label={label} value={value} onChange={(event) => onPick(event.target.value)}>
        <option value="">{label}</option>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  )
}
/** The different values of a list, in order, for a filter. */
export const useChoices = <T,>(rows: T[] | null, of: (row: T) => string) =>
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `of` only names a field
  useMemo(() => [...new Set((rows ?? []).map(of))].sort((a, b) => a.localeCompare(b)).map((one): [string, string] => [one, one]), [rows])

/** The first lines of a long list, and a button for the next ones. A new filter starts from the top. */
export function useMore<T>(rows: T[], key: string, step = 30) {
  const a = useA()
  const [seen, setSeen] = useState({ key, count: step })
  const count = seen.key === key ? seen.count : step
  const left = rows.length - count
  return {
    shown: rows.slice(0, count),
    more: left > 0 && (
      <button type="button" className="sd-soft ad-more" onClick={() => setSeen({ key, count: count + step })}>
        {a('Show more ({n})', { n: left })}
      </button>
    ),
  }
}

export function Table({ columns, children, foot }: { columns: { label: string; num?: boolean; hidden?: boolean }[]; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="ad-sheet">
      <div className="adm-scroll">
        <table className="adm-table">
          <thead>
            <tr>
              {columns.map(({ label, num, hidden }) => (
                <th key={label} scope="col" className={num ? 'ad-num' : undefined}>{hidden ? <span className="sr-only">{label}</span> : label}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
          {foot && <tfoot>{foot}</tfoot>}
        </table>
      </div>
    </div>
  )
}

/** A window over the page. The browser keeps the focus inside it. */
export function Dialog({ title, body, small, onClose, children }: { title: string; body?: string; small?: boolean; onClose: () => void; children: ReactNode }) {
  const { t } = useDash()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const node = ref.current
    if (node && !node.open) node.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={small ? 'ad-dialog ad-dialog--ask' : 'ad-dialog'}
      aria-labelledby={id}
      onCancel={(event) => {
        // A list or a date picker inside closes alone.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
      }}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <header>
        <div>
          <h2 id={id}>{title}</h2>
          {body && <p className="ad-sub">{body}</p>}
        </div>
        <button type="button" className="sd-icon" aria-label={t('common.close')} onClick={onClose}><X size={20} aria-hidden="true" /></button>
      </header>
      {children}
    </dialog>
  )
}

export function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <label className="adm-field" data-wide={wide || undefined}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** A link to send to someone, with its copy button. */
export function CopyLine({ value, label }: { value: string; label: string }) {
  const { t } = useDash()
  const [copied, setCopied] = useState(false)
  return (
    <div className="ad-copy">
      <input readOnly dir="ltr" className="pro-input" aria-label={label} value={value} onFocus={(event) => event.target.select()} />
      <button
        type="button"
        className="sd-soft"
        onClick={() => void navigator.clipboard.writeText(value).then(() => setCopied(true)).catch(() => undefined) /* Clipboard can be blocked; the link stays selectable. */}
      >
        {t(copied ? 'common.copied' : 'common.copy')}
      </button>
    </div>
  )
}

/** Opens WhatsApp on a number. Null when the number cannot be one. */
export function waLink(phone: string | null | undefined, text?: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '')
  return digits.length < 8 ? null : `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`
}
