'use client'

import { useEffect, useRef, useState } from 'react'
import { LockKeyhole, LogOut } from 'lucide-react'
import { PARTNER_KINDS, type PartnerKind, type PartnerProfileDto } from '@safar/shared'
import { KIND } from '@/components/modules/labels'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { TYPE_TONE } from '../me/parts'
import { useW } from '../me/words'
import { PButton, refreshPartnerChrome } from '../partner-kit'
import { usePro } from '../pro/store'
import './modules.css'

/** A business from before the modules says once what it is. Its dashboard opens with the answer: until then only signing out leaves this. */
export function KindSetup({ onLeave }: { onLeave: () => void }) {
  const w = useW()
  const { t } = useDash()
  const { profile, say } = usePro()
  const [kind, setKind] = useState<PartnerKind | null>(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const box = useRef<HTMLDialogElement>(null)
  const asked = Boolean(profile && !profile.kind)
  useEffect(() => {
    if (asked && !box.current?.open) box.current?.showModal()
  }, [asked])
  if (!profile || profile.kind) return null
  const save = async () => {
    if (!kind) return
    setBusy(true)
    setProblem('')
    try {
      const { name, type, city, phone, whatsapp, notes, responseTargetHours } = profile
      await apiFetch<PartnerProfileDto>(apiPath('/partners/me'), { method: 'PATCH', body: JSON.stringify({ name, type, city, phone, whatsapp, notes, responseTargetHours, kind }) })
      say(w('Your dashboard is ready'))
      refreshPartnerChrome()
    } catch (caught) {
      // Said in the popup: a toast would be behind it.
      setProblem(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'))
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={box}
      className="pm-ask"
      aria-labelledby="pm-ask-title"
      onKeyDown={(event) => event.key === 'Escape' && event.preventDefault()}
      onCancel={(event) => event.preventDefault()}
      onClose={() => box.current?.showModal()}
    >
      <div className="sd-card pm-setup">
      <h2 id="pm-ask-title">{w('What kind of business is {name}?', { name: profile.name })}</h2>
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
      <p className="pm-once"><LockKeyhole size={16} aria-hidden="true" />{w('You choose it once. It cannot be changed later.')}</p>
      {problem && <p role="alert" className="pm-problem">{problem}</p>}
      <footer>
        <PButton variant="ghost" onClick={onLeave}><LogOut size={16} className="rtl:rotate-180" aria-hidden="true" />{t('common.signOut')}</PButton>
        <PButton disabled={!kind || busy} onClick={() => void save()}>{busy ? w('Saving…') : w('Confirm')}</PButton>
      </footer>
      </div>
    </dialog>
  )
}
