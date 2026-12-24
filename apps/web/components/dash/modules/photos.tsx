'use client'

import { useRef, useState, type DragEvent } from 'react'
import { ImagePlus, Star, X } from 'lucide-react'
import { apiFetch, apiPath } from '@/lib/api'
import { compressImage } from '@/lib/photo'
import { useDash } from '../i18n'
import { useW } from '../me/words'
import './modules.css'

const MAX_SIDE = 2000
const QUALITY = 0.86

/** The photos of a business or of one offer. The first one is the cover. */
export function Photos({ value, max, least = 0, onChange }: { value: string[]; max: number; /** How many it needs. */ least?: number; onChange: (next: string[]) => void }) {
  const w = useW()
  const { t } = useDash()
  const [left, setLeft] = useState(0)
  const [over, setOver] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  // Uploads end one after the other: each one adds to the newest list.
  const now = useRef(value)
  now.current = value
  const change = (next: string[]) => {
    now.current = next
    onChange(next)
  }

  const add = async (files: File[]) => {
    const images = files.filter((file) => file.type.startsWith('image/')).slice(0, Math.max(0, max - now.current.length))
    if (images.length === 0) return
    setError(null)
    setLeft(images.length)
    for (const [index, file] of images.entries()) {
      try {
        const dataUrl = await compressImage(file, MAX_SIDE, QUALITY)
        const { url } = await apiFetch<{ url: string }>(apiPath('/partner/media'), { method: 'POST', body: JSON.stringify({ dataUrl }) })
        change([...now.current, url])
      } catch (caught) {
        setError(`${file.name}: ${caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError')}`)
      }
      setLeft(images.length - index - 1)
    }
  }
  const drop = (event: DragEvent) => {
    event.preventDefault()
    setOver(false)
    if (left === 0) void add([...event.dataTransfer.files])
  }

  return (
    <div className="pm-photos">
      <ul>
        {value.map((url, index) => (
          <li key={url} data-cover={index === 0 || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized in the browser that uploaded it */}
            <img src={url} alt={w('Photo {n}', { n: index + 1 })} loading="lazy" />
            {index === 0 ? <em>{w('Cover')}</em> : <button type="button" title={w('Make it the cover')} aria-label={w('Make it the cover')} onClick={() => change([url, ...value.filter((one) => one !== url)])}><Star size={16} aria-hidden="true" /></button>}
            <button type="button" data-remove title={w('Remove the photo')} aria-label={w('Remove the photo')} onClick={() => change(value.filter((one) => one !== url))}><X size={16} aria-hidden="true" /></button>
          </li>
        ))}
        {value.length < max && (
          <li className="pm-photos-add" data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
            <button type="button" disabled={left > 0} onClick={() => input.current?.click()}>
              <ImagePlus size={24} strokeWidth={1.7} aria-hidden="true" />
              <b>{left > 0 ? w('Sending, {n} left…', { n: left }) : w('Add photos')}</b>
              <small>{least > value.length ? w('{n} more needed', { n: least - value.length }) : w('{n} of {max}', { n: value.length, max })}</small>
            </button>
            <input
              ref={input}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              hidden
              onChange={(event) => {
                const files = [...(event.target.files ?? [])]
                event.target.value = ''
                void add(files)
              }}
            />
          </li>
        )}
      </ul>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
