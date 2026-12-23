'use client'

import { useEffect, useState } from 'react'
import { Globe, MessageCircle, Phone, Share2, X } from 'lucide-react'
import { useSt } from '../start-i18n'

/** What the map's معلومات button hands over: the place as the callout already knows it. */
export type InfoPlace = {
  title: string
  meta: string
  price: string
  url: string | null
  phone?: string | null
  type?: string
}

/** wa.me wants digits only, with the country code: a local Moroccan number becomes +212... */
const waNumber = (raw: string) => {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return ''
  if (digits.startsWith('212')) return digits
  if (digits.startsWith('0')) return `212${digits.slice(1)}`
  return digits
}

/** A site typed as "www.x.com" still has to open. */
const webHref = (raw: string) => (/^https?:\/\//i.test(raw) ? raw : `https://${raw}`)

export function PlaceInfoSheet({ place, onClose }: { place: InfoPlace; onClose: () => void }) {
  const st = useSt()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const share = async () => {
    const url = place.url ? webHref(place.url) : window.location.href
    const text = [place.title, place.meta].filter(Boolean).join(' \u00b7 ')
    try {
      if (navigator.share) {
        await navigator.share({ title: place.title, text, url })
        return
      }
      await navigator.clipboard.writeText(`${text} ${url}`.trim())
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // He closed the share sheet: nothing to do.
    }
  }

  const wa = place.phone ? waNumber(place.phone) : ''

  return (
    <div className="pl-info" role="dialog" aria-modal="true" aria-label={place.title}>
      <button type="button" className="pl-info-scrim" aria-label={st('Close')} onClick={onClose} />
      <div className="pl-info-sheet">
        <span className="pl-info-grab" aria-hidden="true" />
        <button type="button" className="pl-info-x" aria-label={st('Close')} onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
        <div className="pl-info-head">
          <div className="pl-info-name">
            <b dir="auto">{place.title}</b>
            {place.type ? <em>{place.type}</em> : null}
          </div>
          {place.meta ? <small dir="auto">{place.meta}</small> : null}
          {place.price ? <small className="pl-info-price">{place.price}</small> : null}
        </div>
        <div className="pl-info-actions">
          {place.phone ? (
            <a className="pl-info-btn" href={`tel:${place.phone.replace(/\s+/g, '')}`}>
              <Phone size={17} aria-hidden="true" />
              <span>{st('Call')}</span>
            </a>
          ) : null}
          {wa ? (
            <a className="pl-info-btn" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer noopener">
              <MessageCircle size={17} aria-hidden="true" />
              <span>{st('WhatsApp')}</span>
            </a>
          ) : null}
          {place.url ? (
            <a className="pl-info-btn" href={webHref(place.url)} target="_blank" rel="noreferrer noopener">
              <Globe size={17} aria-hidden="true" />
              <span>{st('Website')}</span>
            </a>
          ) : null}
          <button type="button" className="pl-info-btn" onClick={share}>
            <Share2 size={17} aria-hidden="true" />
            <span>{copied ? st('Link copied') : st('Share')}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
