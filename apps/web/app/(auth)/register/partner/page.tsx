'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { UserDto } from '@safar/shared'
import { PartnerDoor } from '@/components/auth/partner-door'
import { CodeStep, requestPhoneCode } from '@/components/auth/phone-verify'
import { useSi } from '@/components/auth/sign-in-i18n'
import { useDash } from '@/components/dash/i18n'
import { homeFor } from '@/components/dash/roles'
import { placeName } from '@/components/landing/home/names'
import { KIND } from '@/components/modules/labels'
import { businessInput, useBusiness } from '@/components/partner-apply/business'
import { BusinessSteps } from '@/components/partner-apply/steps'
import { apiFetch, apiPath } from '@/lib/api'

/** Partner sign-up: the business, asked as on the landing page, then the code sent to his WhatsApp. */
export default function PartnerRegisterPage() {
  const router = useRouter()
  const si = useSi()
  const { locale } = useDash()
  const business = useBusiness()
  const { draft } = business
  const [password, setPassword] = useState('')
  const [stage, setStage] = useState<'steps' | 'code' | 'in'>('steps')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const message = (caught: unknown, fallback: string) => (caught instanceof Error && caught.message ? si(caught.message) : si(fallback))
  const sendCode = async () => {
    try {
      await requestPhoneCode({ phone: draft.phone, email: draft.email.trim(), locale })
    } catch (caught) {
      throw new Error(message(caught, 'We could not send the WhatsApp code.'))
    }
  }

  async function verify(code: string) {
    setCodeError(null)
    setBusy(true)
    try {
      const input = businessInput(draft)
      const me = await apiFetch<UserDto>(apiPath('/auth/partner/register'), {
        method: 'POST',
        body: JSON.stringify({ email: draft.email.trim(), password, name: input.name, phone: input.phone, code, business: input }),
      })
      setStage('in')
      router.replace(homeFor(me.role))
      router.refresh()
    } catch (caught) {
      setCodeError(message(caught, 'This code is not correct.'))
      setBusy(false)
    }
  }

  return (
    <PartnerDoor
      page="join"
      pass={{ name: draft.name.trim() || si('Your business'), line: [si(KIND[draft.kind].label), draft.city && placeName(draft.city, locale)].filter(Boolean).join(' · ') }}
      open={stage === 'in'}
      points={[si('Tell us what you offer, step by step'), si('Safar checks your business and approves it'), si('Then you add your photos and your prices')]}
      foot={<Link href="/login/partner">{si('Partner login')}</Link>}
    >
      {/* Kept as it is while he reads the code, so nothing is lost if he goes back. */}
      <div className="pd-steps" hidden={stage !== 'steps'}>
        <BusinessSteps
          business={business}
          locale={locale}
          title={si('Become a partner')}
          titleAs="h1"
          account={{ password, setPassword }}
          submit={si('Send the WhatsApp code')}
          sending={si('Sending the code…')}
          onSubmit={async () => {
            await sendCode()
            setCodeError(null)
            setStage('code')
          }}
        />
      </div>
      {stage !== 'steps' && (
        <CodeStep
          phone={draft.phone}
          busy={busy}
          error={codeError}
          onComplete={(code) => void verify(code)}
          onResend={async () => {
            setCodeError(null)
            await sendCode().catch((caught: Error) => setCodeError(caught.message))
          }}
          onBack={() => {
            setStage('steps')
            setCodeError(null)
          }}
          t={si}
        />
      )}
    </PartnerDoor>
  )
}
