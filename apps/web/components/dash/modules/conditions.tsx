'use client'

import type { ReactNode } from 'react'
import { DOCUMENTS, FUEL_POLICIES, HOUSE_RULES, moduleOf, PICKUPS, SPOKEN, termsOf, type PartnerDetails, type PartnerModule } from '@safar/shared'
import { DOCUMENT, FUEL_POLICY, LANGUAGE, PICKUP, RULE } from '@/components/modules/labels'
import { Terms } from '@/components/modules/terms'
import { useDash } from '../i18n'
import { Head } from '../me/parts'
import { useW } from '../me/words'
import { P_INPUT } from '../partner-kit'
import { usePro } from '../pro/store'
import { BusinessPrices, Chips, Choice, CurrencyPick, Field, Num, SaveBar, type SetDetails, Time, useDetails, Yes } from './fields'

const SHARED = { documents: [], languages: [], cancelHours: 48, moreRules: '' } satisfies PartnerDetails
export const CONDITIONS_START: Record<PartnerModule, PartnerDetails> = {
  stay: { ...SHARED, documents: ['passport'], checkIn: '15:00', checkInUntil: '22:00', checkOut: '11:00', rules: [], touristTaxCents: 0 },
  driver: { ...SHARED, cancelHours: 24 },
  rental: { ...SHARED, documents: ['passport', 'driving_licence'], openFrom: '08:00', openUntil: '20:00', minAge: 21, licenceYears: 2, pickups: ['agency'], deliveryCents: 0, fuelPolicy: 'full_full' },
  activity: { ...SHARED, cancelHours: 24, pickupIncluded: false, insured: false },
}
const PAGE: Record<PartnerModule, { title: string; body: string }> = {
  stay: { title: 'House rules', body: 'Arrival times, rules and documents. Travellers read them before they book.' },
  driver: { title: 'Conditions', body: 'What travellers know before they ride with you.' },
  rental: { title: 'Rental terms', body: 'Who can drive, what to bring and where the car waits.' },
  activity: { title: 'Conditions', body: 'What travellers know before they join you.' },
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  const w = useW()
  return <section className="sd-card pm-part"><h2>{w(title)}</h2>{children}</section>
}

/** /partner/conditions — what this kind of business asks from a traveller, with the text he will read beside it. */
export function PartnerConditions() {
  const { profile } = usePro()
  // The fields of one module never mix with those of another.
  return profile ? <Conditions key={moduleOf(profile)} module={moduleOf(profile)} /> : <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
}

function Conditions({ module }: { module: PartnerModule }) {
  const w = useW()
  const { money } = useDash()
  const { profile } = usePro()
  const { draft, set, ...bar } = useDetails<PartnerDetails>(CONDITIONS_START[module])
  if (!draft || !profile) return null
  const { title, body } = PAGE[module]
  const preview = { ...termsOf({ name: profile.name, kind: profile.kind, details: { ...profile.details, ...draft } }) }
  return (
    <>
      <Head title={w(title)} body={w(body)} />
      <div className="pm-split">
        <div className="pm-column">
          <ConditionFields module={module} draft={draft} set={set} />
        </div>
        <aside className="sd-card pm-preview">
          <Terms terms={preview} type={profile.type} say={w} money={money} title={w('What travellers read')} />
        </aside>
      </div>
      <SaveBar {...bar} />
    </>
  )
}

/** The conditions themselves, on their page and in the first sign-in. */
export function ConditionFields({ module, draft, set }: { module: PartnerModule; draft: PartnerDetails; set: SetDetails }) {
  const w = useW()
  return (
    <BusinessPrices draft={draft} set={set}>
      {module === 'stay' && (
        <>
          <Part title="Arrival and departure">
            <div className="pm-grid">
              <Field label="Rooms are ready from" id="c-in"><Time id="c-in" value={draft.checkIn} onChange={(checkIn) => set({ checkIn })} /></Field>
              <Field label="Last arrival" id="c-until"><Time id="c-until" value={draft.checkInUntil} onChange={(checkInUntil) => set({ checkInUntil })} /></Field>
              <Field label="Rooms are free again by" id="c-out"><Time id="c-out" value={draft.checkOut} onChange={(checkOut) => set({ checkOut })} /></Field>
            </div>
          </Part>
          <Part title="Rules of the house">
            <Chips label="Travellers agree to" options={HOUSE_RULES} value={draft.rules} name={(one) => RULE[one].label} onChange={(rules) => set({ rules })} />
          </Part>
        </>
      )}
      {module === 'rental' && (
        <>
          <Part title="The driver">
            <div className="pm-grid">
              <Field label="Minimum age of the driver" id="c-age"><Num id="c-age" placeholder="21" value={draft.minAge} max={99} onChange={(minAge) => set({ minAge: minAge ?? 0 })} /></Field>
              <Field label="Years with a licence" id="c-years"><Num id="c-years" placeholder="2" value={draft.licenceYears} max={50} onChange={(licenceYears) => set({ licenceYears: licenceYears ?? 0 })} /></Field>
            </div>
          </Part>
          <Part title="Handing over the car">
            <CurrencyPick />
            <div className="pm-grid">
              <Field label="Open from" id="c-open"><Time id="c-open" value={draft.openFrom} onChange={(openFrom) => set({ openFrom })} /></Field>
              <Field label="Open until" id="c-close"><Time id="c-close" value={draft.openUntil} onChange={(openUntil) => set({ openUntil })} /></Field>
              <Field label="Delivery fee" hint="0 when it is free." id="c-delivery"><Num id="c-delivery" placeholder="0" money path="deliveryCents" value={draft.deliveryCents} onChange={(deliveryCents) => set({ deliveryCents: deliveryCents ?? 0 })} /></Field>
            </div>
            <Chips label="Where clients get the car" options={PICKUPS} value={draft.pickups} name={(one) => PICKUP[one]} onChange={(pickups) => set({ pickups })} />
            <Choice label="Fuel" options={FUEL_POLICIES} value={draft.fuelPolicy} name={(one) => FUEL_POLICY[one]} onChange={(fuelPolicy) => set({ fuelPolicy })} />
          </Part>
        </>
      )}
      {module === 'activity' && (
        <Part title="Included for everyone">
          <Yes label="We pick travellers up at their stay" on={draft.pickupIncluded === true} onChange={(pickupIncluded) => set({ pickupIncluded })} />
          <Yes label="Participants are insured" on={draft.insured === true} onChange={(insured) => set({ insured })} />
        </Part>
      )}
      <Part title="Documents">
        <Chips label="Travellers must bring" options={DOCUMENTS} value={draft.documents} name={(one) => DOCUMENT[one].label} onChange={(documents) => set({ documents })} />
      </Part>
      <Part title="Good to know">
        <Chips label="Languages you speak" options={SPOKEN} value={draft.languages} name={(one) => LANGUAGE[one]} onChange={(languages) => set({ languages })} />
        <div className="pm-grid">
          <Field label="Free cancellation, hours before" hint="0 when it is not refundable." id="c-cancel"><Num id="c-cancel" placeholder="48" value={draft.cancelHours} max={720} onChange={(cancelHours) => set({ cancelHours: cancelHours ?? 0 })} /></Field>
          {module === 'stay' && <CurrencyPick />}
          {module === 'stay' && <Field label="Tourist tax per person and night" hint="Paid at your place. 0 when there is none." id="c-tax"><Num id="c-tax" placeholder="2.50" money path="touristTaxCents" value={draft.touristTaxCents} onChange={(touristTaxCents) => set({ touristTaxCents: touristTaxCents ?? 0 })} /></Field>}
        </div>
        <Field label="Something to add" id="c-more"><textarea id="c-more" rows={3} maxLength={1000} className={P_INPUT} placeholder={w('Anything travellers should know before they book.')} value={draft.moreRules ?? ''} onChange={(event) => set({ moreRules: event.target.value })} /></Field>
      </Part>
    </BusinessPrices>
  )
}
