'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { AlertCircle, CheckCircle2, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Head, Pill as SdPill, TYPE_ICON, TYPE_TONE, type Tone } from './me/parts'

/**
 * Buttons, fields and messages of the partner dashboard. They wear the classes of the
 * traveller's dashboard (me/me.css); pro/pro.css gives them the partner's own blue.
 */
export { TYPE_ICON, TYPE_TONE, type Tone }

/** Partner pages send this after a change, so the menu and the other pages take it over at once. */
export const PARTNER_REFRESH_EVENT = 'safar:partner-refresh'
export function refreshPartnerChrome(): void {
  window.dispatchEvent(new Event(PARTNER_REFRESH_EVENT))
}

export const PT_CARD = 'sd-card'

const VARIANT = { primary: 'sd-main', secondary: 'sd-soft', ghost: 'sd-soft pro-ghost', danger: 'sd-soft pro-danger' } as const
type Variant = keyof typeof VARIANT

export function PButton({ variant = 'primary', className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...props} className={cn(VARIANT[variant], className)} />
}

export const P_INPUT = 'pro-input'

export function PField({ label, hint, htmlFor, children }: { label: string; hint?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="pro-field">
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint ? <p>{hint}</p> : null}
    </div>
  )
}

export function PNotice({ children }: { children: ReactNode }) {
  return (
    <div role="status" className="pro-note" data-tone="mint">
      <CheckCircle2 size={18} aria-hidden="true" />
      <div>{children}</div>
    </div>
  )
}

export function PError({ message, hint, action }: { message: string; hint?: string; action?: ReactNode }) {
  return (
    <div role="alert" className="pro-note" data-tone="rose">
      <AlertCircle size={18} aria-hidden="true" />
      <div>
        <b>{message}</b>
        {hint ? <p>{hint}</p> : null}
      </div>
      {action}
    </div>
  )
}

export function PSkeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('pro-wait', className)} />
}

export function IconTile({ Icon, tone }: { Icon: LucideIcon; tone: Tone }) {
  return <span className="sd-chip" data-tone={tone}><Icon size={18} aria-hidden="true" /></span>
}

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <SdPill tone={tone}>{children}</SdPill>
}

export function PartnerTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return <Head title={title} body={subtitle}>{action}</Head>
}
