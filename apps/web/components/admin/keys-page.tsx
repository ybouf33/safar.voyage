'use client'

import { useCallback, useEffect, useState } from 'react'
import { apiFetch, apiPath } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminShell } from './shell'
import { BTN_OUTLINE, BTN_TEAL, CARD, INPUT, LABEL } from './styles'
import { AdminError, AdminNotice, AdminPageHeader, AdminSkeleton } from './ui'
import { useTx } from './wa-i18n'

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
  const tx = useTx()
  const [state, setState] = useState<KeyState | null>(null)
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setState(await apiFetch<KeyState>(apiPath('/admin/settings/geocoder')))
    } catch {
      setMessage({ ok: false, text: tx('Could not read the key state.') })
    }
  }, [tx])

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
      setMessage({ ok: true, text: tx('Key saved. The search uses it from now on.') })
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : tx('The key was not saved.') })
    } finally {
      setBusy(false)
    }
  }

  async function clear() {
    setBusy(true)
    setMessage(null)
    try {
      setState(await apiFetch<KeyState>(apiPath('/admin/settings/geocoder'), { method: 'DELETE' }))
      setMessage({ ok: true, text: tx('Key removed. The search falls back to the server environment, if it has one.') })
    } catch {
      setMessage({ ok: false, text: tx('The key was not removed.') })
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <AdminPageHeader title={tx('API keys')} subtitle={tx('Keys the server uses. They are never sent to a browser.')} />
      {message && (message.ok ? <AdminNotice>{message.text}</AdminNotice> : <AdminError message={message.text} />)}
      {!state ? (
        <AdminSkeleton rows={3} />
      ) : (
        <section className={cn(CARD, 'max-w-2xl space-y-5 p-5')}>
          <div>
            <p className={LABEL}>{tx('LocationIQ token (place search)')}</p>
            <p className="mt-1 text-sm text-[#6b7280]">
              {state.configured
                ? tx('Current key: {masked} — {source}', { masked: state.masked, source: tx(SOURCE_LABEL[state.source]) })
                : tx('No key yet. Without one the search falls back to OpenStreetMap Nominatim.')}
            </p>
          </div>

          <div>
            <label className={LABEL} htmlFor="geocoder-key">
              {tx('Replace the key')}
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
              {tx('The saved key is never shown again: paste a new one to replace it.')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" disabled={busy || value.trim().length < 12} onClick={() => void save()} className={BTN_TEAL}>
              {tx('Save key')}
            </button>
            <button type="button" disabled={busy || !state.configured || state.source !== 'database'} onClick={() => void clear()} className={BTN_OUTLINE}>
              {tx('Remove saved key')}
            </button>
          </div>
        </section>
      )}
    </>
  )
}
