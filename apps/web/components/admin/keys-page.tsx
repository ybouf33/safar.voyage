'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { ChannexKey } from './channex-key'
import { AdminShell } from './shell'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from './styles'
import { AdminError, AdminNotice, AdminPageHeader, AdminSkeleton } from './ui'
import { useA } from './words'

type KeyState = { configured: boolean; masked: string; source: 'database' | 'environment' | 'none' }

const SOURCE_LABEL: Record<KeyState['source'], string> = {
  database: 'Saved here',
  environment: 'From the server environment',
  none: 'Not set',
}

export function AdminKeysPage() {
  return <AdminShell>{() => <KeysContent />}</AdminShell>
}

function KeysContent() {
  const a = useA()
  const [state, setState] = useState<KeyState | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setState(await apiFetch<KeyState>(apiPath('/admin/settings/geocoder')))
    } catch {
      setMessage({ ok: false, text: a('Could not read the key state.') })
    }
  }, [a])

  useEffect(() => {
    void load()
  }, [load])

  async function save() {
    setBusy(true)
    setMessage(null)
    try {
      const next = await apiFetch<KeyState>(apiPath('/admin/settings/geocoder'), {
        method: 'POST',
        body: JSON.stringify({ locationIqKey: value }),
      })
      setState(next)
      setValue('')
      setMessage({ ok: true, text: a('Key saved. The search uses it from now on.') })
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : a('The key was not saved.') })
    } finally {
      setBusy(false)
    }
  }

  async function clear() {
    setBusy(true)
    setMessage(null)
    try {
      setState(await apiFetch<KeyState>(apiPath('/admin/settings/geocoder'), { method: 'DELETE' }))
      setMessage({ ok: true, text: a('Key removed. The search falls back to the server environment, if it has one.') })
    } catch {
      setMessage({ ok: false, text: a('The key was not removed.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader title={a('API keys')} subtitle={a('Keys the server uses. They are never sent to a browser.')} />
      <ChannexKey />
      {message && (message.ok ? <AdminNotice>{message.text}</AdminNotice> : <AdminError message={message.text} />)}
      {!state ? (
        <AdminSkeleton rows={3} />
      ) : (
        <section className={cn(CARD, 'max-w-2xl space-y-5 p-5')}>
          <div>
            <p className={LABEL}>{a('LocationIQ token (place search)')}</p>
            <p className="mt-1 text-sm text-[#6b7280]">
              {state.configured
                ? a('Current key: {masked} — {source}', { masked: state.masked, source: a(SOURCE_LABEL[state.source]) })
                : a('No key yet. Without one the search falls back to OpenStreetMap Nominatim.')}
            </p>
          </div>

          <div>
            <label className={LABEL} htmlFor="geocoder-key">
              {a('Replace the key')}
            </label>
            <input
              id="geocoder-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="pk.…"
              className={cn(INPUT, 'mt-1.5 w-full')}
            />
            <p className="mt-1 text-xs text-[#6b7280]">
              {a('The saved key is never shown again: paste a new one to replace it.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || value.trim().length < 12} onClick={() => void save()} className={BTN_TEAL}>
              {a('Save key')}
            </button>
            <button type="button" disabled={busy || !state.configured || state.source !== 'database'} onClick={() => void clear()} className={BTN_OUTLINE}>
              {a('Remove saved key')}
            </button>
          </div>
        </section>
      )}
    </>
  )
}
