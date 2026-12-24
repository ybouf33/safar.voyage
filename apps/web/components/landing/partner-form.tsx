'use client'

import { useState } from 'react'
import type { ApplicationDto } from '@safar/shared'
import { apply, useBusiness } from '@/components/partner-apply/business'
import { LinkSent } from '@/components/partner-apply/link-sent'
import { BusinessSteps } from '@/components/partner-apply/steps'
import { useLanguage } from './language'

/** Partner application on the landing page: the shared steps in the card of the page (.hm-form in home.css). */
export function PartnerForm() {
  const { t, locale } = useLanguage()
  const business = useBusiness()
  const [sent, setSent] = useState<ApplicationDto | null>(null)
  const [open, setOpen] = useState(true)

  return (
    <div className="hm-form">
      {/* Kept as it is while the link travels, so a wrong number is corrected without starting again. */}
      <div hidden={!open}>
        <BusinessSteps
          business={business}
          locale={locale}
          title={t.partners.formTitle}
          intro={t.partners.formIntro}
          onSubmit={async () => {
            setSent(await apply(business.draft, locale, sent?.ticket))
            setOpen(false)
          }}
        />
      </div>
      {!open && sent && <LinkSent sent={sent} locale={locale} onChange={() => setOpen(true)} />}
    </div>
  )
}
