'use client'

import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { FREE_MAP_STYLES, MAPTILER_STYLES, mapSettingsSchema, type MapSettings } from '@safar/shared'
import { addPlaces } from '@/components/places/map-places'
import { fetchStyle, resolveMapStyle, type MapProvider } from '@/components/landing/map-style'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminShell } from './shell'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from './styles'
import { AdminError, AdminNotice, AdminPageHeader, AdminSkeleton } from './ui'
import { useTx } from './wa-i18n'

maplibregl.setWorkerUrl('/vendor/maplibre-gl-worker.mjs')

const PROVIDER_NAME: Record<MapProvider, string> = { maptiler: 'MapTiler', openfreemap: 'OpenFreeMap' }

export function AdminMapPage() {
  return <AdminShell>{() => <MapContent />}</AdminShell>
}

function MapContent() {
  const tx = useTx()
  const [form, setForm] = useState<MapSettings | null>(null)
  const [saved, setSaved] = useState<MapSettings | null>(null)
  const [busy, setBusy] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    apiFetch<MapSettings>(apiPath('/admin/settings/map'))
      .then((settings) => {
        setForm(settings)
        setSaved(settings)
      })
      .catch((caught) => setMessage({ ok: false, text: caught instanceof Error ? caught.message : 'Error' }))
  }, [])

  const update = (patch: Partial<MapSettings>) => {
    setForm((current) => current && { ...current, ...patch })
    setMessage(null)
  }

  async function test(settings: MapSettings) {
    setBusy(true)
    const works = await fetchStyle(settings, 'maptiler')
    setMessage(
      works
        ? { ok: true, text: tx('MapTiler answered. The key works.') }
        : { ok: false, text: tx('MapTiler refused this key or did not answer. Visitors would see the free map.') },
    )
    setBusy(false)
  }

  async function save() {
    const parsed = mapSettingsSchema.safeParse(form)
    if (!parsed.success) return setMessage({ ok: false, text: parsed.error.issues[0]?.message ?? 'Error' })
    if (parsed.data.provider === 'maptiler' && !parsed.data.maptilerKey) {
      return setMessage({ ok: false, text: tx('Add a MapTiler key first, or use the free map.') })
    }
    setBusy(true)
    try {
      const next = await apiFetch<MapSettings>(apiPath('/admin/settings/map'), { method: 'POST', body: JSON.stringify(parsed.data) })
      setForm(next)
      setSaved(next)
      setMessage({ ok: true, text: tx('Map settings saved.') })
    } catch (caught) {
      setMessage({ ok: false, text: caught instanceof Error ? caught.message : 'Error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <AdminPageHeader title={tx('Map')} subtitle={tx('Choose the map shown in the trip planner. If it stops working, visitors get the other one automatically.')} />
      {message && (message.ok ? <AdminNotice className="mb-4">{message.text}</AdminNotice> : <AdminError className="mb-4" message={message.text} />)}
      {!form || !saved ? (
        <div className={`${CARD} p-6`}><AdminSkeleton /></div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className={`${CARD} space-y-5 p-6`}>
            <div role="radiogroup" aria-label={tx('Map')} className="grid gap-3 sm:grid-cols-2">
              {(['openfreemap', 'maptiler'] as const).map((provider) => (
                <button
                  key={provider}
                  type="button"
                  role="radio"
                  aria-checked={form.provider === provider}
                  onClick={() => update({ provider })}
                  className={cn('rounded-md border p-4 text-start transition-colors', form.provider === provider ? 'border-sneat-teal bg-sneat-teal/10' : 'border-sneat-line hover:border-sneat-teal')}
                >
                  <span className="block text-sm font-semibold text-sneat-ink">{PROVIDER_NAME[provider]}</span>
                  <span className="mt-1 block text-xs text-sneat-muted">
                    {provider === 'maptiler' ? tx('Needs an API key from cloud.maptiler.com') : tx('Free, no key needed')}
                  </span>
                </button>
              ))}
            </div>
            <div>
              <label className={LABEL} htmlFor="map-key">{tx('MapTiler API key')}</label>
              <div className="flex gap-2">
                <input id="map-key" type={showKey ? 'text' : 'password'} autoComplete="off" value={form.maptilerKey} onChange={(e) => update({ maptilerKey: e.target.value.trim() })} className={INPUT} dir="ltr" />
                <button type="button" onClick={() => setShowKey((v) => !v)} className={`${BTN_OUTLINE} h-10`}>{showKey ? tx('Hide') : tx('Show')}</button>
                <button type="button" disabled={busy || !form.maptilerKey} onClick={() => void test(form)} className={`${BTN_OUTLINE} h-10`}>{tx('Test')}</button>
              </div>
              <p className="mt-1.5 text-xs text-sneat-muted">{tx('Browsers can see this key. In MapTiler, limit it to your website address.')}</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={LABEL} htmlFor="map-mt">{tx('MapTiler style')}</label>
                <select id="map-mt" value={form.maptilerStyle} onChange={(e) => update({ maptilerStyle: e.target.value as MapSettings['maptilerStyle'] })} className={INPUT}>
                  {MAPTILER_STYLES.map((style) => <option key={style}>{style}</option>)}
                </select>
              </div>
              <div>
                <label className={LABEL} htmlFor="map-free">{tx('Free map style')}</label>
                <select id="map-free" value={form.freeStyle} onChange={(e) => update({ freeStyle: e.target.value as MapSettings['freeStyle'] })} className={INPUT}>
                  {FREE_MAP_STYLES.map((style) => <option key={style}>{style}</option>)}
                </select>
              </div>
            </div>
            <button type="button" disabled={busy} onClick={() => void save()} className={BTN_TEAL}>{tx('Save')}</button>
          </section>
          <Preview settings={saved} />
        </div>
      )}
    </div>
  )
}

/** The map visitors get with the saved settings, fallback included. */
function Preview({ settings }: { settings: MapSettings }) {
  const tx = useTx()
  const box = useRef<HTMLDivElement>(null)
  const [used, setUsed] = useState<MapProvider | 'none' | null>(null)

  useEffect(() => {
    let cancelled = false
    let map: maplibregl.Map | null = null
    setUsed(null)
    void resolveMapStyle(settings).then((found) => {
      if (cancelled || !box.current) return
      setUsed(found?.provider ?? 'none')
      if (!found) return
      map = new maplibregl.Map({ container: box.current, style: found.style, center: [-7.9891, 31.6258], zoom: 14.6, pitch: 55, bearing: -15 })
      const made = map
      made.on('style.load', () => addPlaces(made))
    })
    return () => {
      cancelled = true
      map?.remove()
    }
  }, [settings])

  return (
    <section className={`${CARD} flex flex-col p-6`}>
      <h2 className="text-base font-semibold text-sneat-ink">{tx('What visitors see')}</h2>
      <p className="mt-1 text-xs text-sneat-muted">
        {used === null ? tx('Loading…') : used === 'none' ? tx('No map provider answered.') : tx('Map in use: {name}', { name: PROVIDER_NAME[used] })}
      </p>
      <div className="cm-root relative mt-4 min-h-[380px] flex-1 overflow-hidden rounded-md"><div ref={box} className="cm-canvas" /></div>
    </section>
  )
}
