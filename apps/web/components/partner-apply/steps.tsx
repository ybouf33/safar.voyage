'use client'

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, BedDouble, Car, Compass, LoaderCircle, LockKeyhole } from 'lucide-react'
import { AMENITIES, manySpecialties, moduleOf, ONBOARD, PARTNER_KINDS, PICKUPS, ROADS, SPECIALTIES, SPOKEN, USUAL_SEATS, type PartnerKind, type PartnerModule, type ServiceType, type Specialty } from '@safar/shared'
import { isIntlPhone } from '@/components/auth/phone-verify'
import { dictionaries, type Locale } from '@/components/landing/dictionary'
import { PhoneField } from '@/components/landing/phone-field'
import { ABOARD, AMENITY, KIND, LANGUAGE, LICENCE, PICKUP, ROAD, SPECIALTY } from '@/components/modules/labels'
import { CityField } from '@/components/places/city-field'
import { PlacePicker } from '@/components/places/place-picker'
import { moduleSay } from '@/lib/module-words'
import type { Business, Facts, Texts } from './business'
import './steps.css'
import { convertCents, CURRENCIES, neatCents, type Currency } from '@safar/shared'
import { currencyName, CURRENCY_WORDS } from '@/components/currency/words'
import { useCurrency } from '@/lib/currency'

const TYPES: [ServiceType, typeof BedDouble][] = [
  ['stay', BedDouble],
  ['activity', Compass],
  ['transport', Car],
]
type StepId = 'what' | 'first' | 'second' | 'third' | 'where' | 'reach'
const stepsOf = (module: PartnerModule): StepId[] => ['what', 'first', 'second', ...(module === 'driver' ? (['third'] as const) : []), 'where', 'reach']
/** The questions about the business itself, in groups that fit one screen. */
const FACT_TITLES: Record<PartnerModule, string[]> = {
  stay: ['Your place in numbers', 'The comfort you offer'],
  driver: ['The car you drive', 'Your rides and prices', 'What clients find in your car'],
  rental: ['Your fleet and prices', 'How clients rent from you'],
  activity: ['What you lead', 'Your price and languages'],
}
/** The few things guests ask for first; the whole list comes with the first sign-in. */
const MAIN_AMENITIES = ['wifi', 'breakfast', 'pool', 'air_conditioning', 'heating', 'parking', 'hammam', 'terrace', 'kitchen', 'restaurant'] as const satisfies readonly (typeof AMENITIES)[number][]
/** What a field shows while it is empty. */
const NAME_LIKE: Record<PartnerKind, string> = { riad: 'Riad Al Manar', hotel: 'Hôtel Atlas', villa: 'Villa Bahia', driver: 'Youssef Transport', rental: 'Atlas Rent a Car', guide: 'Amina Guide', company: 'Sahara Quad', chef: 'Chef Amina' }
const LICENCE_LIKE: Record<PartnerKind, string> = { riad: '40000MH1234', hotel: '40000HT1234', villa: '40000VL1234', driver: 'A 12345', rental: 'RC 12345', guide: 'G-1234', company: 'RC 12345', chef: 'CP 12345' }

type Say = ReturnType<typeof moduleSay>

/**
 * The questions to a new partner, one short screen after the other: only the buttons move between
 * them. The landing page and the partner sign-up ask the same, and both end with a link on his WhatsApp.
 */
export function BusinessSteps({ business, locale, title, titleAs: Title = 'h3', intro, onSubmit }: {
  business: Business
  locale: Locale
  /** What this form is, above every step. */
  title: string
  titleAs?: 'h1' | 'h3'
  intro?: string
  /** Sends everything. What it throws is shown under the last step. */
  onSubmit: () => Promise<void>
}) {
  const say = moduleSay(locale)
  const words = dictionaries[locale].partners.form
  const { draft, set, setFacts, pickKind, pickType } = business
  const { type, kind, facts } = draft
  const module = moduleOf({ type, kind })
  const steps = stepsOf(module)
  const [at, setAt] = useState(0)
  const [way, setWay] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const step = steps[at]!
  const last = at === steps.length - 1
  /** A house, a hotel and an agency stand somewhere; a driver and a guide come to the traveller. */
  const fixed = module === 'stay' || module === 'rental'

  const root = useRef<HTMLFormElement>(null)
  const head = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    head.current?.focus({ preventScroll: true })
    const top = root.current?.getBoundingClientRect().top ?? 0
    if (top < 0) window.scrollBy({ top: top - 96, behavior: 'smooth' })
  }, [at])
  useEffect(() => setError(null), [draft])

  const go = (next: number) => {
    setError(null)
    setWay(next > at ? 1 : -1)
    setAt(next)
  }
  /** What this step still needs, said in one sentence. */
  const lacks = (): string | null => {
    if (step === 'first' && facts.specialties.length === 0) return say(kind === 'rental' ? 'Choose at least one class of cars.' : kind === 'chef' ? 'Choose at least one cuisine.' : 'Choose at least one activity.')
    if (step === 'where') {
      if (draft.name.trim().length < 2) return say('Write the name of your business.')
      if (!draft.city.trim()) return say('Choose your city.')
    }
    if (step === 'reach') {
      if (!isIntlPhone(draft.phone)) return say('Enter your WhatsApp number with its country code.')
      if (!/^\S+@\S+\.\S{2,}$/.test(draft.email.trim())) return say('Check your email address.')
    }
    return null
  }
  const next = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const missing = lacks()
    if (missing) return setError(missing)
    if (!last) return go(at + 1)
    setBusy(true)
    setError(null)
    try {
      await onSubmit()
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : words.error)
    } finally {
      setBusy(false)
    }
  }

  const heading = step === 'what' ? words.type : step === 'where' ? say('Name and place of your business') : step === 'reach' ? say('How do we reach you?') : say(kind === 'chef' && step === 'first' ? 'What you cook' : FACT_TITLES[module][['first', 'second', 'third'].indexOf(step)]!)
  const facet = { kind, module, facts, set: setFacts, say, locale }
  return (
    <form ref={root} className="pa" onSubmit={next} noValidate>
      <header>
        <p>
          <span>{title}</span>
          <span>{say('Step {n} of {total}', { n: at + 1, total: steps.length })}</span>
        </p>
        <div className="pa-bar" aria-hidden="true">
          {steps.map((one, index) => (
            <i key={one} data-on={index <= at || undefined} />
          ))}
        </div>
        <Title ref={head} tabIndex={-1}>{heading}</Title>
      </header>

      <div key={step} className="pa-step" style={{ '--way': way } as CSSProperties}>
        {step === 'what' && (
          <>
            {intro && <p className="pa-wide pa-intro">{intro}</p>}
            <div className="pa-kinds pa-wide" role="radiogroup" aria-label={words.type}>
              {TYPES.map(([one, Icon]) => {
                const [label, detail] = words.types[one].split(/\s[—–-]\s/)
                return (
                  <label key={one} title={detail}>
                    <input type="radio" name="partner-type" value={one} checked={type === one} onChange={() => pickType(one)} aria-label={words.types[one]} />
                    <Icon strokeWidth={1.8} aria-hidden="true" />
                    <span>{label}</span>
                  </label>
                )
              })}
            </div>
            <fieldset key={type} className="pa-wide pa-sorts">
              <legend>{say(type === 'stay' ? 'What kind of place is it?' : type === 'transport' ? 'How do you work?' : 'Who leads the outings?')}</legend>
              <div className="pa-kinds pa-kinds--named" data-n={PARTNER_KINDS[type].length}>
                {PARTNER_KINDS[type].map((one) => {
                  const { label, hint, Icon } = KIND[one]
                  return (
                    <label key={one} className="pa-kind">
                      <input type="radio" name="partner-kind" value={one} checked={kind === one} onChange={() => pickKind(one)} />
                      <Icon strokeWidth={1.8} aria-hidden="true" />
                      <span>
                        <b>{say(label)}</b>
                        <small>{say(hint)}</small>
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <p className="pa-wide pa-lock">
              <LockKeyhole aria-hidden="true" />
              {say('Your dashboard is built for this business. The type cannot be changed later.')}
            </p>
          </>
        )}
        {step === 'first' && <KindFacts {...facet} part={0} />}
        {step === 'second' && <KindFacts {...facet} part={1} />}
        {step === 'third' && <KindFacts {...facet} part={2} />}
        {step === 'where' && (
          <>
            <div className="pa-wide">
              <label htmlFor="partner-name">{words.name}</label>
              <input id="partner-name" className="pa-input" placeholder={NAME_LIKE[kind]} maxLength={120} value={draft.name} onChange={(event) => set({ name: event.target.value })} autoComplete="organization" />
            </div>
            <div className="pa-wide">
              <label htmlFor="partner-city">{words.city}</label>
              <CityField id="partner-city" value={draft.city} onChange={(city) => set({ city })} locale={locale} inputClass="pa-input" />
            </div>
            {fixed && (
              <div className="pa-wide">
                <label htmlFor="partner-address">{say(kind === 'rental' ? 'Address of the agency' : 'Address')}</label>
                <PlacePicker
                  id="partner-address"
                  folded
                  address={facts.address}
                  place={facts.place}
                  city={draft.city}
                  locale={locale}
                  inputClass="pa-input"
                  onChange={({ address, place, city: found }) => {
                    setFacts({ ...(address !== undefined ? { address } : {}), ...(place !== undefined ? { place } : {}) })
                    if (found && !draft.city) set({ city: found })
                  }}
                />
              </div>
            )}
          </>
        )}
        {step === 'reach' && (
          <>
            <div className="pa-wide">
              <label htmlFor="partner-phone">{words.phone}</label>
              <PhoneField id="partner-phone" value={draft.phone} onChange={(phone) => set({ phone })} locale={locale} searchLabel={say('Search a country or code')} noResults={say('No country found')} inputClassName="pa-input" look="tl-phone pa-phone" />
              <small>{say('We send the link to your account to this number.')}</small>
            </div>
            <div className="pa-wide">
              <label htmlFor="partner-email">{words.email}</label>
              <input id="partner-email" type="email" inputMode="email" className="pa-input" dir="ltr" placeholder="contact@example.com" value={draft.email} onChange={(event) => set({ email: event.target.value })} autoComplete="email" />
              <small>{say('You sign in with it.')}</small>
            </div>
            <div className="pa-wide">
              <label htmlFor="partner-notes">
                {words.notes} <small>({words.emailHint})</small>
              </label>
              <textarea id="partner-notes" rows={2} maxLength={2000} className="pa-input" placeholder={words.notesPlaceholder} value={draft.notes} onChange={(event) => set({ notes: event.target.value })} />
            </div>
          </>
        )}
      </div>

      <footer>
        {error && <p role="alert" className="pa-error">{error}</p>}
        <div>
          {at > 0 && (
            <button type="button" className="pa-back" disabled={busy} onClick={() => go(at - 1)}>
              <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
              <span>{say('Back')}</span>
            </button>
          )}
          <button type="submit" className="pa-next" disabled={busy}>
            {last ? say(busy ? 'Sending your link…' : 'Get my link on WhatsApp') : say('Continue')}
            <i aria-hidden="true">{busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight className="rtl:-scale-x-100" />}</i>
          </button>
        </div>
      </footer>
    </form>
  )
}

/** What this business alone is asked: bedrooms for a villa, a price by the kilometre for a driver, a fleet for an agency. */
function KindFacts({ kind, module, facts, set, say, locale, part }: { locale: Locale; kind: PartnerKind; module: PartnerModule; facts: Facts; set: (next: Partial<Facts>) => void; say: Say; part: 0 | 1 | 2 }) {
  const text = (key: Texts, label: string, extra?: { wide?: boolean; mode?: 'numeric' | 'decimal'; placeholder?: string }) => (
    <div key={key} className={extra?.wide ? 'pa-wide' : undefined}>
      <label htmlFor={`partner-${key}`}>{say(label).replace('€', facts.currency)}</label>
      <input id={`partner-${key}`} className="pa-input" type="text" inputMode={extra?.mode} placeholder={extra?.placeholder} maxLength={extra?.mode ? 12 : key === 'licence' ? 80 : key === 'car' ? 60 : 200} value={facts[key]} onChange={(event) => set({ [key]: event.target.value })} />
    </div>
  )
  const count = (key: Texts, label: string, placeholder: string, wide = false) => text(key, label, { mode: 'numeric', placeholder, wide })
  /** `one` keeps a single choice. */
  const chips = <T extends string>(label: string, all: readonly T[], name: (one: T) => string, on: readonly T[], pick: (next: T[]) => void, one = false) => (
    <div className="pa-wide" role="group" aria-label={say(label)}>
      <span className="pa-label">{say(label)}</span>
      <div className="pa-chips">
        {all.map((id) => (
          <button key={id} type="button" aria-pressed={on.includes(id)} onClick={() => pick(one ? [id] : on.includes(id) ? on.filter((other) => other !== id) : [...on, id])}>
            {say(name(id))}
          </button>
        ))}
      </div>
    </div>
  )
  const { live } = useCurrency()
  const inHis = (amount: string, next: Currency) => {
    const cents = Math.round(Number(amount.replace(',', '.')) * 100)
    return live && amount.trim() && Number.isFinite(cents) ? String(neatCents(convertCents(cents, facts.currency, next, live.rates)) / 100) : amount
  }
  const currency = live && (
    <div className="pa-wide">
      <label htmlFor="partner-currency">{CURRENCY_WORDS[locale].pricesIn}</label>
      <select
        id="partner-currency"
        className="pa-input"
        value={facts.currency}
        onChange={(event) => {
          const next = event.target.value as Currency
          set({ currency: next, from: inHis(facts.from, next), start: inHis(facts.start, next), perKm: inHis(facts.perKm, next) })
        }}
      >
        {CURRENCIES.map((code) => <option key={code} value={code}>{code} · {currencyName(code, locale)}</option>)}
      </select>
    </div>
  )
  const sort = (label: string) =>
    chips(
      label,
      SPECIALTIES[kind] as readonly Specialty[],
      (one) => SPECIALTY[one].label,
      facts.specialties,
      (specialties) => set({ specialties, ...(module === 'driver' && specialties[0] ? { seats: String(USUAL_SEATS[specialties[0]] ?? facts.seats) } : {}) }),
      !manySpecialties(kind),
    )
  const languages = chips('Languages you speak', SPOKEN, (one) => LANGUAGE[one], facts.languages, (next) => set({ languages: next }))
  const licence = text('licence', LICENCE[kind], { wide: true, placeholder: LICENCE_LIKE[kind] })

  if (module === 'stay')
    return part === 0 ? (
      <>
        {sort('Which one exactly?')}
        {kind === 'villa' ? (
          <>
            {count('bedrooms', 'Bedrooms', '4')}
            {count('salons', 'Salons', '2')}
            {count('baths', 'Bathrooms', '3')}
          </>
        ) : (
          count('rooms', 'Number of rooms', '8')
        )}
        {count('guests', 'Guests at most', kind === 'villa' ? '8' : '16')}
        {currency}
        {text('from', kind === 'villa' ? 'Price of the house per night, from (€)' : 'Price per night, from (€)', { mode: 'decimal', placeholder: kind === 'villa' ? '180' : '60', wide: true })}
        {kind === 'hotel' && chips('Official stars', ['0', '1', '2', '3', '4', '5'] as const, (one) => (one === '0' ? 'Not classified' : `${one} ★`), [facts.stars], ([stars]) => set({ stars }), true)}
      </>
    ) : (
      <>
        {chips('What your guests find', MAIN_AMENITIES, (one) => AMENITY[one], facts.amenities.filter((one): one is (typeof MAIN_AMENITIES)[number] => (MAIN_AMENITIES as readonly string[]).includes(one)), (amenities) => set({ amenities }))}
        {licence}
      </>
    )
  if (module === 'driver')
    return part === 0 ? (
      <>
        {sort('Your vehicle')}
        {text('car', 'Make and model', { placeholder: 'Dacia Lodgy', wide: true })}
        {count('year', 'Year', '2022')}
        {count('seats', 'Passenger seats', '4')}
      </>
    ) : part === 1 ? (
      <>
        {currency}
        {text('start', 'Starting price (€)', { mode: 'decimal', placeholder: '5' })}
        {text('perKm', 'Price per kilometre (€)', { mode: 'decimal', placeholder: '0.60' })}
        {chips('Roads you take', ROADS, (one) => ROAD[one], facts.roads, (roads) => set({ roads }))}
        {languages}
      </>
    ) : (
      <>
        {chips('On board', ONBOARD, (one) => ABOARD[one], facts.onboard, (onboard) => set({ onboard }))}
        {licence}
      </>
    )
  if (module === 'rental')
    return part === 0 ? (
      <>
        {sort('Classes of cars')}
        {count('cars', 'Number of cars', '12')}
        {currency}
        {text('from', 'Price per day, from (€)', { mode: 'decimal', placeholder: '30' })}
      </>
    ) : (
      <>
        {chips('Where clients get the car', PICKUPS, (one) => PICKUP[one], facts.pickups, (pickups) => set({ pickups }))}
        {count('minAge', 'Minimum age of the driver', '21', true)}
        {licence}
      </>
    )
  return part === 0 ? (
    <>
      {sort(kind === 'company' ? 'Your activities' : kind === 'chef' ? 'Your cuisines' : 'Your guide card is for')}
      {count('years', 'Years of experience', '5', kind !== 'company')}
      {kind === 'company' && count('team', 'People in the team', '6')}
    </>
  ) : (
    <>
      {currency}
      {text('from', 'Price per person, from (€)', { mode: 'decimal', placeholder: '35', wide: true })}
      {languages}
      {licence}
    </>
  )
}
