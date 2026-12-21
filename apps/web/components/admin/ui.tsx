'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { DashKey } from '@/components/dash/dict'
import { useDash } from '@/components/dash/i18n'
import { cn } from '@/lib/utils'
import { BTN_OUTLINE, CHIP , CLOSE_BTN } from './styles'

const STATUS_STYLE: Record<string, string> = {
  draft: CHIP,
  planned: 'bg-sneat-sky/10 text-sneat-sky',
  sent: 'bg-sneat-gold/10 text-sneat-gold',
  partially_confirmed: 'bg-sneat-teal/15 text-sneat-teal',
  confirmed: 'bg-sneat-green/10 text-sneat-green',
  cancelled: 'bg-sneat-red/10 text-sneat-red',
  expired: CHIP,
  accepted: 'bg-sneat-green/10 text-sneat-green',
  declined: 'bg-sneat-red/10 text-sneat-red',
  proposed: 'bg-sneat-sky/10 text-sneat-sky',
}

/** Status badge. The only place where status colours appear on the admin pages. */
export function AdminStatusBadge({ status, className }: { status: string; className?: string }) {
  const { t } = useDash()
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded px-2 py-[3px] text-[11px] font-semibold uppercase tracking-wide transition-colors',
        STATUS_STYLE[status] ?? `bg-sneat-tint text-sneat-muted`,
        className,
      )}
    >
      {t(`status.${status}` as DashKey)}
    </span>
  )
}

export function AdminPageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold text-sneat-ink sm:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-sneat-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

/** Error banner: says what failed and, when the API gave a reason, what to fix. */
export function AdminError({
  message,
  detail,
  action,
  className,
}: {
  message: string
  detail?: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-md border border-sneat-red/40 bg-sneat-red/10 px-4 py-3 text-sm text-sneat-red',
        className,
      )}
    >
      <div className="min-w-0">
        <p className="font-medium">{message}</p>
        {detail ? <p className="mt-0.5 text-xs text-sneat-red/80">{detail}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function AdminNotice({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={cn('rounded-md border border-sneat-teal/30 bg-sneat-teal/10 px-4 py-3 text-sm text-sneat-ink', className)}
    >
      {children}
    </div>
  )
}

export function AdminEmpty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <p className="text-base font-medium text-sneat-ink">{title}</p>
      {body ? <p className="mt-1.5 max-w-md text-sm text-sneat-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

/** Loading placeholder used while a page fetches its data (skeleton, never a spinner). */
export function AdminSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div aria-hidden className="admin-shimmer space-y-4 rounded-md">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-4" style={{ opacity: 1 - index * (0.5 / Math.max(rows, 1)) }}>
          <div className="h-10 w-10 shrink-0 rounded-full bg-sneat-tint" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 rounded bg-sneat-tint" style={{ width: `${70 - (index % 3) * 12}%` }} />
            <div className="h-2.5 w-2/5 rounded bg-sneat-tint" />
          </div>
          <div className="hidden h-6 w-20 rounded-full bg-sneat-tint sm:block" />
          <div className="hidden h-4 w-14 rounded bg-sneat-tint sm:block" />
        </div>
      ))}
    </div>
  )
}

/** Animates a number from its previous value (0 on first show) with an ease-out; static under reduced motion. */
export function CountUp({ value, duration = 900 }: { value: number; duration?: number }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value
      setShown(value)
      return
    }
    const start = performance.now()
    const origin = from.current
    let frame = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - p, 3)
      setShown(Math.round(origin + (value - origin) * eased))
      if (p < 1) frame = requestAnimationFrame(tick)
      else from.current = value
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      from.current = value
    }
  }, [value, duration])
  return <>{shown}</>
}

/** Renders popups on <body>, above the app bar and all content, and locks page scroll while open. */
export function AdminPortal({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null)
  useEffect(() => {
    setHost(document.body)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
    }
  }, [])
  if (!host) return null
  const dir = document.documentElement.dir || (document.querySelector('[dir]')?.getAttribute('dir') ?? 'ltr')
  return createPortal(
    <div dir={dir} className="font-sneat text-sneat-ink">
      {children}
    </div>,
    host,
  )
}

/** Centered popup for add/edit forms. Escape or backdrop click closes it. */
export function AdminModal({
  open,
  onClose,
  title,
  subtitle,
  children,
}: {
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, onClose])
  const { t } = useDash()
  if (!open) return null
  return (
    <AdminPortal><div className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto p-4 [&>[role=dialog]]:my-auto">
      <div aria-hidden onClick={onClose} className="admin-fade fixed inset-0 bg-black/40 backdrop-blur-md" />
      <div role="dialog" aria-modal="true" className="admin-pop relative w-full max-w-lg rounded-lg bg-sneat-card p-6 shadow-[0_0.5rem_2rem_0_rgba(0,0,0,0.35)]">
        <button
          type="button"
          aria-label={t('common.close')}
          onClick={onClose}
          className={`absolute end-4 top-4 ${CLOSE_BTN}`}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
        <h2 className="pe-8 text-lg font-medium text-sneat-ink">{title}</h2>
        {subtitle ? <p className="mt-0.5 text-sm text-sneat-muted">{subtitle}</p> : null}
        {children}
      </div>
    </div></AdminPortal>
  )
}

export function AdminRefreshButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  const { t } = useDash()
  return (
    <button type="button" onClick={onClick} disabled={busy} className={BTN_OUTLINE}>
      {busy ? t('admin.refreshing') : t('admin.refresh')}
    </button>
  )
}
