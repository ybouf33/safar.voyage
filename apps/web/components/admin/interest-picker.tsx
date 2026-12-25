'use client'

import { useEffect, useState } from 'react'
import type { InterestDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { ANY_ICON, INTEREST_ICON_BY_NAME } from '../landing/interests'

/** The interests as toggle chips: the value is the list of keys the row stores. */
export function InterestChips({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [rows, setRows] = useState<InterestDto[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    apiFetch<InterestDto[]>(apiPath('/admin/interests'))
      .then((list) => { if (!gone) setRows(list) })
      .catch((error) => { if (!gone) setProblem(error instanceof Error ? error.message : 'Could not load the interests.') })
    return () => { gone = true }
  }, [])
  if (problem) return <p className="ad-sub">{problem}</p>
  if (!rows) return <p className="ad-sub">Loading the interests…</p>
  return (
    <div className="flex flex-wrap gap-1.5">
      {rows.map((row) => {
        const Icon = INTEREST_ICON_BY_NAME[row.icon] ?? ANY_ICON
        const on = value.includes(row.key)
        return (
          <button
            key={row.key}
            type="button"
            aria-pressed={on}
            title={row.active ? row.labelEn : `${row.labelEn} (hidden from the planner)`}
            onClick={() => onChange(on ? value.filter((one) => one !== row.key) : [...value, row.key])}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? 'border-sneat-teal bg-sneat-teal text-white' : 'border-sneat-line text-sneat-muted hover:bg-sneat-hover hover:text-sneat-ink'}`}
          >
            <Icon size={15} aria-hidden="true" />
            <span>{row.labelEn}</span>
          </button>
        )
      })}
    </div>
  )
}

/** The tags of a row, drawn small next to its name. */
export function InterestIcons({ keys }: { keys?: string[] | null }) {
  if (!keys || keys.length === 0) return null
  return (
    <span className="inline-flex items-center gap-1 text-sneat-muted" title={keys.join(', ')}>
      {keys.map((key) => {
        const Icon = INTEREST_ICON_BY_NAME[key] ?? ANY_ICON
        return <Icon key={key} size={14} aria-hidden="true" />
      })}
    </span>
  )
}
