'use client'

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { Accessibility, BedDouble, CarFront, Building2, Images, Clock3, Compass, Globe, MapPin, MessageCircle, Phone, Plane, Route, Share2, X } from 'lucide-react'
import type { GeoPlaceInfoDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { googlePlace, photosWord } from '@/components/places/place-words'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import './place-page.css'

/** A place as the card or the plan already knows it. What is missing is asked from open sources. */
export type PlaceSubject = {
  kind: 'airport' | 'city' | 'stay' | 'place' | 'activity' | 'agency' | 'spot'
  title: string
  /** The name open sources know it by, when the title is translated. */
  query?: string
  /** Its number on OpenStreetMap, for a place of the map itself. */
  osm?: string
  lat: number
  lon: number
  meta?: string
  type?: string
  facts?: string[]
  price?: string
  text?: string
  imageUrl?: string | null
  phone?: string | null
  website?: string | null
  /** The one thing he can decide here. */
  action?: { label: string; run: () => void }
}

const GLYPH = { airport: Plane, city: Building2, stay: BedDouble, place: BedDouble, activity: Compass, agency: CarFront, spot: MapPin }
const LEAVE_MS = 340

const mapsLink = ({ lat, lon }: { lat: number; lon: number }) => `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
export const directionsLink = ({ lat, lon }: { lat: number; lon: number }) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`
/** A site typed as "www.x.com" still has to open; anything that is not a web address does not. */
const webHref = (raw: string) => (/^https?:\/\//i.test(raw) ? raw : /^[\w-]+(\.[\w-]+)+/.test(raw) ? `https://${raw}` : null)
/** wa.me wants digits only, with the country code: a local Moroccan number becomes 212... */
const waNumber = (raw: string) => {
  const digits = raw.replace(/\D/g, '').replace(/^00/, '')
  return digits.startsWith('0') ? `212${digits.slice(1)}` : digits
}

/** Hands the place to the phone's own share sheet, or copies its link. True when it was copied. */
export async function sharePlace(place: { title: string; meta?: string; lat: number; lon: number }): Promise<boolean> {
  const url = mapsLink(place)
  const text = [place.title, place.meta].filter(Boolean).join(' · ')
  try {
    if (navigator.share) {
      await navigator.share({ title: place.title, text, url })
      return false
    }
    await navigator.clipboard.writeText(`${text}\n${url}`)
    return true
  } catch {
    // He closed the share sheet: nothing to do.
    return false
  }
}

export const placeInfoPath = (place: { kind: string; name: string; lat: number; lon: number; osm?: string }, locale: string) =>
  `/geo/place?name=${encodeURIComponent(place.name)}&at=${place.lat},${place.lon}&kind=${place.kind}&lang=${locale}${place.osm ? `&osm=${place.osm}` : ''}`

function usePlaceInfo(place: PlaceSubject | null) {
  const { locale } = useLanguage()
  const [found, setFound] = useState<{ key: string; info: GeoPlaceInfoDto | null } | null>(null)
  const name = place?.query ?? place?.title ?? ''
  const key = place ? placeInfoPath({ ...place, name }, locale) : ''
  useEffect(() => {
    if (!key) return
    let gone = false
    apiFetch<{ place: GeoPlaceInfoDto | null }>(apiPath(key)).then(
      ({ place: info }) => !gone && setFound({ key, info }),
      () => !gone && setFound({ key, info: null }),
    )
    return () => {
      gone = true
    }
  }, [key])
  return { info: found?.key === key ? found.info : null, loading: Boolean(key) && found?.key !== key }
}

/** Opens the page of a place from a pin or a row; the phone's Back closes it. */
export function usePlace() {
  const [spot, setSpot] = useState<{ place: PlaceSubject; from: DOMRect | null } | null>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onBack = () => setOpen(false)
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [])
  return {
    show: (place: PlaceSubject, from?: HTMLElement | null) => {
      setSpot({ place, from: from?.getBoundingClientRect() ?? null })
      setOpen(true)
      window.history.pushState({ ...window.history.state, tripPlace: true }, '')
    },
    page: {
      place: spot?.place ?? null,
      from: spot?.from,
      open,
      onClose: () => {
        setOpen(false)
        if (window.history.state?.tripPlace) window.history.back()
      },
    },
  }
}

/**
 * One place on a page of its own: its photo behind, everything about it on a card in front. It
 * grows out of what was tapped and closes with the cross, Escape, Back, or a pull downwards.
 */
export function PlacePage({ place, open, from, side, page, onClose, onCopied }: { place: PlaceSubject | null; open: boolean; from?: DOMRect | null; side?: boolean; /** Over a page that scrolls, not inside the planner's own screen. */ page?: boolean; onClose: () => void; onCopied?: () => void }) {
  const st = useSt()
  const { locale, dir } = useLanguage()
  const [shown, setShown] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const cross = useRef<HTMLButtonElement>(null)
  const { info, loading } = usePlaceInfo(shown ? place : null)
  const [broken, setBroken] = useState('')

  useEffect(() => {
    if (open) return setShown(true)
    const timer = window.setTimeout(() => setShown(false), LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [open])
  useEffect(() => {
    if (!open || !shown) return
    const before = document.activeElement as HTMLElement | null
    cross.current?.focus({ preventScroll: true })
    return () => {
      if (before?.isConnected) before.focus?.({ preventScroll: true })
    }
  }, [open, shown])

  // Where it grows from is only known against its own box, and before anything is painted.
  useLayoutEffect(() => {
    const node = root.current
    const layer = node?.parentElement?.getBoundingClientRect()
    if (!node || !layer) return
    const edges = from ? { '--t': from.top - layer.top, '--b': layer.bottom - from.bottom, '--l': from.left - layer.left, '--r': layer.right - from.right } : {}
    for (const name of ['--t', '--b', '--l', '--r'] as const) {
      const value = (edges as Record<string, number>)[name]
      if (value === undefined) node.style.removeProperty(name)
      else node.style.setProperty(name, `${Math.max(0, Math.round(value))}px`)
    }
    node.style.removeProperty('--pull')
  }, [shown, from])

  // Pulled down by its photo it follows the finger, and lets go past a third of the way.
  const pull = useRef<{ y: number; at: number } | null>(null)
  const follow = (y: number) => root.current?.style.setProperty('--pull', `${Math.max(0, y)}px`)
  const drag = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      if ((event.target as HTMLElement).closest('a, button')) return
      pull.current = { y: event.clientY, at: performance.now() }
      event.currentTarget.setPointerCapture(event.pointerId)
      root.current?.setAttribute('data-pulled', '')
    },
    onPointerMove: (event: PointerEvent<HTMLDivElement>) => pull.current && follow(event.clientY - pull.current.y),
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => {
      const begin = pull.current
      pull.current = null
      root.current?.removeAttribute('data-pulled')
      if (!begin) return
      const way = event.clientY - begin.y
      if (way > 140 || (way > 40 && way / (performance.now() - begin.at) > 0.6)) onClose()
      else follow(0)
    },
    onPointerCancel: () => {
      pull.current = null
      root.current?.removeAttribute('data-pulled')
      follow(0)
    },
  }

  if (!shown || !place) return null
  const Glyph = GLYPH[place.kind]
  const own = place.imageUrl && broken !== place.imageUrl ? place.imageUrl : null
  const shot = info?.photo && broken !== info.photo.url ? info.photo : null
  const picture = own ?? shot?.url ?? null
  const phone = place.phone ?? info?.phone ?? null
  const site = webHref(place.website ?? info?.website ?? '')
  const text = info?.about?.text ?? place.text ?? null
  const address = info?.address ?? place.meta ?? null
  const far = (meters: number) =>
    meters < 950 ? st('{n} m', { n: Math.max(10, Math.round(meters / 10) * 10) }) : st('{km} km', { km: new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : locale, { maximumFractionDigits: 1 }).format(meters / 1000) })
  const share = async () => {
    if (await sharePlace({ ...place, meta: place.type })) onCopied?.()
  }

  return (
    <div className={page ? 'pp-layer pp-layer--page' : 'pp-layer'} data-side={side || undefined} data-closing={!open || undefined} inert={!open} dir={dir} lang={locale} onKeyDown={(event) => event.key === 'Escape' && (event.stopPropagation(), onClose())}>
      {side && <button type="button" className="pp-scrim" aria-label={st('Close')} tabIndex={-1} onClick={onClose} />}
      <div ref={root} className="pp" role="dialog" aria-modal="true" aria-label={place.title}>
        <div className="pp-photo" data-empty={!picture || undefined} data-wait={(!picture && loading) || undefined} {...drag}>
          {picture ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={picture} src={picture} alt="" draggable={false} referrerPolicy="no-referrer" onError={() => setBroken(picture)} />
          ) : (
            <Glyph size={72} strokeWidth={1.2} aria-hidden="true" />
          )}
          {!own && shot && !shot.exact && <span className="pp-near">{st('Nearby: {place}', { place: shot.title })}</span>}
        </div>
        <div className="pp-top">
          <button ref={cross} type="button" className="pp-round" aria-label={st('Close')} onClick={onClose}>
            <X size={21} aria-hidden="true" />
          </button>
          <button type="button" className="pp-round" aria-label={st('Share')} onClick={() => void share()}>
            <Share2 size={19} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-card">
          <div className="pp-scroll">
            {(place.type || place.facts?.length) && <p className="pp-kind">{[place.type, ...(place.facts ?? [])].filter(Boolean).join(' · ')}</p>}
            <h2 dir="auto">{place.title}</h2>
            {place.price && <p className="pp-price">{place.price}</p>}
            {text ? (
              <p className="pp-text" dir="auto" lang={info?.about?.lang}>
                {text}
              </p>
            ) : (
              loading && (
                <span className="pp-bones" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
              )
            )}

            <div className="pp-keys">
              <a href={directionsLink(place)} target="_blank" rel="noreferrer noopener">
                <i>
                  <Route size={20} aria-hidden="true" />
                </i>
                {st('Directions')}
              </a>
              {place.kind === 'spot' && (
                <a href={googlePlace({ ...place, name: place.query ?? place.title })} target="_blank" rel="noreferrer noopener" aria-label={photosWord(locale)[1]}>
                  <i>
                    <Images size={20} aria-hidden="true" />
                  </i>
                  {photosWord(locale)[0]}
                </a>
              )}
              {phone && (
                <a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                  <i>
                    <Phone size={20} aria-hidden="true" />
                  </i>
                  {st('Call')}
                </a>
              )}
              {phone && (
                <a href={`https://wa.me/${waNumber(phone)}`} target="_blank" rel="noreferrer noopener">
                  <i>
                    <MessageCircle size={20} aria-hidden="true" />
                  </i>
                  WhatsApp
                </a>
              )}
              {site && (
                <a href={site} target="_blank" rel="noreferrer noopener">
                  <i>
                    <Globe size={20} aria-hidden="true" />
                  </i>
                  {st('Website')}
                </a>
              )}
              <button type="button" onClick={() => void share()}>
                <i>
                  <Share2 size={20} aria-hidden="true" />
                </i>
                {st('Share')}
              </button>
            </div>

            {(address || info?.hours || info?.wheelchair) && (
              <ul className="pp-facts">
                {address && (
                  <li>
                    <MapPin size={18} aria-hidden="true" />
                    <span dir="auto">{address}</span>
                  </li>
                )}
                {info?.hours && (
                  <li>
                    <Clock3 size={18} aria-hidden="true" />
                    <span dir="ltr">{info.hours}</span>
                  </li>
                )}
                {info?.wheelchair && (
                  <li>
                    <Accessibility size={18} aria-hidden="true" />
                    <span>{st({ yes: 'Wheelchair accessible', limited: 'Partly wheelchair accessible', no: 'Not wheelchair accessible' }[info.wheelchair])}</span>
                  </li>
                )}
              </ul>
            )}

            {info && info.near.length > 0 && (
              <section className="pp-around">
                <h3>{st('What is around')}</h3>
                <ul>
                  {info.near.map((one) => (
                    <li key={one.title}>
                      <a href={mapsLink(one)} target="_blank" rel="noreferrer noopener">
                        <b dir="auto">{one.title}</b>
                        <small>{far(one.meters)}</small>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {(info?.about || (!own && shot)) && (
              <p className="pp-source" dir="auto">
                {!own && shot && (
                  <a href={shot.source} target="_blank" rel="noreferrer noopener">
                    {st('Photo: {credit}', { credit: [shot.credit ?? 'Wikimedia Commons', shot.licence].filter(Boolean).join(', ') })}
                  </a>
                )}
                {info?.about && (
                  <a href={info.about.url} target="_blank" rel="noreferrer noopener">
                    {st('Text: Wikipedia, CC BY-SA')}
                  </a>
                )}
              </p>
            )}
          </div>
          {place.action && (
            <button type="button" className="pp-go" onClick={place.action.run}>
              {place.action.label}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
