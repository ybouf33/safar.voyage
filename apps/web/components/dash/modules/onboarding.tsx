'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, PencilLine, Plus, Trash2 } from 'lucide-react'
import { MAX_OFFER_PHOTOS, MIN_PHOTOS, moduleOf, SETUP_STEPS, type PartnerDetails, type PartnerKind, type PartnerProfileDto, type ServiceDto, type SetupStep } from '@safar/shared'
import { GEARBOX, stepWords } from '@/components/modules/labels'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from '../dict'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import { PButton, PError, refreshPartnerChrome } from '../partner-kit'
import { ServicePhoto, useLength } from '../pro/parts'
import { usePro } from '../pro/store'
import { bedroomsOf, businessStart, Card, ExtrasPart, houseBeds, HomePart, IntroField, PapersPart, PhotosPart, PlacePart, PricePart, saveCity, SpecialtyField, TeamPart, type HousePrice, type PartProps } from './business'
import { CONDITIONS_START, ConditionFields } from './conditions'
import { useDetails } from './fields'
import { OfferForm, offerWords } from './offer-form'
import { TARIFF_START, TariffFields, VehicleFields } from './tariff'

/**
 * The first sign-in of an approved partner: his business, one step after the other. Every step is
 * saved before the next one shows, so he can stop and come back. The dashboard opens at the end.
 */
export function Onboarding({ profile, kind }: { profile: PartnerProfileDto; kind: PartnerKind }) {
  const w = useW()
  const { t } = useDash()
  const router = useRouter()
  const { services, say } = usePro()
  const module = moduleOf(profile)
  const steps: readonly SetupStep[] = SETUP_STEPS[kind]
  const [at, setAt] = useState(() => Math.min(profile.details?.setup?.step ?? 0, steps.length - 1))
  const [way, setWay] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [working, setWorking] = useState(false)
  const { draft, set, busy, save } = useDetails<PartnerDetails>({ ...businessStart(kind, module), ...CONDITIONS_START[module], ...(module === 'driver' ? TARIFF_START : {}) })
  const step = steps[at]!
  const { title, body } = stepWords(step, module, kind)

  const [city, setCity] = useState(profile.city)
  /** He was told once that the map still has no pin. */
  const [warned, setWarned] = useState(false)

  // The one offer of a villa is the house. It is written with the step of its price.
  const house = kind === 'villa' ? services?.[0] : undefined
  const [price, setPrice] = useState<HousePrice | null>(null)
  const shownPrice: HousePrice = price ?? { priceCents: house?.priceCents || profile.details?.fromCents || undefined, weekendCents: house?.details?.weekendCents, highCents: house?.details?.highCents, minNights: house?.minNights ?? 1 }

  const top = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    window.scrollTo({ top: 0 })
    top.current?.focus({ preventScroll: true })
  }, [at])

  if (!draft || !services) return <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>

  const go = (next: number) => {
    setError(null)
    setWay(next > at ? 1 : -1)
    setAt(next)
  }
  /** What this step still needs, said in one sentence. */
  const lacks = (): string | null => {
    const home = draft.home ?? {}
    if (step === 'photos' && (draft.photos ?? []).length < MIN_PHOTOS[module]) return w('Add at least {n} photos to go on.', { n: MIN_PHOTOS[module] })
    if (step === 'home') {
      if (!home.bedrooms || !home.bathrooms) return w('Write how many bedrooms and bathrooms there are.')
      if (kind === 'villa' && !home.guests) return w('Write how many guests can sleep there.')
    }
    if (step === 'place') {
      if (module === 'rental' && !draft.specialties?.length) return w('Choose at least one class of cars.')
      if (!city) return w('Choose your city.')
      if (kind !== 'guide' && (draft.address ?? '').trim().length < 3) return w('Write your address.')
      if (kind !== 'guide' && !draft.place && !warned) {
        setWarned(true)
        return w('Your place is not on the map yet. Tap the map to add your pin, or press Continue again to do it later.')
      }
    }
    if (step === 'team' && !draft.specialties?.length) return w(kind === 'chef' ? 'Choose at least one cuisine.' : 'Choose at least one activity.')
    if (step === 'price' && !shownPrice.priceCents) return w('Write the price of a night.')
    if (step === 'vehicle' && (!draft.vehicle?.make?.trim() || !draft.vehicle.model?.trim() || !draft.vehicle.seats)) return w('Write the make, the model and the seats of your vehicle.')
    if (step === 'tariff' && !draft.tariff?.perKmCents) return w('Write your price per kilometre.')
    if (step === 'offers' && services.length === 0) return w(module === 'stay' ? 'Add at least one room.' : module === 'rental' ? 'Add at least one car.' : kind === 'chef' ? 'Add at least one menu.' : 'Add at least one activity.')
    return null
  }
  const writeHouse = async () => {
    const home = draft.home ?? {}
    const photos = (draft.photos ?? []).slice(0, MAX_OFFER_PHOTOS)
    // His own amounts: the ones of the house as it is, then what he has just written.
    const before = house?.details?.quote
    const quote = draft.quote ? { currency: draft.quote.currency, cents: { ...(before?.currency === draft.quote.currency ? before.cents : {}), ...draft.quote.cents } } : null
    const input = {
      type: 'stay',
      title: profile.name,
      city,
      description: draft.intro?.trim() || null,
      priceCents: shownPrice.priceCents,
      currency: 'EUR',
      unit: 'night',
      capacity: Math.max(1, home.guests ?? 1),
      minNights: shownPrice.minNights || 1,
      season: 'all',
      active: true,
      location: draft.address?.trim() || null,
      lat: draft.place?.lat ?? null,
      lon: draft.place?.lon ?? null,
      interests: [],
      level: house?.level ?? 'comfort',
      imageUrl: photos[0] ?? null,
      details: { ...house?.details, rooms: 1, beds: Math.min(100, houseBeds(home)), baths: Math.min(50, home.bathrooms ?? 0), areaM2: home.areaM2, weekendCents: shownPrice.weekendCents ?? 0, highCents: shownPrice.highCents ?? 0, photos, quote },
    }
    await apiFetch(apiPath(house ? `/partner/services/${house.id}` : '/partner/services'), { method: house ? 'PATCH' : 'POST', body: JSON.stringify(input) })
  }
  const next = async () => {
    const missing = lacks()
    if (missing) return setError(missing)
    setError(null)
    setWorking(true)
    try {
      if (step === 'place' && city !== profile.city) await saveCity(profile, city)
      if (step === 'price') await writeHouse()
      const last = at === steps.length - 1
      const beds = step === 'home' && kind === 'villa' ? { home: { ...draft.home, sleeps: bedroomsOf(draft.home) } } : {}
      if (!(await save({ ...beds, setup: { step: last ? at : at + 1, done: last } }))) return
      if (!last) return go(at + 1)
      say(w('Everything is ready. Travellers can find you now.'))
      router.replace('/partner')
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'))
    } finally {
      setWorking(false)
    }
  }

  const part: PartProps = { kind, module, draft, set }
  const wait = busy || working
  return (
    <div className="ob">
      <aside className="ob-side">
        <p>{w('Welcome, {name}', { name: profile.name })}</p>
        <h1>{w('Show travellers what you offer')}</h1>
        <ol>
          {steps.map((one, index) => (
            <li key={one}>
              <button type="button" disabled={index >= at || wait} aria-current={index === at ? 'step' : undefined} data-done={index < at || undefined} onClick={() => go(index)}>
                <i>{index < at ? <Check size={15} strokeWidth={2.6} aria-hidden="true" /> : index + 1}</i>
                {w(stepWords(one, module, kind).title)}
              </button>
            </li>
          ))}
        </ol>
        <small>{w('Every step is saved. You can stop and come back later.')}</small>
      </aside>
      <section className="ob-main" aria-labelledby="ob-title">
        <header>
          <small>{w('Step {n} of {total}', { n: at + 1, total: steps.length })}</small>
          <h2 id="ob-title" ref={top} tabIndex={-1}>{w(title)}</h2>
          {body && <p>{w(body)}</p>}
        </header>
        <div key={step} className="ob-step pm-column" style={{ '--way': way } as CSSProperties}>
          {step === 'photos' && <Card><PhotosPart {...part} /></Card>}
          {step === 'home' && <HomePart {...part} />}
          {step === 'team' && <TeamPart {...part} />}
          {step === 'place' && module === 'rental' && <Card title="Your fleet"><SpecialtyField kind={kind} draft={draft} set={set} label="Classes of cars" /><IntroField draft={draft} set={set} /></Card>}
          {step === 'place' && <PlacePart {...part} city={city} setCity={setCity} />}
          {step === 'price' && <PricePart {...part} price={shownPrice} setPrice={setPrice} />}
          {step === 'vehicle' && <VehicleFields draft={draft} set={set} />}
          {step === 'tariff' && <TariffFields draft={draft} set={set} />}
          {step === 'offers' && <Offers services={services} profile={{ ...profile, city, details: { ...profile.details, ...draft } }} />}
          {step === 'extras' && <ExtrasPart {...part} />}
          {step === 'rules' && <ConditionFields module={module} draft={draft} set={set} />}
          {step === 'papers' && <PapersPart {...part} />}
        </div>
        <footer className="ob-foot">
          {error && <PError message={error} />}
          <div>
            <PButton variant="secondary" disabled={at === 0 || wait} onClick={() => go(at - 1)}><ArrowLeft size={18} className="rtl:rotate-180" aria-hidden="true" /><span>{w('Back')}</span></PButton>
            <span className="ob-dots" aria-hidden="true">{steps.map((one, index) => <i key={one} data-on={index === at || undefined} data-done={index < at || undefined} />)}</span>
            <PButton disabled={wait} onClick={() => void next()}><span>{wait ? w('Saving…') : w(at === steps.length - 1 ? 'Finish' : 'Continue')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></PButton>
          </div>
        </footer>
      </section>
    </div>
  )
}

/** The rooms, cars or outings he has added so far, with the form of his business. */
function Offers({ services, profile }: { services: ServiceDto[]; profile: PartnerProfileDto }) {
  const w = useW()
  const { t, money } = useDash()
  const { say } = usePro()
  const length = useLength()
  const module = moduleOf(profile)
  const words = offerWords(profile)
  const [editing, setEditing] = useState<ServiceDto | 'new' | null>(null)
  const [busy, setBusy] = useState(false)
  const remove = async (service: ServiceDto) => {
    if (!window.confirm(`${t('services.delete')} – ${service.title}?`)) return
    setBusy(true)
    try {
      await apiFetch(apiPath(`/partner/services/${service.id}`), { method: 'DELETE' })
      refreshPartnerChrome()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <ul className="ob-offers">
        {services.map((service) => (
          <li key={service.id} className="sd-card">
            <ServicePhoto service={service} />
            <span className="sd-two">
              <b>{service.title}</b>
              <small>
                {[
                  service.details?.car ? w(GEARBOX[service.details.car.gearbox]) : w('Up to {n} people', { n: service.capacity }),
                  service.type === 'stay' && service.details?.rooms ? w('{n} of this kind', { n: service.details.rooms }) : '',
                  service.details?.minutes ? length(service.details.minutes) : '',
                  `${money(service.priceCents)} / ${t(`unit.${service.unit}.one` as DashKey)}`,
                ].filter(Boolean).join(' · ')}
              </small>
            </span>
            <button type="button" className="sd-icon" aria-label={`${t('services.edit')} – ${service.title}`} onClick={() => setEditing(service)}><PencilLine size={18} aria-hidden="true" /></button>
            <button type="button" className="sd-icon" disabled={busy} aria-label={`${t('services.delete')} – ${service.title}`} onClick={() => void remove(service)}><Trash2 size={18} aria-hidden="true" /></button>
          </li>
        ))}
        <li>
          <button type="button" className="ob-add" onClick={() => setEditing('new')}><Plus size={22} aria-hidden="true" />{w(words.add)}</button>
        </li>
      </ul>
      {editing !== null && <OfferForm key={editing === 'new' ? 'new' : editing.id} service={editing === 'new' ? null : editing} business={profile} onClose={() => setEditing(null)} />}
    </>
  )
}
