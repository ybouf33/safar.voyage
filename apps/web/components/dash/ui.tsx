'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { ItemStatus, PlanStatus } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'

export const inputClass =
  'h-11 w-full rounded-lg border border-dash-line bg-dash-card px-3.5 text-sm text-dash-ink outline-none transition placeholder:text-dash-faint focus:border-dash-atlas focus:ring-2 focus:ring-dash-atlas/20 disabled:opacity-60'

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn('admin-card rounded-lg bg-dash-card p-5 shadow-[0_2px_6px_0_var(--admin-shadow)]', className)}>
      {children}
    </div>
  )
}

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: 'sm' | 'md' }) {
  return (
    <button
      {...props}
      className={cn(
        'admin-ripple inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-atlas/40 disabled:cursor-not-allowed disabled:opacity-60',
        size === 'md' ? 'h-11 px-4 text-sm' : 'h-9 px-3 text-xs',
        variant === 'primary' && 'bg-dash-atlas text-white shadow-[0_0.125rem_0.25rem_0_rgb(var(--dash-atlas)/0.4)] hover:-translate-y-px hover:bg-dash-atlasDark',
        variant === 'secondary' && 'border border-dash-line bg-dash-card text-dash-ink hover:border-dash-atlas/40 hover:text-dash-atlas',
        variant === 'ghost' && 'text-dash-muted hover:bg-dash-ink/[0.04] hover:text-dash-ink',
        className,
      )}
    />
  )
}

export function linkButtonClass(variant: ButtonVariant = 'primary', size: 'sm' | 'md' = 'md'): string {
  return cn(
    'admin-ripple inline-flex items-center justify-center gap-2 rounded-md font-medium transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-dash-atlas/40',
    size === 'md' ? 'h-11 px-4 text-sm' : 'h-9 px-3 text-xs',
    variant === 'primary' && 'bg-dash-atlas text-white shadow-[0_0.125rem_0.25rem_0_rgb(var(--dash-atlas)/0.4)] hover:-translate-y-px hover:bg-dash-atlasDark',
    variant === 'secondary' && 'border border-dash-line bg-dash-card text-dash-ink hover:border-dash-atlas/40 hover:text-dash-atlas',
    variant === 'ghost' && 'text-dash-muted hover:bg-dash-ink/[0.04] hover:text-dash-ink',
  )
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-dash-ink/[0.06] text-dash-muted',
  planned: 'bg-dash-ink/[0.06] text-dash-muted',
  proposed: 'bg-dash-ink/[0.06] text-dash-muted',
  sent: 'bg-dash-warn/10 text-dash-warn',
  partially_confirmed: 'bg-dash-atlas/10 text-dash-atlas',
  confirmed: 'bg-dash-ok/10 text-dash-ok',
  accepted: 'bg-dash-ok/10 text-dash-ok',
  declined: 'bg-dash-bad/10 text-dash-bad',
  cancelled: 'bg-dash-bad/10 text-dash-bad',
  expired: 'bg-dash-bad/10 text-dash-bad',
}

/** Status colours (ok / warn / bad) are used only here, on status badges. */
export function StatusBadge({ status, className }: { status: PlanStatus | ItemStatus | string; className?: string }) {
  const { t } = useDash()
  const label = t(`status.${status}` as Parameters<typeof t>[0])
  return (
    <span
      className={cn(
        'inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-none',
        STATUS_STYLE[status] ?? STATUS_STYLE.planned,
        className,
      )}
    >
      {label}
    </span>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-lg bg-dash-ink/[0.07]', className)} />
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-dash-sand text-dash-muted">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M4 7h16M4 12h10M4 17h7" strokeLinecap="round" />
        </svg>
      </div>
      <h2 className="mt-4 text-base font-semibold text-dash-ink">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-dash-muted">{body}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  )
}

/** Errors always say what to do next; ember is the accent, red stays reserved for status badges. */
export function ErrorNote({
  message,
  hint,
  action,
}: {
  message: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-dash-ember/30 bg-dash-ember/[0.06] px-4 py-3 text-sm text-dash-ink">
      <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0 text-dash-ember" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16.5v.5" strokeLinecap="round" />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{message}</p>
        {hint ? <p className="mt-0.5 text-dash-muted">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="rounded-xl border border-dash-atlas/20 bg-dash-atlas/[0.05] px-4 py-3 text-sm text-dash-ink">
      {children}
    </div>
  )
}

export function Field({
  label,
  hint,
  htmlFor,
  children,
}: {
  label: string
  hint?: string
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-xs font-medium text-dash-muted">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs text-dash-faint">{hint}</p> : null}
    </div>
  )
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-dash-ink">{title}</h2>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm text-dash-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}
