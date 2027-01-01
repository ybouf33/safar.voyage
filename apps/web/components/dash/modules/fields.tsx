'use client'

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { CURRENCIES, neatCents, quoteIn, type Currency, type PartnerDetails, type PartnerProfileDto, type Quote } from '@safar/shared'
import { rateLine } from '@/components/currency/currency-list'
import { currencyName, CURRENCY_WORDS } from '@/components/currency/words'
import { moroccoNow } from '@/components/landing/planner/model'
import { apiFetch, apiPath } from '@/lib/api'
import { CURRENCY_SIGN, fromEuros, toEuros, useCurrency, type Exchange } from '@/lib/currency'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import { PButton, PField, P_INPUT, refreshPartnerChrome } from '../partner-kit'
import { Switch } from '../pro/parts'
import { usePro } from '../pro/store'
import './modules.css'

/* ---------- The currency he writes his prices in ---------- */

type PriceIn = { currency: Currency; cents: Record<string, number>; write: (path: string, cents: number) => void; change: (next: Currency) => void }
const PriceInContext = createContext<PriceIn | null>(null)

/**
 * Around the prices of one offer, or of the business: they are all written in one currency. What he
 * writes is kept as it is in `quote`; the euros next to it are only for counting.
 */
export function PricesIn({ target, quote, onQuote, children }: { /** What holds the prices, in euros. */ target: object; quote: Quote | null | undefined; onQuote: (change: (now: Quote | null | undefined) => Quote | null) => void; children: ReactNode }) {
  const { live } = useCurrency()
  const value: PriceIn = {
    currency: quote?.currency ?? 'EUR',
    cents: quote?.cents ?? {},
    write: (path, cents) => quote && onQuote((now) => ({ currency: now?.currency ?? quote.currency, cents: { ...now?.cents, [path]: cents } })),
    change: (next) => live && onQuote((now) => quoteIn(target, next, live.rates, now)),
  }
  return <PriceInContext.Provider value={value}>{children}</PriceInContext.Provider>
}

/** Chosen once, above the prices. */
export function CurrencyPick() {
  const { locale } = useDash()
  const { live } = useCurrency()
  const prices = useContext(PriceInContext)
  const id = useId()
  if (!prices) return null
  const words = CURRENCY_WORDS[locale]
  const { currency } = prices
  return (
    <div className="cur-pick">
      <PField label={words.pricesIn} htmlFor={id}>
        <select id={id} className={P_INPUT} value={currency} onChange={(event) => prices.change(event.target.value as Currency)}>
          {CURRENCIES.map((code) => <option key={code} value={code} disabled={!live && code !== currency}>{code} · {currencyName(code, locale)}</option>)}
        </select>
      </PField>
      <p>{!live ? words.offline : <>{currency !== 'EUR' && <><bdi dir="ltr">{rateLine(locale, currency, live.rates[currency])}</bdi> · </>}{words.pricesHint}</>}</p>
    </div>
  )
}

/**
 * A number that may be empty while he types. With `money` the value is in euro cents and the text in
 * the currency of the form (see `PricesIn`; `path` is the place of this price), or else in the one he reads prices in.
 */
export function Num({ id, value, onChange, min = 0, max = 100_000, money, path, decimal, end, placeholder, disabled }: { id: string; value: number | undefined | null; onChange: (value: number | undefined) => void; min?: number; max?: number; money?: boolean; path?: string; decimal?: boolean; /** Unit after the field. */ end?: string; placeholder?: string; disabled?: boolean }) {
  const form = useContext(PriceInContext)
  const { exchange: his } = useCurrency()
  const exchange: Exchange = money && form ? { currency: form.currency, rates: his.rates } : his
  const foreign = money && exchange.currency !== 'EUR'
  const own = path ? form?.cents[path] : undefined
  /** What he typed last, so that it never comes back as 799.97. */
  const typedAs = useRef<{ euros: number; cents: number; currency: Currency } | null>(null)
  const show = (one: number | undefined | null) => {
    if (one === undefined || one === null) return ''
    if (!money) return String(one)
    if (!foreign) return String(one / 100)
    const last = typedAs.current
    if (last && last.euros === one && last.currency === exchange.currency) return String(last.cents / 100)
    return String((own ?? neatCents(fromEuros(one, exchange))) / 100)
  }
  const [text, setText] = useState(() => show(value))
  const sent = useRef(value)
  const shownIn = useRef(exchange.currency)
  useEffect(() => {
    if (money && shownIn.current !== exchange.currency) {
      shownIn.current = exchange.currency
      sent.current = value
      setText(show(value))
      return
    }
    // While he types, the field is his.
    if (value === sent.current || document.activeElement?.id === id) return
    sent.current = value
    setText(show(value))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change from outside replaces what he typed
  }, [value, exchange.currency])
  /** `cents` is what he wrote, `value` the same in euros. */
  const read = (typed: string): { value: number; cents: number } | undefined => {
    const number = Number(typed.replace(',', '.'))
    if (!typed.trim() || !Number.isFinite(number)) return undefined
    if (!money) {
      const fitted = Math.min(max, Math.max(min, number))
      return { value: decimal ? fitted : Math.round(fitted), cents: 0 }
    }
    const most = foreign ? fromEuros(max * 100, exchange) : max * 100
    const cents = Math.min(most, Math.max(min * 100, Math.round(number * 100)))
    return { value: cents === 0 ? 0 : Math.max(1, toEuros(cents, exchange)), cents }
  }
  const sign = CURRENCY_SIGN[exchange.currency]
  const hint = placeholder && foreign && Number(placeholder) ? String(neatCents(fromEuros(Number(placeholder) * 100, exchange)) / 100) : placeholder
  return (
    <div className={money ? 'pro-money' : 'pm-num'} data-wide={(money && sign.length > 1) || undefined}>
      {money && <span aria-hidden="true">{sign}</span>}
      <input
        id={id}
        className={P_INPUT}
        inputMode={money || decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        placeholder={hint}
        disabled={disabled}
        value={text}
        onChange={(event) => {
          const typed = event.target.value.replace(/[^\d.,]/g, '')
          setText(typed)
          const next = read(typed)
          sent.current = next?.value
          if (money) typedAs.current = next ? { euros: next.value, cents: next.cents, currency: exchange.currency } : null
          onChange(next?.value)
          if (money && path) form?.write(path, next?.cents ?? 0)
        }}
        onBlur={() => {
          const next = read(text)
          setText(next ? (money ? String(next.cents / 100) : String(next.value)) : show(value))
        }}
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
    // The currency of his prices goes with every part of the business.
    const now = { ...start, ...own, quote: profile.details?.quote ?? null } as T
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
    set: (next: Partial<T> | ((now: T) => Partial<T>)) => setDraft((now) => (now ? { ...now, ...(typeof next === 'function' ? next(now) : next) } : now)),
    dirty: JSON.stringify(draft) !== JSON.stringify(saved),
    busy,
    undo: () => setDraft(saved),
    save,
  }
}

export type SetDetails = (next: Partial<PartnerDetails> | ((now: PartnerDetails) => Partial<PartnerDetails>)) => void
/** Around the prices of the business itself. */
export function BusinessPrices({ draft, set, also, children }: { draft: PartnerDetails; set: SetDetails; /** Prices on the same page that are not in `draft`. */ also?: object; children: ReactNode }) {
  return <PricesIn target={{ ...draft, ...also }} quote={draft.quote} onQuote={(change) => set((now) => ({ quote: change(now.quote) }))}>{children}</PricesIn>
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
