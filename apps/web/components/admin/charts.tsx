'use client'

import { useId } from 'react'
import { niceScale } from './metrics'

function smoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return ''
  if (points.length === 1) return `M ${points[0]!.x} ${points[0]!.y}`
  let d = `M ${points[0]!.x.toFixed(2)} ${points[0]!.y.toFixed(2)}`
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[i + 2] ?? p2
    const c1x = p1.x + (p2.x - p0.x) / 6
    const c1y = p1.y + (p2.y - p0.y) / 6
    const c2x = p2.x - (p3.x - p1.x) / 6
    const c2y = p2.y - (p3.y - p1.y) / 6
    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`
  }
  return d
}

/** Smooth green sparkline with a soft gradient fill (Activity card). */
export function Sparkline({
  values,
  height = 86,
  color = 'var(--admin-green)',
}: {
  values: number[]
  height?: number
  color?: string
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const max = Math.max(...values, 1)
  const count = Math.max(values.length, 2)
  const points = values.map((value, index) => ({
    x: (index / (count - 1)) * 100,
    y: 33 - (value / max) * 26,
  }))
  const line = smoothPath(points)
  const area = `${line} L 100 40 L 0 40 Z`

  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="w-full" style={{ height }} aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${rawId}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#spark-${rawId})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Rounded vertical bars, tallest value highlighted in teal (New requests card). */
export function MiniBars({ values, labels, height = 86 }: { values: number[]; labels: string[]; height?: number }) {
  const max = Math.max(...values, 1)
  const hasValue = values.some((value) => value > 0)
  const highlight = hasValue
    ? values.reduce((best, value, index) => (value >= values[best]! ? index : best), 0)
    : -1

  return (
    <div>
      <div className="flex items-end gap-[9px]" style={{ height }}>
        {values.map((value, index) => (
          <div key={index} className="flex h-full flex-1 items-end justify-center">
            <div
              className="w-[11px] rounded-full"
              style={{
                height: `${Math.max(15, (value / max) * 100)}%`,
                backgroundColor: index === highlight ? 'var(--admin-teal)' : 'var(--admin-bar)',
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-[9px]">
        {labels.map((label, index) => (
          <span key={index} className="flex-1 text-center text-[11px] leading-none text-sneat-faint">
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Paired green bars per group (Partners card). */
export function GroupedBars({
  groups,
  height = 96,
}: {
  groups: { label: string; primary: number; secondary: number }[]
  height?: number
}) {
  const max = Math.max(...groups.flatMap((group) => [group.primary, group.secondary]), 1)

  return (
    <div>
      <div className="flex items-end gap-2" style={{ height }}>
        {groups.map((group) => (
          <div key={group.label} className="flex h-full flex-1 items-end justify-center gap-[5px]">
            <div
              className="w-[10px] rounded-full bg-sneat-green"
              style={{ height: `${Math.max(12, (group.primary / max) * 100)}%` }}
            />
            <div
              className="w-[10px] rounded-full"
              style={{ height: `${Math.max(12, (group.secondary / max) * 100)}%`, backgroundColor: 'var(--admin-bar-secondary)' }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        {groups.map((group) => (
          <span key={group.label} className="flex-1 text-center text-[11px] leading-none text-sneat-faint">
            {group.label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Teal area chart with dashed grid lines (Pipeline value card). */
export function AreaChart({
  values,
  labels,
  formatTick,
  height = 232,
}: {
  values: number[]
  labels: string[]
  formatTick: (value: number) => string
  height?: number
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const { ticks, top } = niceScale(Math.max(...values, 0))
  const count = Math.max(values.length, 2)
  const plotTop = 5
  const plotBottom = 95
  const yFor = (value: number) => plotBottom - (value / top) * (plotBottom - plotTop)
  const points = values.map((value, index) => ({
    x: (index / (count - 1)) * 100,
    y: yFor(value),
  }))
  const line = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(' ')
  const area = `${line} L 100 100 L 0 100 Z`

  return (
    <div className="mt-5">
      <div className="flex gap-3">
        <div className="relative w-9 shrink-0" style={{ height }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-0 -translate-y-1/2 text-[11px] leading-none text-sneat-faint"
              style={{ top: `${yFor(tick)}%` }}
            >
              {formatTick(tick)}
            </span>
          ))}
        </div>
        <div className="relative flex-1" style={{ height }}>
          {ticks.map((tick) => (
            <div
              key={tick}
              className="absolute inset-x-0 border-t border-dashed border-sneat-line"
              style={{ top: `${yFor(tick)}%` }}
            />
          ))}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={`area-${rawId}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--admin-teal)" stopOpacity="0.42" />
                <stop offset="100%" stopColor="var(--admin-teal)" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#area-${rawId})`} />
            <path
              d={line}
              fill="none"
              stroke="var(--admin-teal)"
              strokeWidth="2.5"
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
      <div className="relative mt-2 h-4" style={{ marginInlineStart: '3rem' }}>
        {labels.map((label, index) => (
          <span
            key={`${label}-${index}`}
            className="absolute -translate-x-1/2 text-[11px] leading-none text-sneat-faint"
            style={{ left: `${(index / (count - 1)) * 100}%` }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

/** Semicircle gauge with a teal value arc (Acceptance card). */
export function Gauge({ value, width = 176 }: { value: number; width?: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)))
  return (
    <svg viewBox="0 0 200 112" style={{ width }} className="mx-auto" aria-hidden="true">
      <path d="M 22 100 A 78 78 0 0 1 178 100" fill="none" stroke="var(--admin-gauge-track)" strokeWidth="14" strokeLinecap="round" />
      <path
        d="M 22 100 A 78 78 0 0 1 178 100"
        fill="none"
        stroke="var(--admin-teal)"
        strokeWidth="14"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${clamped} ${100 - clamped}`}
      />
      <text x="100" y="88" textAnchor="middle" fill="var(--admin-ink)" style={{ fontSize: 30, fontWeight: 600 }}>
        {clamped}%
      </text>
    </svg>
  )
}
