'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { BedDouble, Check, Plus, Sofa } from 'lucide-react'
import {
  AMENITIES,
  BEDS,
  bedsIn,
  EXTRA_UNITS,
  EXTRAS,
  manySpecialties,
  MAX_PHOTOS,
  MIN_PHOTOS,
  moduleOf,
  ONBOARD,
  PAPERS,
  ROADS,
  sleepersIn,
  SPECIALTIES,
  STAFF,
  USUAL_SEATS,
  type Extra,
  type ExtraUnit,
  type Home,
  type Papers,
  type PartnerDetails,
  type PartnerKind,
  type PartnerModule,
  type PartnerProfileDto,
  type Sleeps,
  type Specialty,
} from '@safar/shared'
import { ABOARD, AMENITY, BED, EXTRA, extraName, LICENCE, PAPER, PER, ROAD, SPECIALTY, STAFFED } from '@/components/modules/labels'
import { CityField } from '@/components/places/city-field'
import { PlacePicker } from '@/components/places/place-picker'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Head } from '../me/parts'
import { useW } from '../me/words'
import { P_INPUT } from '../partner-kit'
import { Switch } from '../pro/parts'
import { usePro } from '../pro/store'
import { BusinessPrices, Chips, Choice, Count, CurrencyPick, Field, Num, SaveBar, type SetDetails, useDetails, Yes } from './fields'
import { Photos } from './photos'

/** Every part changes the same draft: the characteristics of the business. */
export type PartProps = { kind: PartnerKind; module: PartnerModule; draft: PartnerDetails; set: SetDetails }

/** The keys each module fills in here, with what they start from. */
export function businessStart(kind: PartnerKind, module: PartnerModule): PartnerDetails {
  return {
    photos: [],
    specialties: manySpecialties(kind) ? [] : [SPECIALTIES[kind][0]],
    intro: '',
    extras: [],
    licence: '',
    papers: {},
    ...(module === 'driver' ? { roads: ['airport', 'city', 'between_cities'], years: 0 } : { address: '', place: null }),
    ...(module === 'stay' ? { amenities: [], home: kind === 'villa' ? { bedrooms: 3, salons: 1, bathrooms: 2, floors: 1, guests: 6, stars: 0, sleeps: [{ double: 1 }, { double: 1 }, { double: 1 }], staff: [], cleaningCents: 0, depositCents: 0 } : { salons: 1, floors: 1, stars: 0, staff: [] } } : {}),
    ...(module === 'activity' ? { years: 0, teamSize: 1, firstAid: false } : {}),
  }
}

export function Card({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  const w = useW()
  return (
    <section className="sd-card pm-part">
      {title && <h2>{w(title)}</h2>}
      {note && <p className="pm-note">{w(note)}</p>}
      {children}
    </section>
  )
}

/** What he is exactly: one thing for a house or a driver, several for a fleet or an activity company. */
export function SpecialtyField({ kind, draft, set, label }: Pick<PartProps, 'kind' | 'draft' | 'set'> & { label: string }) {
  const options = SPECIALTIES[kind] as readonly Specialty[]
  const on = (draft.specialties ?? []).filter((one) => options.includes(one))
  const name = (one: Specialty) => SPECIALTY[one].label
  if (manySpecialties(kind)) return <Chips label={label} options={options} value={on} name={name} onChange={(specialties) => set({ specialties })} />
  return (
    <Choice
      label={label}
      options={options}
      value={on[0]}
      name={name}
      onChange={(one) => {
        // A coach has more seats than a car: the usual number follows until he writes his own.
        const seats = USUAL_SEATS[one]
        const untouched = !draft.vehicle?.seats || draft.vehicle.seats === USUAL_SEATS[on[0] ?? one]
        set({ specialties: [one], ...(seats && untouched ? { vehicle: { ...draft.vehicle, seats } } : {}) })
      }}
    />
  )
}

export function IntroField({ draft, set, label = 'A few words for travellers' }: Pick<PartProps, 'draft' | 'set'> & { label?: string }) {
  const w = useW()
  return <Field label={label} id="b-intro"><textarea id="b-intro" rows={3} maxLength={1500} className={P_INPUT} placeholder={w('What travellers will remember about you.')} value={draft.intro ?? ''} onChange={(event) => set({ intro: event.target.value })} /></Field>
}

export function PhotosPart({ module, draft, set }: PartProps) {
  return <Photos value={draft.photos ?? []} max={MAX_PHOTOS} least={MIN_PHOTOS[module]} onChange={(photos) => set({ photos })} />
}

/* ---------- Beds and rooms ---------- */

/** The beds of every bedroom; one that he has not described yet has a double bed. */
export const bedroomsOf = (home: Home | undefined): Sleeps[] => Array.from({ length: Math.min(40, home?.bedrooms ?? 0) }, (_, index) => home?.sleeps?.[index] ?? { double: 1 })
/** The beds of a whole house, for its offer. */
export const houseBeds = (home: Home | undefined) => bedroomsOf(home).reduce((sum, one) => sum + bedsIn(one), 0) + bedsIn(home?.salonSleeps)

/** How many beds of each sort. */
export function BedCounts({ id, value, onChange }: { id: string; value: Sleeps | undefined; onChange: (next: Sleeps) => void }) {
  return (
    <div className="pm-counts">
      {BEDS.map((bed) => <Count key={bed} id={`${id}-${bed}`} label={BED[bed]} max={20} value={value?.[bed]} onChange={(count) => onChange({ ...value, [bed]: count })} />)}
    </div>
  )
}

export function HomePart({ kind, draft, set }: PartProps) {
  const w = useW()
  const home = draft.home ?? {}
  const change = (next: Partial<Home>) => set({ home: { ...home, ...next } })
  const whole = kind === 'villa'
  const rooms = whole ? bedroomsOf(home) : []
  const places = rooms.reduce((sum, one) => sum + sleepersIn(one), 0) + sleepersIn(home.salonSleeps)
  return (
    <>
      <Card>
        <SpecialtyField kind={kind} draft={draft} set={set} label="It is a" />
        <div className="pm-counts">
          <Count id="h-bedrooms" label="Bedrooms" max={500} value={home.bedrooms} onChange={(count) => change({ bedrooms: count, ...(whole ? { sleeps: bedroomsOf({ ...home, bedrooms: count }) } : {}) })} />
          <Count id="h-salons" label="Salons" value={home.salons} onChange={(salons) => change({ salons })} />
          <Count id="h-baths" label="Bathrooms" max={500} value={home.bathrooms} onChange={(bathrooms) => change({ bathrooms })} />
          <Count id="h-floors" label="Floors" value={home.floors} onChange={(floors) => change({ floors })} />
          {whole && <Count id="h-guests" label="Guests at most" max={100} value={home.guests} onChange={(guests) => change({ guests })} />}
        </div>
        <div className="pm-grid">
          <Field label="Surface" id="h-area"><Num id="h-area" end="m²" placeholder="250" value={home.areaM2} onChange={(areaM2) => change({ areaM2 })} /></Field>
        </div>
        {!whole && <Choice label="Official stars" options={['0', '1', '2', '3', '4', '5'] as const} value={String(home.stars ?? 0) as '0'} name={(one) => (one === '0' ? 'Not classified' : `${one} ★`)} onChange={(stars) => change({ stars: Number(stars) })} />}
      </Card>
      {rooms.length > 0 && (
        <Card title="Beds">
          <ol className="pm-beds">
            {rooms.map((sleeps, index) => (
              <li key={index}>
                <b><BedDouble size={18} aria-hidden="true" />{w('Bedroom {n}', { n: index + 1 })}</b>
                <BedCounts id={`h-room-${index}`} value={sleeps} onChange={(next) => change({ sleeps: rooms.map((one, at) => (at === index ? next : one)) })} />
              </li>
            ))}
            {(home.salons ?? 0) > 0 && (
              <li>
                <b><Sofa size={18} aria-hidden="true" />{w('Salons')}</b>
                <BedCounts id="h-salon" value={home.salonSleeps} onChange={(salonSleeps) => change({ salonSleeps })} />
              </li>
            )}
          </ol>
          {places > 0 && <p className="pm-note">{w('Places to sleep: {n}', { n: places })}</p>}
        </Card>
      )}
      <Card title="On site">
        <Chips label="What your guests find" options={AMENITIES} value={draft.amenities} name={(one) => AMENITY[one]} onChange={(amenities) => set({ amenities })} />
        <Chips label="Who is there for them" options={STAFF} value={home.staff} name={(one) => STAFFED[one]} onChange={(staff) => change({ staff })} />
        <IntroField draft={draft} set={set} />
      </Card>
    </>
  )
}

/** The first price of a villa. It becomes its one offer; single nights change in “Night prices”. */
export type HousePrice = { priceCents?: number; weekendCents?: number; highCents?: number; minNights?: number }
export function PricePart({ draft, set, price, setPrice }: PartProps & { price: HousePrice; setPrice: (next: HousePrice) => void }) {
  const home = draft.home ?? {}
  const change = (next: Partial<Home>) => set({ home: { ...home, ...next } })
  return (
    <BusinessPrices draft={draft} set={set} also={price}>
      <Card title="Price of the night">
        <CurrencyPick />
        <div className="pm-grid">
          <Field label="Every night" id="p-night"><Num id="p-night" money placeholder="180" path="priceCents" value={price.priceCents} onChange={(priceCents) => setPrice({ ...price, priceCents })} /></Field>
          <Field label="Friday and Saturday" hint="Empty: the same price." id="p-weekend"><Num id="p-weekend" money placeholder={price.priceCents ? String(price.priceCents / 100) : '200'} path="weekendCents" value={price.weekendCents || undefined} onChange={(weekendCents) => setPrice({ ...price, weekendCents })} /></Field>
          <Field label="June to September" hint="Empty: the same price." id="p-high"><Num id="p-high" money placeholder={price.priceCents ? String(price.priceCents / 100) : '220'} path="highCents" value={price.highCents || undefined} onChange={(highCents) => setPrice({ ...price, highCents })} /></Field>
          <Field label="Minimum stay" id="p-min"><Num id="p-min" placeholder="1" min={1} max={60} value={price.minNights} onChange={(minNights) => setPrice({ ...price, minNights })} /></Field>
        </div>
      </Card>
      <Card title="Paid at your place">
        <HouseFees home={home} change={change} />
      </Card>
    </BusinessPrices>
  )
}
function HouseFees({ home, change }: { home: Home; change: (next: Partial<Home>) => void }) {
  return (
    <div className="pm-grid">
      <Field label="Cleaning, once per stay" hint="0 when it is included." id="h-clean"><Num id="h-clean" money placeholder="0" path="home.cleaningCents" value={home.cleaningCents} onChange={(cleaningCents) => change({ cleaningCents: cleaningCents ?? 0 })} /></Field>
      <Field label="Deposit" hint="Given back at the end." id="h-deposit"><Num id="h-deposit" money placeholder="0" path="home.depositCents" value={home.depositCents} onChange={(depositCents) => change({ depositCents: depositCents ?? 0 })} /></Field>
    </div>
  )
}

/* ---------- Where ---------- */

const WHERE: Partial<Record<PartnerKind, string>> = {
  riad: 'Every room is here: you say it once for the whole riad.',
  hotel: 'Every room is here: you say it once for the whole hotel.',
  rental: 'Every car waits here: you say it once for the whole agency.',
  guide: 'Where you usually meet travellers. Each activity can have its own meeting point.',
  company: 'Where you usually meet travellers. Each activity can have its own meeting point.',
}

/** One city, one address and one pin for everything he offers. */
export function PlacePart({ kind, draft, set, city, setCity }: PartProps & { city: string; setCity: (city: string) => void }) {
  const { locale } = useDash()
  return (
    <Card note={WHERE[kind]}>
      <Field label="City" id="w-city"><CityField id="w-city" value={city} onChange={setCity} locale={locale} inputClass={P_INPUT} /></Field>
      <Field label="Address" hint="Write it, or tap your door on the map." id="w-address">
        <PlacePicker
          id="w-address"
          address={draft.address ?? ''}
          place={draft.place}
          city={city}
          locale={locale}
          inputClass={P_INPUT}
          onChange={({ address, place, city: found }) => {
            set({ ...(address !== undefined ? { address } : {}), ...(place !== undefined ? { place } : {}) })
            if (found && !city) setCity(found)
          }}
        />
      </Field>
    </Card>
  )
}
/** The city belongs to the business itself, not to its characteristics. */
export const saveCity = ({ name, type, kind, phone, whatsapp, notes, responseTargetHours }: PartnerProfileDto, city: string) =>
  apiFetch<PartnerProfileDto>(apiPath('/partners/me'), { method: 'PATCH', body: JSON.stringify({ name, type, ...(kind ? { kind } : {}), city, phone, whatsapp, notes, responseTargetHours }) })

/* ---------- Who does it ---------- */

export function TeamPart({ kind, draft, set }: PartProps) {
  const company = kind === 'company'
  return (
    <Card>
      <SpecialtyField kind={kind} draft={draft} set={set} label={company ? 'Your activities' : kind === 'chef' ? 'Your cuisines' : 'Your guide card is for'} />
      <div className="pm-counts">
        <Count id="s-years" label="Years of experience" max={80} value={draft.years} onChange={(years) => set({ years })} />
        {company && <Count id="s-team" label="People in the team" max={1000} value={draft.teamSize} onChange={(teamSize) => set({ teamSize })} />}
      </div>
      <Yes label="Someone with first-aid training is always there" on={draft.firstAid === true} onChange={(firstAid) => set({ firstAid })} />
      <IntroField draft={draft} set={set} label={company ? 'A few words for travellers' : 'Introduce yourself to travellers'} />
    </Card>
  )
}

/** What a driver's vehicle has beyond its make and seats. Shown with the vehicle in the tariff too. */
export function OnboardFields({ draft, set }: Pick<PartProps, 'draft' | 'set'>) {
  return (
    <>
      <Chips label="On board" options={ONBOARD} value={draft.vehicle?.onboard} name={(one) => ABOARD[one]} onChange={(onboard) => set({ vehicle: { ...draft.vehicle, onboard } })} />
      <Chips label="Roads you take" options={ROADS} value={draft.roads} name={(one) => ROAD[one]} onChange={(roads) => set({ roads })} />
      <div className="pm-counts"><Count id="s-years" label="Years of experience" max={80} value={draft.years} onChange={(years) => set({ years })} /></div>
      <IntroField draft={draft} set={set} label="Introduce yourself to travellers" />
    </>
  )
}

/* ---------- Services with a price ---------- */

export function ExtrasPart({ module, draft, set }: PartProps) {
  const w = useW()
  const [own, setOwn] = useState('')
  const extras = draft.extras ?? []
  const change = (id: string, next: Partial<Extra>) => set({ extras: extras.map((one) => (one.id === id ? { ...one, ...next } : one)) })
  const usual: readonly (readonly [string, ExtraUnit])[] = EXTRAS[module].filter(([id]) => id !== 'private_cook' || extras.some((one) => one.id === id)) // A chef is a service of its own now, with a menu and a price.
  const rows: Extra[] = [...usual.map(([id, per]) => extras.find((one) => one.id === id) ?? { id, per, cents: 0 }), ...extras.filter((one) => !usual.some(([id]) => id === one.id))]
  const add = () => {
    const name = own.trim()
    if (!name || extras.length >= 40) return
    const next = 1 + Math.max(0, ...extras.map((one) => Number(/^own-(\d+)$/.exec(one.id)?.[1] ?? 0)))
    set({ extras: [...extras, { id: `own-${next}`, name, cents: 0, per: 'person' }] })
    setOwn('')
  }
  return (
    <BusinessPrices draft={draft} set={set}>
    <Card>
      {extras.length > 0 && <CurrencyPick />}
      <ul className="pm-extras">
        {rows.map((row) => {
          const on = extras.some((one) => one.id === row.id)
          const name = row.id in EXTRA ? w(extraName(row)) : extraName(row)
          return (
            <li key={row.id} data-on={on || undefined}>
              <Switch on={on} label={name} onChange={() => set({ extras: on ? extras.filter((one) => one.id !== row.id) : [...extras, row] })} />
              <b>{name}</b>
              {on && (
                <>
                  <Num id={`x-${row.id}`} money placeholder="0" path={`extras.${row.id}.cents`} value={row.cents} onChange={(cents) => change(row.id, { cents: cents ?? 0 })} />
                  <select className={P_INPUT} aria-label={w('{name}: counted', { name })} value={row.per} onChange={(event) => change(row.id, { per: event.target.value as ExtraUnit })}>
                    {EXTRA_UNITS.map((unit) => <option key={unit} value={unit}>{w(PER[unit])}</option>)}
                  </select>
                  <small>{row.cents === 0 && <><Check size={14} aria-hidden="true" />{w('Included')}</>}</small>
                </>
              )}
            </li>
          )
        })}
      </ul>
      <Field label="Another service" id="x-own">
        <div className="pm-find">
          <input id="x-own" className={P_INPUT} placeholder={w('Its name, for example a massage')} maxLength={80} value={own} onChange={(event) => setOwn(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />
          <button type="button" className="sd-soft" disabled={!own.trim()} onClick={add}><Plus size={17} aria-hidden="true" />{w('Add')}</button>
        </div>
      </Field>
    </Card>
    </BusinessPrices>
  )
}

/* ---------- Papers ---------- */

const PAPER_LIKE: Partial<Record<keyof Papers | 'licence', string>> = { licence: '40000MH1234', register: 'RC 12345', taxId: '001234567000089', vehiclePermit: 'A 12345', insurer: 'Wafa Assurance', policy: 'AU-2026-12345' }

export function PapersPart({ kind, draft, set }: PartProps) {
  const papers = draft.papers ?? {}
  const change = (next: Partial<Papers>) => set({ papers: { ...papers, ...next } })
  return (
    <Card note="Only you and the Safar team see them.">
      <div className="pm-grid">
        <Field label={LICENCE[kind]} id="d-licence"><input id="d-licence" className={P_INPUT} maxLength={80} autoComplete="off" placeholder={PAPER_LIKE.licence} value={draft.licence ?? ''} onChange={(event) => set({ licence: event.target.value })} /></Field>
        {PAPERS[kind].map((key) => (
          <Field key={key} label={PAPER[key]} id={`d-${key}`}>
            <input id={`d-${key}`} type={key.endsWith('Until') ? 'date' : 'text'} className={P_INPUT} maxLength={key === 'insurer' ? 120 : 80} autoComplete="off" placeholder={PAPER_LIKE[key]} value={papers[key] ?? ''} onChange={(event) => change({ [key]: event.target.value })} />
          </Field>
        ))}
      </div>
    </Card>
  )
}

/* ---------- The page where all of it is changed later ---------- */

/** /partner/showcase — photos, rooms, services, place and papers, once the first sign-in is behind him. */
export function PartnerShowcase() {
  const { profile } = usePro()
  return profile?.kind ? <Showcase key={profile.kind} profile={profile} kind={profile.kind} /> : <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
}
function Showcase({ profile, kind }: { profile: PartnerProfileDto; kind: PartnerKind }) {
  const w = useW()
  const module = moduleOf(profile)
  const { t } = useDash()
  const { say } = usePro()
  const { draft, set, ...bar } = useDetails<PartnerDetails>(businessStart(kind, module))
  const [city, setCity] = useState(profile.city)
  const [kept, setKept] = useState(profile.city)
  // Other pages lead straight to the map.
  const ready = draft !== null
  useEffect(() => {
    if (ready && window.location.hash === '#where') document.getElementById('where')?.scrollIntoView()
  }, [ready])
  if (!draft) return null
  const save = async () => {
    if (city !== kept) {
      try {
        await saveCity(profile, city)
        setKept(city)
      } catch (caught) {
        say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
        return false
      }
    }
    return bar.save()
  }
  const part: PartProps = { kind, module, draft, set }
  const home = draft.home ?? {}
  return (
    <>
      <Head title={w('Photos and services')} body={w('What travellers see of you, and what they can ask for.')} />
      <div className="pm-column">
        <Card title="Your photos"><PhotosPart {...part} /></Card>
        {module === 'stay' && <HomePart {...part} />}
        {kind === 'villa' && <BusinessPrices draft={draft} set={set}><Card title="Paid at your place"><CurrencyPick /><HouseFees home={home} change={(next) => set({ home: { ...home, ...next } })} /></Card></BusinessPrices>}
        {module === 'activity' && <><h2 className="pm-title">{w('What you do')}</h2><TeamPart {...part} /></>}
        {module === 'rental' && <Card title="Your fleet"><SpecialtyField kind={kind} draft={draft} set={set} label="Classes of cars" /><IntroField draft={draft} set={set} /></Card>}
        {module !== 'driver' && <><h2 id="where" className="pm-title">{w('Where you are')}</h2><PlacePart {...part} city={city} setCity={setCity} /></>}
        <h2 className="pm-title">{w('Services and prices')}</h2>
        <ExtrasPart {...part} />
        <h2 className="pm-title">{w('Your papers')}</h2>
        <PapersPart {...part} />
      </div>
      <SaveBar busy={bar.busy} dirty={bar.dirty || city !== kept} undo={() => { bar.undo(); setCity(kept) }} save={save} />
    </>
  )
}
