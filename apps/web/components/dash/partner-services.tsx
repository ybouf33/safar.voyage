'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, BedDouble, CalendarCheck, ChefHat, Clock3, ExternalLink, Fuel, Layers, MapPin, MapPinOff, Moon, MoonStar, Pencil, Plus, Power, Route, Settings2, Trash2, Users } from 'lucide-react'
import { isChef, LEVELS, moduleOf, type Level, type ServiceDto } from '@safar/shared'
import { FUEL, GEARBOX, LEVEL } from '@/components/modules/labels'
import { apiFetch, apiPath } from '@/lib/api'
import type { DashKey } from './dict'
import { useDash } from './i18n'
import { Dots, Empty, Head, Pill } from './me/parts'
import { useW } from './me/words'
import { OfferForm, offerWords } from './modules/offer-form'
import { useRentals } from './modules/rental-store'
import { useMoment } from './modules/rentals'
import { refreshPartnerChrome } from './partner-kit'
import { ServicePhoto, Switch, Tabs, useLength } from './pro/parts'
import { usePro } from './pro/store'

type Filter = 'all' | 'on' | 'off' | Level
const TITLE = {
  stay: ['My rooms', 'What a traveller can sleep in, with its price for the night.'],
  driver: ['My rides', 'Your tariff makes the first two. Add roads you drive for a fixed price.'],
  rental: ['My cars', 'Your catalogue. Travellers filter it by service level.'],
  activity: ['My activities', 'What travellers can join, with its days, hours and group.'],
} as const
const FIRST = {
  stay: ['Add your first room', 'It can be booked as soon as it has a price for the night.'],
  driver: ['Set your tariff first', 'Your price per kilometre is all a traveller needs to ride with you.'],
  rental: ['Add your first car', 'Travellers can rent it as soon as it is in your catalogue.'],
  activity: ['Add your first activity', 'It joins the plans of travellers who like it.'],
} as const

const VILLA = { title: ['My villa', 'The whole house, with its price for the night.'], first: ['Add the house', 'It can be booked as soon as it has a price for the night.'] } as const

const CHEF = { title: ['My menus', 'What you cook for travellers at their stay, with its group and its price.'], first: ['Add your first menu', 'Travellers can ask for it when they plan their evenings.'] } as const

/** /partner/services — the rooms, cars, rides or activities he sells, with the form of his business in a sheet. */
export function PartnerServices() {
  const w = useW()
  const { t, money } = useDash()
  const router = useRouter()
  const params = useSearchParams()
  const { services, profile, ahead, cityName, say } = usePro()
  const length = useLength()
  const moment = useMoment()
  const module = profile ? moduleOf(profile) : 'stay'
  const { rentals } = useRentals(profile !== null && module === 'rental')
  const [busy, setBusy] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  // null = sheet closed, 'new' = creating, otherwise the service being edited.
  const [editing, setEditing] = useState<ServiceDto | 'new' | 'chef' | null>(null)

  // What a driver's tariff makes is changed in the tariff.
  const open = (service: ServiceDto) => (service.details?.ride ? router.push('/partner/tariff') : setEditing(service))

  // Other pages lead here with ?new=1 or ?edit=<id>.
  const done = useRef('')
  useEffect(() => {
    const query = params.toString()
    if (!query) done.current = ''
    if (!services || !profile || !query || done.current === query) return
    done.current = query
    const wanted = services.find((one) => one.id === params.get('edit'))
    if (params.get('new') === '1') setEditing('new')
    else if (wanted) open(wanted)
    if (!wanted?.details?.ride) router.replace('/partner/services', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- answers to the address, not to every refresh of the list
  }, [params, services === null, profile === null])

  /** One change to a service, with its message at the bottom of the screen. */
  async function change(action: () => Promise<string>) {
    setBusy(true)
    try {
      say(await action())
      refreshPartnerChrome()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  const toggle = (service: ServiceDto) =>
    void change(async () => {
      await apiFetch(apiPath(`/partner/services/${service.id}`), { method: 'PATCH', body: JSON.stringify({ active: !service.active }) })
      return w(service.active ? '{title} is paused' : '{title} can be booked', { title: service.title })
    })
  const remove = (service: ServiceDto) => {
    if (!window.confirm(`${t('services.delete')} – ${service.title}?\n${t('services.deleteHint')}`)) return
    void change(async () => {
      const result = await apiFetch<{ ok: boolean; deactivated?: boolean }>(apiPath(`/partner/services/${service.id}`), { method: 'DELETE' })
      return t(result.deactivated ? 'services.deactivated' : 'services.deleted')
    })
  }

  const all = services ?? []
  const fits = (service: ServiceDto, by: Filter) => by === 'all' || (by === 'on' ? service.active : by === 'off' ? !service.active : service.level === by)
  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: t('inbox.filter.all') },
    // A fleet is looked at as travellers do: by service level.
    ...(module === 'rental' ? LEVELS.map((level) => ({ id: level as Filter, label: w(LEVEL[level]) })) : [{ id: 'on' as const, label: t('services.statusActive') }]),
    { id: 'off', label: w('Paused') },
  ]
  const words = offerWords(profile)
  const villa = profile?.kind === 'villa'
  const [title, body] = villa ? VILLA.title : profile?.kind === 'chef' ? CHEF.title : TITLE[module]
  const [first, why] = villa ? VILLA.first : profile?.kind === 'chef' ? CHEF.first : FIRST[module]
  // A villa is let as one house: once it is there, there is nothing to add.
  const full = villa && all.some((one) => one.type === 'stay')
  /** Rooms and cars are where the business is; only the business can be missing on the map. */
  const housed = module === 'stay' || module === 'rental'

  return (
    <>
      <Head title={w(title)} body={w(body)}>
        {/* The chef of a house is sold beside its rooms, once there is a room to cook for. */}
        {module === 'stay' && all.some((one) => one.type === 'stay') && <button type="button" className="sd-soft" onClick={() => setEditing('chef')}><ChefHat size={18} aria-hidden="true" />{w('Add a private chef')}</button>}
        {!full && <button type="button" className="sd-main" disabled={!profile} onClick={() => setEditing('new')}><span>{w(words.add)}</span><i><Plus size={18} aria-hidden="true" /></i></button>}
      </Head>
      {services === null || !profile ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      ) : all.length === 0 ? (
        <Empty Icon={Layers} title={w(first)} body={w(why)} action={<button type="button" className="sd-main" onClick={() => (module === 'driver' ? router.push('/partner/tariff') : setEditing('new'))}>{w(module === 'driver' ? 'My tariff' : words.add)}</button>} />
      ) : (
        <>
          {housed && profile.kind && !profile.details?.place && (
            <Link href="/partner/showcase#where" className="pm-locked pm-unplaced">
              <MapPinOff size={20} aria-hidden="true" />
              <span className="sd-two"><b>{w('Your place is not on the map yet')}</b><small>{w('Add it once: it counts for everything you offer.')}</small></span>
              <ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" />
            </Link>
          )}
          {!full && <Tabs label={w(title)} value={filter} onPick={setFilter} options={filters.map((one) => ({ ...one, count: all.filter((service) => fits(service, one.id)).length }))} />}
          <ul className="sd-trips">
            {all.filter((service) => full || fits(service, filter)).map((service) => {
              const coming = ahead.filter((row) => row.service.id === service.id).length
              const placed = service.lat !== null && service.lon !== null
              const { car, ride, route } = service.details ?? {}
              const out = car && rentals?.find((one) => one.serviceId === service.id && one.status === 'out')
              const tariff = ride === 'fare' ? profile.details?.tariff : undefined
              return (
                <li key={service.id} data-paused={!service.active || undefined}>
                  <button type="button" className="sd-trip pro-service" onClick={() => open(service)}>
                    <ServicePhoto service={service} sizes="(max-width: 720px) 100vw, 420px" />
                    <span className="sd-trip-text">
                      <b>{service.title}</b>
                      <small>{car ? [service.level && w(LEVEL[service.level]), car.plate].filter(Boolean).join(' · ') : route ? `${cityName(route.from.name)} → ${cityName(route.to.name)}` : housed && service.type === profile.type ? service.level && w(LEVEL[service.level]) : [cityName(service.city), service.location].filter(Boolean).join(' · ')}</small>
                      <span className="pro-tags">
                        <span><Users size={14} aria-hidden="true" />{service.capacity}</span>
                        {car && <span><Settings2 size={14} aria-hidden="true" />{w(GEARBOX[car.gearbox])}</span>}
                        {car && <span><Fuel size={14} aria-hidden="true" />{w(FUEL[car.fuel])}</span>}
                        {service.details?.rooms && service.type === 'stay' && !villa ? <span><BedDouble size={14} aria-hidden="true" />{w('{n} of this kind', { n: service.details.rooms })}</span> : null}
                        {service.details?.minutes ? <span><Clock3 size={14} aria-hidden="true" />{length(service.details.minutes)}</span> : null}
                        {service.type === 'stay' && service.minNights > 1 && <span><Moon size={14} aria-hidden="true" />{w('from {n}', { n: service.minNights })}</span>}
                        {ride && <span><Route size={14} aria-hidden="true" />{w('From your tariff')}</span>}
                        {coming > 0 && <span><CalendarCheck size={14} aria-hidden="true" />{w('coming up: {n}', { n: coming })}</span>}
                        {isChef(service) && module === 'stay' && <span><ChefHat size={14} aria-hidden="true" />{w('Private chef')}</span>}
                        {!placed && service.type === 'activity' && !isChef(service) && <span data-warn><MapPinOff size={14} aria-hidden="true" />{w('Not on the map')}</span>}
                      </span>
                      <span className="pro-cost">
                        {tariff ? (
                          <><b><bdi>{money(tariff.perKmCents)}</bdi></b><small>/ km</small></>
                        ) : (
                          <><b>{service.priceCents > 0 ? <bdi>{money(service.priceCents)}</bdi> : w('On request')}</b>{service.priceCents > 0 && <small>/ {t(`unit.${service.unit}.one` as DashKey)}</small>}</>
                        )}
                      </span>
                    </span>
                  </button>
                  <div className="sd-trip-top">
                    {out ? <Pill tone="sky">{w('Back {when}', { when: moment(out.endAt) })}</Pill> : <Pill tone={service.active ? 'mint' : 'grey'}>{service.active ? t('services.statusActive') : w('Paused')}</Pill>}
                    <Dots
                      label={w('Actions for {title}', { title: service.title })}
                      actions={[
                        { label: t('services.edit'), Icon: Pencil, run: () => open(service) },
                        service.type === 'stay' && { label: w('Night prices'), Icon: MoonStar, href: '/partner/nights' },
                        { label: service.active ? w('Pause') : t('services.activate'), Icon: Power, run: () => toggle(service) },
                        placed && service.type === 'activity' && { label: w('Open in Maps'), Icon: MapPin, href: `https://www.google.com/maps/search/?api=1&query=${service.lat},${service.lon}`, out: true },
                        service.website !== null && { label: w('Website'), Icon: ExternalLink, href: service.website, out: true },
                        !ride && { label: t('services.delete'), Icon: Trash2, run: () => remove(service), bad: true },
                      ]}
                    />
                  </div>
                  <div className="pro-service-switch"><Switch on={service.active} disabled={busy} label={service.active ? t('services.deactivate') : t('services.activate')} onChange={() => toggle(service)} /></div>
                </li>
              )
            })}
          </ul>
        </>
      )}
      {editing !== null && profile && <OfferForm key={typeof editing === 'string' ? editing : editing.id} chef={editing === 'chef'} service={typeof editing === 'string' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}
