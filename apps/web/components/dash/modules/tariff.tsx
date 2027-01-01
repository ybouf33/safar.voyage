'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Clock3, MapPin, MoonStar, Route } from 'lucide-react'
import { distanceKm, isNightRide, LEVELS, NEW_TARIFF, rideCents, SPECIALTIES, type GeoRouteDto, type PartnerDetails, type Tariff, type Vehicle } from '@safar/shared'
import { useKnownAirports } from '@/lib/airports'
import { LEVEL } from '@/components/modules/labels'
import { airportStops, CityField, type Stop } from '@/components/places/city-field'
import { useCityPoint } from '@/components/places/use-spots'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Head } from '../me/parts'
import { useW } from '../me/words'
import { P_INPUT } from '../partner-kit'
import { useLength } from '../pro/parts'
import { usePro } from '../pro/store'
import { OnboardFields, SpecialtyField } from './business'
import { BusinessPrices, Choice, CurrencyPick, Field, Num, SaveBar, type SetDetails, Time, useDetails, Yes } from './fields'

export const TARIFF_START: PartnerDetails = { tariff: NEW_TARIFF, vehicle: { seats: 4, bags: 3, ac: true, level: 'comfort' }, specialties: [SPECIALTIES.driver[0]], roads: ['airport', 'city', 'between_cities'], years: 0, intro: '' }

/** /partner/tariff — a driver sets how a road is priced; every ride in a trip is counted with it. */
export function PartnerTariff() {
  const w = useW()
  const { money } = useDash()
  const { draft, set, ...bar } = useDetails<PartnerDetails>(TARIFF_START)
  if (!draft) return <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
  return (
    <>
      <Head title={w('My tariff')} body={w('Travellers see one price for their road. It is counted from these numbers.')} />
      <div className="pm-split">
        <div className="pm-column">
          <TariffFields draft={draft} set={set} />
          <VehicleFields draft={draft} set={set} />
        </div>
        <Calculator tariff={draft.tariff ?? NEW_TARIFF} money={money} />
      </div>
      <SaveBar {...bar} />
    </>
  )
}

/** How a road is priced, on this page and in the first sign-in. */
export function TariffFields({ draft, set }: { draft: PartnerDetails; set: SetDetails }) {
  const w = useW()
  const tariff = draft.tariff ?? NEW_TARIFF
  const price = (next: Partial<Tariff>) => set({ tariff: { ...tariff, ...next } })
  return (
    <BusinessPrices draft={draft} set={set}>
      <section className="sd-card pm-part">
        <h2>{w('Price of a road')}</h2>
        <CurrencyPick />
        <div className="pm-grid">
          <Field label="Starting price" id="t-base"><Num id="t-base" placeholder="5" money path="tariff.baseCents" value={tariff.baseCents} onChange={(baseCents) => price({ baseCents: baseCents ?? 0 })} /></Field>
          <Field label="Price per kilometre" id="t-km"><Num id="t-km" placeholder="0.60" money path="tariff.perKmCents" value={tariff.perKmCents} onChange={(perKmCents) => price({ perKmCents: perKmCents ?? 0 })} /></Field>
          <Field label="Lowest price of a ride" id="t-min"><Num id="t-min" placeholder="10" money path="tariff.minimumCents" value={tariff.minimumCents} onChange={(minimumCents) => price({ minimumCents: minimumCents ?? 0 })} /></Field>
          <Field label="Way back" hint="Share of the way there." id="t-back"><Num id="t-back" placeholder="50" end="%" max={300} value={tariff.returnPercent} onChange={(returnPercent) => price({ returnPercent: returnPercent ?? 0 })} /></Field>
        </div>
      </section>
      <section className="sd-card pm-part">
        <h2>{w('Night and waiting')}</h2>
        <div className="pm-grid">
          <Field label="Night supplement" id="t-night"><Num id="t-night" placeholder="25" end="%" max={300} value={tariff.nightPercent} onChange={(nightPercent) => price({ nightPercent: nightPercent ?? 0 })} /></Field>
          <Field label="Night starts at" id="t-from"><Time id="t-from" value={tariff.nightFrom} onChange={(nightFrom) => price({ nightFrom })} /></Field>
          <Field label="Night ends at" id="t-until"><Time id="t-until" value={tariff.nightUntil} onChange={(nightUntil) => price({ nightUntil })} /></Field>
          <Field label="Free waiting" id="t-free"><Num id="t-free" placeholder="30" end="min" max={600} value={tariff.freeWaitMinutes} onChange={(freeWaitMinutes) => price({ freeWaitMinutes: freeWaitMinutes ?? 0 })} /></Field>
          <Field label="Then, per hour of waiting" id="t-wait"><Num id="t-wait" placeholder="8" money path="tariff.waitHourCents" value={tariff.waitHourCents} onChange={(waitHourCents) => price({ waitHourCents: waitHourCents ?? 0 })} /></Field>
        </div>
      </section>
      <section className="sd-card pm-part">
        <h2>{w('You and your car for a day')}</h2>
        <div className="pm-grid">
          <Field label="Price of the day" hint="0 when you do not offer it." id="t-day"><Num id="t-day" placeholder="90" money path="tariff.dayCents" value={tariff.dayCents} onChange={(dayCents) => price({ dayCents: dayCents ?? 0 })} /></Field>
          <Field label="Kilometres included" id="t-daykm"><Num id="t-daykm" placeholder="200" end="km" max={2000} value={tariff.dayKm} onChange={(dayKm) => price({ dayKm: dayKm ?? 0 })} /></Field>
        </div>
      </section>
    </BusinessPrices>
  )
}

/** The vehicle he drives, and what is in it. */
export function VehicleFields({ draft, set }: { draft: PartnerDetails; set: SetDetails }) {
  const w = useW()
  const vehicle = draft.vehicle ?? {}
  const car = (next: Partial<Vehicle>) => set({ vehicle: { ...vehicle, ...next } })
  return (
      <section className="sd-card pm-part">
        <h2>{w('Your vehicle')}</h2>
        <SpecialtyField kind="driver" draft={draft} set={set} label="It is a" />
        <div className="pm-grid">
          <Field label="Make" id="t-make"><input id="t-make" className={P_INPUT} maxLength={60} placeholder="Dacia" value={vehicle.make ?? ''} onChange={(event) => car({ make: event.target.value })} /></Field>
          <Field label="Model" id="t-model"><input id="t-model" className={P_INPUT} maxLength={60} placeholder="Lodgy" value={vehicle.model ?? ''} onChange={(event) => car({ model: event.target.value })} /></Field>
          <Field label="Year" id="t-year"><Num id="t-year" placeholder="2022" min={0} max={2100} value={vehicle.year} onChange={(year) => car({ year: year && year >= 1980 ? year : undefined })} /></Field>
          <Field label="Number plate" id="t-plate"><input id="t-plate" className={P_INPUT} placeholder="12345-A-26" maxLength={20} value={vehicle.plate ?? ''} onChange={(event) => car({ plate: event.target.value })} /></Field>
          <Field label="Passenger seats" id="t-seats"><Num id="t-seats" placeholder="4" min={1} max={60} value={vehicle.seats} onChange={(seats) => car({ seats })} /></Field>
          <Field label="Suitcases" id="t-bags"><Num id="t-bags" placeholder="3" max={60} value={vehicle.bags} onChange={(bags) => car({ bags })} /></Field>
        </div>
        <Choice label="Service level" options={LEVELS} value={vehicle.level} name={(one) => LEVEL[one]} onChange={(level) => car({ level })} />
        <Yes label="Air conditioning" on={vehicle.ac === true} onChange={(ac) => car({ ac })} />
        <OnboardFields draft={draft} set={set} />
      </section>
  )
}

/** Tries the tariff on a real road, before a traveller does. */
export function Calculator({ tariff, money }: { tariff: Tariff; money: (cents: number) => string }) {
  const w = useW()
  const length = useLength()
  const { locale } = useDash()
  const { profile, cityName } = usePro()
  const fields = useKnownAirports()
  const airports = useMemo(() => airportStops(locale, fields), [locale, fields])
  const [start, setStart] = useState<Stop | null>(null)
  const [end, setEnd] = useState<Stop | null>(null)
  const [at, setAt] = useState('10:00')
  const [back, setBack] = useState(false)
  const [wait, setWait] = useState<number | undefined>(0)
  const [road, setRoad] = useState<{ key: string; route: GeoRouteDto | null } | null>(null)
  // It starts with a road he drives often: from the airport nearest to his city into the city.
  const city = profile?.city ?? ''
  const home = useCityPoint(city)
  const begun = useRef(false)
  useEffect(() => {
    if (!home || begun.current) return
    begun.current = true
    setStart([...airports].sort((a, b) => distanceKm(home.lat, home.lon, a.lat, a.lon) - distanceKm(home.lat, home.lon, b.lat, b.lon))[0] ?? null)
    setEnd({ name: city, label: cityName(city), kind: 'city', ...home })
  }, [home, airports, city, cityName])
  const key = start && end && start.name !== end.name ? `from=${start.lat},${start.lon}&to=${end.lat},${end.lon}` : ''
  useEffect(() => {
    if (!key) return
    let gone = false
    apiFetch<{ route: GeoRouteDto | null }>(apiPath(`/geo/route?${key}`))
      .then(({ route }) => !gone && setRoad({ key, route }))
      .catch(() => !gone && setRoad({ key, route: null }))
    return () => {
      gone = true
    }
  }, [key])
  const known = road?.key === key ? road : null
  const km = !start || !end || !key ? null : known?.route ? known.route.meters / 1000 : distanceKm(start.lat, start.lon, end.lat, end.lon) * 1.3
  const total = km === null ? null : rideCents(tariff, km, { at, back, waitMinutes: wait ?? 0 })
  const pick = (id: string, label: string, stop: Stop | null, change: (next: Stop) => void) => (
    <Field label={label} id={id}><CityField id={id} value={stop?.name ?? ''} airports={airports} locale={locale} inputClass={P_INPUT} placeholder={w('City or airport')} onChange={(_, next) => change(next)} /></Field>
  )
  return (
    <aside className="sd-card pm-preview pm-fare">
      <h2><Route size={19} aria-hidden="true" />{w('Try your tariff')}</h2>
      {pick('f-from', 'From', start, setStart)}
      {pick('f-to', 'To', end, setEnd)}
      <div className="pm-grid">
        <Field label="Departure" id="f-at"><Time id="f-at" value={at} onChange={setAt} /></Field>
        <Field label="Waiting" id="f-wait"><Num id="f-wait" placeholder="0" end="min" max={1440} value={wait} onChange={setWait} /></Field>
      </div>
      <Yes label="And back" on={back} onChange={setBack} />
      {km !== null && total !== null && (
        <div className="pm-total" aria-live="polite">
          <p><MapPin size={16} aria-hidden="true" /><span>{start!.label}</span><ArrowRight size={15} className="rtl:rotate-180" aria-hidden="true" /><span>{end!.label}</span></p>
          <strong><bdi>{money(total)}</bdi></strong>
          <small>
            {known?.route ? `${Math.round(km)} km · ${length(known.route.seconds / 60)}` : w('About {km} km', { km: Math.round(km) })}
            {isNightRide(tariff, at) && <span><MoonStar size={14} aria-hidden="true" />{w('Night rate')}</span>}
            {(wait ?? 0) > tariff.freeWaitMinutes && <span><Clock3 size={14} aria-hidden="true" />{w('{n} minutes to pay', { n: (wait ?? 0) - tariff.freeWaitMinutes })}</span>}
          </small>
        </div>
      )}
    </aside>
  )
}
