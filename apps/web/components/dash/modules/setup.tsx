'use client'

import { useState } from 'react'
import { LockKeyhole } from 'lucide-react'
import { PARTNER_KINDS, type PartnerKind, type PartnerProfileDto } from '@safar/shared'
import { KIND } from '@/components/modules/labels'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { TYPE_TONE } from '../me/parts'
import { useW } from '../me/words'
import { PButton, refreshPartnerChrome } from '../partner-kit'
import { usePro } from '../pro/store'
import './modules.css'

/** A business from before the modules says once what it is. Until then it keeps the usual pages. */
export function KindSetup() {
  const w = useW()
  const { t } = useDash()
  const { profile, say } = usePro()
  const [kind, setKind] = useState<PartnerKind | null>(null)
  const [busy, setBusy] = useState(false)
  if (!profile || profile.kind) return null
  const save = async () => {
    if (!kind) return
    setBusy(true)
    try {
      const { name, type, city, phone, whatsapp, notes, responseTargetHours } = profile
      await apiFetch<PartnerProfileDto>(apiPath('/partners/me'), { method: 'PATCH', body: JSON.stringify({ name, type, city, phone, whatsapp, notes, responseTargetHours, kind }) })
      say(w('Your dashboard is ready'))
      refreshPartnerChrome()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="sd-card pm-setup">
      <h2>{w('What kind of business is {name}?', { name: profile.name })}</h2>
      <p>{w('Your dashboard shows the tools of this business.')}</p>
      <div className="pro-kinds" data-n={PARTNER_KINDS[profile.type].length} role="group" aria-label={w('Kind of business')}>
        {PARTNER_KINDS[profile.type].map((one) => {
          const { label, hint, Icon } = KIND[one]
          return (
            <button key={one} type="button" data-tone={TYPE_TONE[profile.type]} aria-pressed={kind === one} onClick={() => setKind(one)}>
              <i><Icon size={19} aria-hidden="true" /></i>
              {w(label)}
              <small>{w(hint)}</small>
            </button>
          )
        })}
      </div>
      <footer>
        <span><LockKeyhole size={16} aria-hidden="true" />{w('You choose it once. It cannot be changed later.')}</span>
        <PButton disabled={!kind || busy} onClick={() => void save()}>{busy ? w('Saving…') : w('Confirm')}</PButton>
      </footer>
    </section>
  )
}
