'use client'

import { useEffect, useId, useState } from 'react'
import { addDaysIso, type ChangeItemInput, type ChangeOptionDto, type PartnerModule } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { TYPE_ICON, TYPE_TONE, useDates } from '../me/parts'
import { useW } from '../me/words'
import { Num } from '../modules/fields'
import type { Row } from './store'

export const moduleOfRow = ({ service }: Row): PartnerModule => (service.type === 'transport' ? (service.details?.car ? 'rental' : 'driver') : service.type)

/** Why he says no, in the words of his own business. */
const REASONS: Record<PartnerModule, string[]> = {
  stay: ['We are fully booked on these dates', 'We are closed on these dates', 'The group is too large for us'],
  driver: ['I already have a ride at this time', 'I do not drive this road', 'The group is too large for my car', 'I am not working that day'],
  rental: ['No car is free on these dates', 'This car is in repair', 'We are closed on these dates'],
  activity: ['The outing is full', 'There are too few participants', 'The weather does not allow it', 'We are closed on these dates'],
}
const EXAMPLE: Record<PartnerModule, string> = { stay: 'High season, larger room…', driver: 'Toll, night hours, longer road…', rental: 'High season, delivery to the airport…', activity: 'Private outing, transport included…' }
const WHICH: Record<PartnerModule, string> = { stay: 'Room', driver: 'Vehicle', rental: 'Car', activity: 'Activity' }

export function ReasonFields({ row, reason, optional = false, onChange }: { row: Row; reason: string; optional?: boolean; onChange: (reason: string) => void }) {
  const w = useW()
  const { t } = useDash()
  const id = useId()
  return (
    <>
      <label htmlFor={id}>{optional ? w('Reason (optional)') : t('inbox.reason')}</label>
      <div className="pro-reasons">
        {REASONS[moduleOfRow(row)].map((one) => (
          <button key={one} type="button" aria-pressed={reason === w(one)} onClick={() => onChange(w(one))}>{w(one)}</button>
        ))}
      </div>
      <input id={id} className="pro-input" maxLength={500} placeholder={t('inbox.reasonPlaceholder')} value={reason} onChange={(event) => onChange(event.target.value)} />
    </>
  )
}

/** A proposal while he writes it. */
export type Draft = { price: string; dayIndex: number; serviceId: string; note: string }

const written = (cents: number | null) => (cents ? String(cents / 100) : '')

/** The request as it is, or the proposal he already made. */
export const draftOf = ({ item }: Row): Draft => ({
  price: written(item.offeredPriceCents ?? item.proposedTotalCents),
  dayIndex: item.offeredDayIndex ?? item.dayIndex,
  serviceId: item.offeredService?.id ?? item.serviceId,
  note: item.offerNote ?? '',
})

/** What a draft says. `same` when it is only what the traveller asked for, so there is nothing to propose. */
export function readDraft({ item }: Row, draft: Draft): { cents: number; valid: boolean; same: boolean; body: ChangeItemInput } {
  const cents = Math.round(Number(draft.price.replace(',', '.')) * 100)
  return {
    cents,
    valid: Number.isFinite(cents) && cents > 0,
    same: cents === item.proposedTotalCents && draft.dayIndex === item.dayIndex && draft.serviceId === item.serviceId,
    body: { priceCents: cents, dayIndex: draft.dayIndex, serviceId: draft.serviceId, message: draft.note.trim() },
  }
}

/** What he may propose instead, read from the server when he opens his changes. */
export function useChangeOptions(row: Row, open: boolean): ChangeOptionDto[] {
  const [options, setOptions] = useState<ChangeOptionDto[]>([])
  useEffect(() => {
    if (!open) return
    let here = true
    // Without them he can still change the price.
    apiFetch<ChangeOptionDto[]>(apiPath(`/partner/items/${row.item.id}/options`)).then((found) => here && setOptions(found), () => undefined)
    return () => {
      here = false
    }
  }, [row.item.id, open])
  return options
}

/** What he can do instead: another of his offers, another day, another price, and why. */
export function ChangeFields({ row, options, draft, onChange }: { row: Row; options: ChangeOptionDto[]; draft: Draft; onChange: (draft: Draft) => void }) {
  const w = useW()
  const { t, money } = useDash()
  const { show } = useDates()
  const id = useId()
  const { item, plan, service } = row
  const Icon = TYPE_ICON[service.type]
  const kind = moduleOfRow(row)
  const chosen = options.find((one) => one.serviceId === draft.serviceId)
  const days = chosen?.days ?? []
  /** What this choice costs by his own prices; for the offer he was asked for, what the traveller read. */
  const usual = chosen ? chosen.totalCents : item.proposedTotalCents
  const { cents } = readDraft(row, draft)

  function pick(option: ChangeOptionDto) {
    // A price he wrote himself stays; a listed one follows the choice.
    const listed = cents === usual || !draft.price
    const near = [...option.days].sort((a, b) => Math.abs(a - draft.dayIndex) - Math.abs(b - draft.dayIndex))[0]
    onChange({ ...draft, serviceId: option.serviceId, dayIndex: option.days.includes(draft.dayIndex) ? draft.dayIndex : (near ?? item.dayIndex), price: listed ? written(option.totalCents) : draft.price })
  }

  return (
    <div className="pro-change">
      {options.length > 1 && (
        <div className="pro-field" role="group" aria-labelledby={`${id}which`}>
          <p id={`${id}which`}>{w(WHICH[kind])}</p>
          <ul className="pro-picks">
            {options.map((option) => (
              <li key={option.serviceId}>
                <button type="button" aria-pressed={option.serviceId === draft.serviceId} onClick={() => pick(option)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- may come from the partner's own site */}
                  {option.imageUrl ? <img src={option.imageUrl} alt="" loading="lazy" /> : <span className="sd-chip" data-tone={TYPE_TONE[service.type]}><Icon size={18} aria-hidden="true" /></span>}
                  <span className="sd-two">
                    <b>{option.title}</b>
                    <small>{option.serviceId === item.serviceId && <>{w('Asked for')} · </>}{option.totalCents ? <bdi>{money(option.totalCents)}</bdi> : w('Price on request')}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {days.length > 1 && (
        <div className="pro-field" role="group" aria-labelledby={`${id}day`}>
          <p id={`${id}day`}>{w('Day')}</p>
          <div className="pro-reasons">
            {days.map((index) => (
              <button key={index} type="button" aria-pressed={index === draft.dayIndex} onClick={() => onChange({ ...draft, dayIndex: index })}>
                {show(addDaysIso(plan.startDate, index), { weekday: 'short', day: 'numeric', month: 'short' })}
                {index === item.dayIndex && <small> · {w('Asked for')}</small>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="pro-price">
        <label htmlFor={`${id}price`}>{w('Total price for the traveller')}</label>
        <Num id={`${id}price`} money max={1_000_000} placeholder="0" value={cents > 0 ? cents : undefined} onChange={(next) => onChange({ ...draft, price: written(next ?? null) })} />
        {usual ? (
          <div role="group" aria-label={t('inbox.finalPrice')}>
            {[-10, 0, 10].map((step) => {
              const value = step === 0 ? usual : Math.round((usual * (100 + step)) / 10_000) * 100
              return <button key={step} type="button" aria-pressed={cents === value} onClick={() => onChange({ ...draft, price: written(value) })}>{step !== 0 && <bdi>{step > 0 ? '+' : '−'}{Math.abs(step)} % · </bdi>}<bdi>{money(value)}</bdi></button>
            })}
          </div>
        ) : null}
      </div>
      <div className="pro-field pro-word">
        <label htmlFor={`${id}word`}>{w('A word for the traveller (optional)')}</label>
        <input id={`${id}word`} className="pro-input" maxLength={300} placeholder={w(EXAMPLE[kind])} value={draft.note} onChange={(event) => onChange({ ...draft, note: event.target.value })} />
        <p>{w('The traveller sees your proposal first and accepts or refuses it. Nothing is booked before.')}</p>
      </div>
    </div>
  )
}

/** A proposal that is with the traveller: what he was asked, and what he would do instead. */
export function ProposalNote({ row }: { row: Row }) {
  const w = useW()
  const { money } = useDash()
  const { show } = useDates()
  const { item, plan } = row
  const day = (index: number) => show(addDaysIso(plan.startDate, index), { weekday: 'short', day: 'numeric', month: 'short' })
  const old = item.proposedTotalCents
  return (
    <span className="sd-two pro-proposal">
      <b>{w('The traveller decides about your proposal')}</b>
      {item.offeredService && <small>{item.offeredService.title}</small>}
      {item.offeredDayIndex !== null && <small><s>{day(item.dayIndex)}</s> {day(item.offeredDayIndex)}</small>}
      {item.offeredPriceCents !== null && <small>{old && old !== item.offeredPriceCents ? <><s><bdi>{money(old)}</bdi></s> </> : null}<bdi>{money(item.offeredPriceCents)}</bdi></small>}
      {item.offerNote && <small dir="auto">{item.offerNote}</small>}
    </span>
  )
}
