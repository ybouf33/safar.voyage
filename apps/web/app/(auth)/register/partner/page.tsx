'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { ApplicationDto } from '@safar/shared'
import { PartnerDoor } from '@/components/auth/partner-door'
import { useSi } from '@/components/auth/sign-in-i18n'
import { useDash } from '@/components/dash/i18n'
import { placeName } from '@/components/landing/home/names'
import { KIND } from '@/components/modules/labels'
import { apply, useBusiness } from '@/components/partner-apply/business'
import { LinkSent } from '@/components/partner-apply/link-sent'
import { BusinessSteps } from '@/components/partner-apply/steps'

/** Partner sign-up: the questions of the landing page, then the link to his account on his WhatsApp. */
export default function PartnerRegisterPage() {
  const si = useSi()
  const { locale } = useDash()
  const business = useBusiness()
  const { draft } = business
  const [sent, setSent] = useState<ApplicationDto | null>(null)
  const [open, setOpen] = useState(true)

  return (
    <PartnerDoor
      page="join"
      pass={{ name: draft.name.trim() || si('Your business'), line: [si(KIND[draft.kind].label), draft.city && placeName(draft.city, locale)].filter(Boolean).join(' · ') }}
      points={[si('Tell us what you offer, step by step'), si('Open the link we send on WhatsApp and choose your password'), si('Add your photos and prices while Safar checks your business')]}
      foot={<Link href="/login/partner">{si('Partner login')}</Link>}
    >
      {/* Kept as it is while the link travels, so a wrong number is corrected without starting again. */}
      <div className="pd-steps" hidden={!open}>
        <BusinessSteps
          business={business}
          locale={locale}
          title={si('Become a partner')}
          titleAs="h1"
          onSubmit={async () => {
            setSent(await apply(draft, locale, sent?.ticket))
            setOpen(false)
          }}
        />
      </div>
      {!open && sent && <LinkSent sent={sent} locale={locale} titleAs="h1" onChange={() => setOpen(true)} />}
    </PartnerDoor>
  )
}
