'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertCircle, BedDouble, Bus, CheckCircle2, Compass, Sparkles, type LucideIcon } from 'lucide-react'
import type { ServiceType } from '@safar/shared'
import { cn } from '@/lib/utils'
import { useDash } from './i18n'
import type { DashKey } from './dict'

/**
 * Partner workspace design kit — built on the admin's structure: white cards,
 * hairline borders, a compact 8px/10px control scale and a single primary
 * action. The brand is violet (unlike the admin's indigo) and saffron marks
 * anything that needs an answer.
 * Tokens live under `.partner-scope` (globals.css) so they never leak into the
 * admin or traveller dashboards.
 */
export const PT_SCOPE = 'text-partner-ink'

/** Event partner pages dispatch after a change so the sidebar (inbox count, business name) refreshes. */
export const PARTNER_REFRESH_EVENT = 'safar:partner-refresh'

export function refreshPartnerChrome(): void {
  window.dispatchEvent(new Event(PARTNER_REFRESH_EVENT))
}

/** Base surface: white card with a hairline border. */
export const PT_CARD = 'admin-card rounded-lg bg-partner-surface shadow-[0_2px_6px_0_var(--admin-shadow)]'

const BTN_BASE =
  'admin-ripple inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-medium transition-all duration-200 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-partner-brand/30 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-55'

const BTN_VARIANT = {
  primary: 'bg-partner-brand text-white shadow-[0_0.125rem_0.25rem_0_rgb(var(--p-brand)/0.4)] hover:-translate-y-px hover:bg-partner-brandDeep',
  secondary: 'border border-partner-line bg-partner-surface text-partner-ink hover:border-partner-lineStrong hover:bg-partner-sunken/60',
  ghost: 'text-partner-muted hover:bg-partner-sunken hover:text-partner-ink',
  danger: 'text-partner-bad hover:bg-partner-badSoft',
} as const

const BTN_SIZE = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-10 px-4 text-sm',
} as const

/** Size classes for the two kit sizes used by the pages (cards and list rows). */
export const P_SIZE = {
  sm: 'px-2.5 py-2',
  md: 'px-3 py-2.5',
  lg: 'px-4 py-3',
} as const

export type PButtonVariant = keyof typeof BTN_VARIANT

export function pButtonClass(variant: PButtonVariant = 'primary', size: keyof typeof BTN_SIZE = 'md'): string {
  return cn(BTN_BASE, BTN_VARIANT[variant], BTN_SIZE[size])
}

/** Primary action (brand green). */
export const PT_BTN_PRIMARY = pButtonClass('primary')
/** Secondary action (outlined). */
export const PT_BTN_GHOST = pButtonClass('secondary')

export function PButton({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: PButtonVariant; size?: 'sm' | 'md' }) {
  return <button type="button" {...props} className={cn(pButtonClass(variant, size), className)} />
}

/** Form input for the partner workspace. */
export const P_INPUT =
  'h-10 w-full rounded-md border border-partner-line bg-partner-surface px-3 text-sm text-partner-ink outline-none transition placeholder:text-partner-faint hover:border-partner-lineStrong focus:border-partner-brand focus:ring-[3px] focus:ring-partner-brand/15 disabled:opacity-60'

export function PField({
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
      <label htmlFor={htmlFor} className="block text-[13px] font-medium text-partner-ink">
        {label}
      </label>
      {children}
      {hint ? <p className="text-xs leading-relaxed text-partner-faint">{hint}</p> : null}
    </div>
  )
}

export function PNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2.5 rounded-lg border border-partner-ok/20 bg-partner-okSoft px-3.5 py-2.5 text-sm text-partner-ink"
    >
      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-partner-ok" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

export function PError({ message, hint, action }: { message: string; hint?: string; action?: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-partner-bad/20 bg-partner-badSoft px-3.5 py-2.5 text-sm text-partner-ink"
    >
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-partner-bad" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{message}</p>
        {hint ? <p className="mt-0.5 text-partner-muted">{hint}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  )
}

export function PSkeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-pulse rounded-md bg-partner-sunken', className)} />
}

/** Tone pairs for icon tiles and badges (soft fill + saturated ink). */
export type Tone = 'brand' | 'info' | 'terra' | 'accent' | 'ok' | 'bad' | 'neutral'
export const TONE: Record<Tone, { tile: string; dot: string; raw: string }> = {
  brand: { tile: 'bg-partner-brandSoft text-partner-brand', dot: 'bg-partner-brand', raw: 'rgb(var(--p-brand))' },
  info: { tile: 'bg-partner-infoSoft text-partner-info', dot: 'bg-partner-info', raw: 'rgb(var(--p-info))' },
  terra: { tile: 'bg-partner-terraSoft text-partner-terra', dot: 'bg-partner-terra', raw: 'rgb(var(--p-terra))' },
  accent: { tile: 'bg-partner-accentSoft text-partner-accent', dot: 'bg-partner-accent', raw: 'rgb(var(--p-accent))' },
  ok: { tile: 'bg-partner-okSoft text-partner-ok', dot: 'bg-partner-ok', raw: 'rgb(var(--p-ok))' },
  bad: { tile: 'bg-partner-badSoft text-partner-bad', dot: 'bg-partner-bad', raw: 'rgb(var(--p-bad))' },
  neutral: { tile: 'bg-partner-sunken text-partner-muted', dot: 'bg-partner-faint', raw: 'rgb(var(--p-faint))' },
}

export const TYPE_TONE: Record<ServiceType, Tone> = {
  stay: 'info',
  activity: 'terra',
  transport: 'brand',
}

export const TYPE_ICON: Record<ServiceType, LucideIcon> = {
  stay: BedDouble,
  activity: Compass,
  transport: Bus,
}

/** Square icon badge used in list rows and panel headers. */
export function IconTile({ Icon, tone, size = 'md' }: { Icon: LucideIcon; tone: Tone; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        size === 'lg' && 'h-11 w-11 rounded-xl',
        size === 'md' && 'h-9 w-9 rounded-lg',
        size === 'sm' && 'h-7 w-7 rounded-md',
        TONE[tone].tile,
      )}
    >
      <Icon className={size === 'lg' ? 'h-5 w-5' : size === 'md' ? 'h-[18px] w-[18px]' : 'h-3.5 w-3.5'} strokeWidth={1.9} />
    </span>
  )
}

/** Quiet text badge with a coloured dot. */
export function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-[3px] text-[11px] font-semibold leading-4',
        TONE[tone].tile,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', TONE[tone].dot)} />
      {children}
    </span>
  )
}

/** Badge for a service type (stay / activity / transport). */
export function TypeBadge({ type }: { type: ServiceType }) {
  const { t } = useDash()
  const Glyph = TYPE_ICON[type] ?? Sparkles
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] font-medium text-partner-muted">
      <Glyph className={cn('h-3 w-3', TONE[TYPE_TONE[type]].tile.split(' ')[1])} />
      {t(`partner.type.${type}` as DashKey)}
    </span>
  )
}

const STATUS_TONE: Record<string, Tone> = {
  sent: 'accent',
  accepted: 'ok',
  confirmed: 'ok',
  declined: 'bad',
  cancelled: 'bad',
  expired: 'neutral',
  proposed: 'brand',
  planned: 'neutral',
  draft: 'neutral',
}

/** Request status in the partner palette: saffron = waiting on you. */
export function PStatus({ status }: { status: string }) {
  const { t } = useDash()
  return <Pill tone={STATUS_TONE[status] ?? 'neutral'}>{t(`status.${status}` as DashKey)}</Pill>
}

/** Page header: compact sans title with an optional action on the end side. */
export function PartnerTitle({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1 text-xs font-medium text-partner-faint">{eyebrow}</p>
        ) : null}
        <h1 className="text-xl font-semibold text-partner-ink sm:text-2xl">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-2xl text-sm leading-relaxed text-partner-muted">{subtitle}</p> : null}
      </div>
      {action ? <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div> : null}
    </div>
  )
}

/** Card with a titled header row and a body. */
export function Panel({
  title,
  sub,
  action,
  children,
  className,
  bodyClassName,
}: {
  title: string
  sub?: string
  action?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn(PT_CARD, 'flex flex-col', className)}>
      <header className="flex items-start justify-between gap-3 border-b border-partner-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-partner-ink">{title}</h2>
          {sub ? <p className="mt-0.5 text-xs text-partner-muted">{sub}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </header>
      <div className={cn('flex-1', bodyClassName)}>{children}</div>
    </section>
  )
}

/** Centered empty state for panels and pages. */
export function EmptyBlock({
  Icon,
  title,
  body,
  action,
  tone = 'neutral',
  className,
}: {
  Icon: LucideIcon
  title: string
  body?: string
  action?: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <IconTile Icon={Icon} tone={tone} size="lg" />
      <p className="mt-4 text-[15px] font-semibold text-partner-ink">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm leading-relaxed text-partner-muted">{body}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  )
}

/** Label / value pair in the request facts grid. */
export function Fact({ label, Icon, children }: { label: string; Icon?: LucideIcon; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="flex items-center gap-1.5 text-xs text-partner-faint">
        {Icon ? <Icon className="h-3.5 w-3.5" /> : null}
        {label}
      </dt>
      <dd className="mt-1 text-sm font-semibold text-partner-ink">{children}</dd>
    </div>
  )
}

/** Weekly request volume: thin columns on a baseline, current week in brand green. */
export function ActivityBars({
  values,
  labels,
  height = 120,
}: {
  values: number[]
  labels: string[]
  height?: number
}) {
  const max = Math.max(...values, 1)
  const last = values.length - 1

  return (
    <div>
      <div className="relative flex items-end gap-3" style={{ height }}>
        <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-partner-line" />
        <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-partner-line" />
        {values.map((value, index) => (
          <div
            key={index}
            className="relative flex h-full flex-1 flex-col items-center justify-end gap-1.5"
            title={`${labels[index]}: ${value}`}
          >
            <span
              className={cn(
                'text-[11px] font-semibold tabular-nums leading-none',
                index === last ? 'text-partner-brand' : value === 0 ? 'text-partner-faint' : 'text-partner-muted',
              )}
            >
              {value}
            </span>
            <div
              className={cn(
                'w-full max-w-[28px] rounded-[4px]',
                index === last ? 'bg-partner-brand' : value === 0 ? 'bg-partner-sunken' : 'bg-partner-lineStrong',
              )}
              style={{ height: `${Math.max(3, (value / max) * 82)}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-3 border-t border-partner-line pt-2">
        {labels.map((label, index) => (
          <span
            key={index}
            className={cn(
              'flex-1 truncate text-center text-[11px]',
              index === last ? 'font-semibold text-partner-ink' : 'text-partner-faint',
            )}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}
