'use client'

import { useState } from 'react'
import { Check } from 'lucide-react'
import { businessInput, useBusiness } from '@/components/partner-apply/business'
import { BusinessSteps } from '@/components/partner-apply/steps'
import { apiFetch, apiPath } from '@/lib/api'
import { moduleSay } from '@/lib/module-words'
import { useLanguage } from './language'

/** Partner application on the landing page: the shared steps in the card of the page (.hm-form in home.css). */
export function PartnerForm() {
  const { t, locale } = useLanguage()
  const say = moduleSay(locale)
  const f = t.partners.form
  const business = useBusiness()
  const [sent, setSent] = useState(false)

  if (sent)
    return (
      <div className="hm-form hm-form--sent" role="status">
        <span>
          <Check strokeWidth={2.6} aria-hidden="true" />
        </span>
        <h3>{f.successTitle}</h3>
        <p>{f.successBody}</p>
        <p>{say('Once approved, you sign in and add your photos, what you offer and your prices, step by step.')}</p>
        <button
          type="button"
          onClick={() => {
            business.reset()
            setSent(false)
          }}
          className="hm-btn hm-btn--navy"
        >
          {f.another}
        </button>
      </div>
    )

  return (
    <div className="hm-form">
      <BusinessSteps
        business={business}
        locale={locale}
        title={t.partners.formTitle}
        intro={t.partners.formIntro}
        submit={f.submit}
        sending={f.submitting}
        onSubmit={async () => {
          try {
            await apiFetch(apiPath('/partners/apply'), { method: 'POST', body: JSON.stringify(businessInput(business.draft)) })
          } catch {
            throw new Error(f.error)
          }
          setSent(true)
        }}
      />
    </div>
  )
}
