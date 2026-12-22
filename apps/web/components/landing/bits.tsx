import { cn } from '@/lib/utils'
import type { ReactNode } from 'react'

/** Small eight-pointed Moroccan star (khatam) used as a brand and eyebrow mark. */
export function StarMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <rect x="5.2" y="5.2" width="13.6" height="13.6" rx="1.4" />
      <rect x="5.2" y="5.2" width="13.6" height="13.6" rx="1.4" transform="rotate(45 12 12)" />
      <circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/**
 * Tiled zellige-inspired geometric pattern. Render it absolutely positioned
 * behind content with a low-opacity text colour, e.g. `text-white/[0.05]`.
 */
export function ZelligePattern({
  id,
  className,
  size = 76,
}: {
  id: string
  className?: string
  size?: number
}) {
  return (
    <svg className={cn('pointer-events-none', className)} aria-hidden="true" focusable="false">
      <defs>
        <pattern id={id} width={size} height={size} patternUnits="userSpaceOnUse">
          <g fill="none" stroke="currentColor" strokeWidth="1">
            <path
              d="M38 6 L47 21 L62 15 L56 30 L70 38 L56 46 L62 61 L47 55 L38 70 L29 55 L14 61 L20 46 L6 38 L20 30 L14 15 L29 21 Z"
              transform={`scale(${size / 76})`}
            />
            <circle cx="38" cy="38" r="7" transform={`scale(${size / 76})`} />
            <path d="M0 0 L38 38 L0 76 M76 0 L38 38 L76 76" opacity="0.55" transform={`scale(${size / 76})`} />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}

export function Eyebrow({
  children,
  tone = 'clay',
  className,
}: {
  children: ReactNode
  tone?: 'clay' | 'light'
  className?: string
}) {
  return (
    <p
      className={cn(
        'inline-flex items-center gap-2.5 text-[12px] font-semibold uppercase tracking-[0.22em] rtl:tracking-normal',
        tone === 'clay' ? 'text-safar-clay' : 'text-[#e8a07a]',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('h-1.5 w-1.5 rotate-45 rounded-[1px]', tone === 'clay' ? 'bg-safar-clay' : 'bg-[#e8a07a]')}
      />
      {children}
    </p>
  )
}

export function CheckIcon({ className = 'mt-0.5 h-5 w-5 shrink-0 text-safar-olive' }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Layered Moroccan rosette used as a faint section or card watermark. */
export function MoroccanRosette({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" fill="none" className={className} aria-hidden="true">
      <g stroke="#F0D2BA" strokeWidth="1.6" strokeOpacity="0.65">
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(0 60 60)" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(30 60 60)" />
        <rect x="26" y="26" width="68" height="68" rx="14" transform="rotate(60 60 60)" />
        <circle cx="60" cy="60" r="22" />
      </g>
    </svg>
  )
}
