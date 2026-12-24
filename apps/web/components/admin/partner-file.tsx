'use client'

import { useCallback, useState } from 'react'
import { PAPERS, termsOf, type ServiceType } from '@safar/shared'
import { useDash } from '@/components/dash/i18n'
import { LICENCE, PAPER } from '@/components/modules/labels'
import { Terms } from '@/components/modules/terms'
import { moduleSay } from '@/lib/module-words'
import { BTN_OUTLINE } from './styles'
import type { AdminPartner } from './types'
import { AdminModal } from './ui'

/** "Details" of a partner row: what he wrote in his application or at his first sign-in, papers included. */
export function PartnerFile({ partner }: { partner: AdminPartner }) {
  const { locale, money } = useDash()
  const say = moduleSay(locale)
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const { details, kind } = partner
  if (!details || !kind) return null
  const papers: [string, string | undefined][] = [
    [LICENCE[kind], details.licence],
    ...PAPERS[kind].map((key): [string, string | undefined] => [PAPER[key], details.papers?.[key]]),
    ['Number plate', details.vehicle?.plate],
    ['Number of rooms', details.roomCount ? String(details.roomCount) : undefined],
    ['Number of cars', details.fleetCount ? String(details.fleetCount) : undefined],
    ['Price, from', details.fromCents ? money(details.fromCents) : undefined],
    ['Email', details.email],
  ]
  const filled = papers.filter(([, value]) => value)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${BTN_OUTLINE} me-2 h-8`}>{say('Details')}</button>
      <AdminModal open={open} onClose={close} title={partner.name} subtitle={details.setup?.done === false ? say('First sign-in not finished') : undefined}>
        <div className="mt-5 grid max-h-[68vh] gap-5 overflow-y-auto text-start text-sneat-ink">
          <Terms terms={termsOf({ name: partner.name, kind, details })} type={partner.type as ServiceType} say={say} money={money} />
          <section className="tm">
            <h3>{say('Papers and private details')}</h3>
            {filled.length === 0 && <p>{say('Nothing filled in yet.')}</p>}
            <ul className="tm-extras">
              {filled.map(([label, value]) => (
                <li key={label}><span>{say(label)}</span><b dir="auto">{value}</b></li>
              ))}
            </ul>
          </section>
        </div>
      </AdminModal>
    </>
  )
}
