'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { PartnerDetails, PartnerProfileDto } from '@safar/shared'
import { moroccoNow } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import { PButton, PField, P_INPUT, refreshPartnerChrome } from '../partner-kit'
import { Switch } from '../pro/parts'
import { usePro } from '../pro/store'
import './modules.css'

/** A number that may be empty while he types. With `money` the value is in cents, the text in euros. */
export function Num({ id, value, onChange, min = 0, max = 100_000, money, decimal, end, placeholder, disabled }: { id: string; value: number | undefined | null; onChange: (value: number | undefined) => void; min?: number; max?: number; money?: boolean; decimal?: boolean; /** Unit after the field. */ end?: string; placeholder?: string; disabled?: boolean }) {
  const show = (one: number | undefined | null) => (one === undefined || one === null ? '' : String(money ? one / 100 : one))
  const [text, setText] = useState(() => show(value))
  const sent = useRef(value)
  useEffect(() => {
    // While he types, the field is his.
    if (value === sent.current || document.activeElement?.id === id) return
    sent.current = value
    setText(show(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change from outside replaces what he typed
  }, [value])
  const read = (typed: string) => {
    const number = Number(typed.replace(',', '.'))
    if (!typed.trim() || !Number.isFinite(number)) return undefined
    const fitted = Math.min(max, Math.max(min, number))
    return money ? Math.round(fitted * 100) : decimal ? fitted : Math.round(fitted)
  }
  return (
    <div className={money ? 'pro-money' : 'pm-num'}>
      {money && <span aria-hidden="true">€</span>}
      <input
        id={id}
        className={P_INPUT}
        inputMode={money || decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        placeholder={placeholder}
        disabled={disabled}
        value={text}
        onChange={(event) => {
          const typed = event.target.value.replace(/[^\d.,]/g, '')
          setText(typed)
          const next = read(typed)
          sent.current = next
          onChange(next)
        }}
        onBlur={() => setText(show(read(text) ?? value))}
      />
      {end && <em aria-hidden="true">{end}</em>}
    </div>
  )
}

/** Several choices at once. */
export function Chips<T extends string>({ label, options, value, name, onChange }: { label: string; options: readonly T[]; value: readonly T[] | undefined; name: (one: T) => string; onChange: (next: T[]) => void }) {
  const w = useW()
  const on = value ?? []
  return (
    <div className="pro-field">
      <p>{w(label)}</p>
      <div className="pro-reasons" role="group" aria-label={w(label)}>
        {options.map((one) => (
          <button key={one} type="button" aria-pressed={on.includes(one)} onClick={() => onChange(on.includes(one) ? on.filter((other) => other !== one) : [...on, one])}>{w(name(one))}</button>
        ))}
      </div>
    </div>
  )
}

/** One choice out of a few. */
export function Choice<T extends string>({ label, options, value, name, onChange }: { label: string; options: readonly T[]; value: T | undefined | null; name: (one: T) => string; onChange: (next: T) => void }) {
  const w = useW()
  return (
    <div className="pro-field">
      <p>{w(label)}</p>
      <div className="pro-reasons" role="group" aria-label={w(label)}>
        {options.map((one) => <button key={one} type="button" aria-pressed={value === one} onClick={() => onChange(one)}>{w(name(one))}</button>)}
      </div>
    </div>
  )
}

export function Time({ id, value, onChange }: { id: string; value: string | undefined; onChange: (value: string) => void }) {
  return <input id={id} type="time" step={900} className={P_INPUT} value={value ?? ''} onChange={(event) => event.target.value && onChange(event.target.value)} />
}

export function Yes({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const w = useW()
  return <div className="pro-line"><span>{w(label)}</span><Switch on={on} label={w(label)} onChange={() => onChange(!on)} /></div>
}

export function Field({ label, hint, id, children }: { label: string; hint?: string; id?: string; children: ReactNode }) {
  const w = useW()
  return <PField label={w(label)} hint={hint && w(hint)} htmlFor={id}>{children}</PField>
}

/** Morocco's clock as "YYYY-MM-DDTHH:MM", the form the rentals are kept in. */
export function moroccoStamp(): string {
  const { day, minutes } = moroccoNow()
  return `${day}T${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
export const minutesBetween = (from: string, to: string) => (Date.parse(`${to}:00Z`) - Date.parse(`${from}:00Z`)) / 60_000

/** A small number with a button on each side. */
export function Count({ id, label, value, max = 50, onChange }: { id: string; label: string; value: number | undefined; max?: number; onChange: (value: number) => void }) {
  const w = useW()
  const now = value ?? 0
  return (
    <div className="pm-count">
      <label htmlFor={id}>{w(label)}</label>
      <button type="button" aria-label={w('One less: {name}', { name: w(label) })} disabled={now <= 0} onClick={() => onChange(now - 1)}><Minus size={17} aria-hidden="true" /></button>
      <input id={id} inputMode="numeric" autoComplete="off" value={now} onChange={(event) => onChange(Math.min(max, Number(event.target.value.replace(/\D/g, '')) || 0))} />
      <button type="button" aria-label={w('One more: {name}', { name: w(label) })} disabled={now >= max} onClick={() => onChange(now + 1)}><Plus size={17} aria-hidden="true" /></button>
    </div>
  )
}

/** The characteristics of the business while he changes them. Only the keys of `start` are his to change here. */
export function useDetails<T extends PartnerDetails>(start: T) {
  const w = useW()
  const { t } = useDash()
  const { profile, say } = usePro()
  const [draft, setDraft] = useState<T | null>(null)
  const [saved, setSaved] = useState<T | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!profile || saved) return
    const own = Object.fromEntries(Object.entries(profile.details ?? {}).filter(([key, value]) => key in start && value !== null))
    const now = { ...start, ...own } as T
    setDraft(now)
    setSaved(now)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once; a refresh must not undo what he is typing
  }, [profile, saved])
  /** With `extra` it is a step on the way: saved without a word. True when it worked. */
  const save = async (extra?: PartnerDetails): Promise<boolean> => {
    if (!draft) return false
    setBusy(true)
    try {
      await apiFetch<PartnerProfileDto>(apiPath('/partner/details'), { method: 'PATCH', body: JSON.stringify({ ...draft, ...extra }) })
      setSaved(draft)
      if (!extra) say(w('Saved'))
      refreshPartnerChrome()
      return true
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
      return false
    } finally {
      setBusy(false)
    }
  }
  return {
    draft,
    set: (next: Partial<T>) => setDraft((now) => (now ? { ...now, ...next } : now)),
    dirty: JSON.stringify(draft) !== JSON.stringify(saved),
    busy,
    undo: () => setDraft(saved),
    save,
  }
}

/** Stays at the bottom of the screen as soon as something changed. */
export function SaveBar({ dirty, busy, undo, save }: Pick<ReturnType<typeof useDetails>, 'dirty' | 'busy' | 'undo' | 'save'>) {
  const w = useW()
  const { t } = useDash()
  if (!dirty) return null
  return (
    <div className="sd-card pro-save pm-save">
      <span>{w('You have changes to save.')}</span>
      <div>
        <PButton variant="ghost" disabled={busy} onClick={undo}>{t('common.cancel')}</PButton>
        <PButton disabled={busy} onClick={() => void save()}>{busy ? w('Saving…') : w('Save')}</PButton>
      </div>
    </div>
  )
}
