'use client'

import { useState, type CSSProperties, type ReactNode } from 'react'
import {
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  Crown,
  Gem,
  Home,
  Info,
  Leaf,
  MapPin,
  PencilLine,
  PlaneLanding,
  Search,
  Sparkles,
  UsersRound,
  type LucideIcon,
} from 'lucide-react'
import { INTERESTS, LEVELS, PACES, addDaysIso, cleanServiceTitle, type Level, type Pace, type StayKind } from '@safar/shared'
import { cn } from '@/lib/utils'
import { placeName, placeTagline } from '../home/names'
import { INTEREST_INFO } from '../interests'
import { useLanguage } from '../language'
import { useSt } from '../start-i18n'
import { BUDGET_RANGE, MAX_NIGHTS, MAX_PEOPLE, type StepId } from './model'
import { CardRow, Opt, Problem, Segmented, Stepper, Tick } from './parts'
import { PhoneInput } from './phone'
import { focusSearch, PlaceSearch, useAirports } from './search'
import { useStage } from './stage'
import { usePlan } from './use-planner'
import { LandingTime, useDay, useNights, usePeople } from './when'

/* ---------- 1. Arrival ---------- */

function ArrivalStep() {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const { mode } = useStage()
  const airports = useAirports()
  const list = (
    <CardRow chosen={plan.draft.airport} label={st('Arrival airport')} className="pl-cards--airports">
      {airports.map((one, i) => (
        <Opt key={one.code} data-field={i === 0 && mode === 'sheet' ? 'airport' : undefined} on={one.code === plan.draft.airport} className="pl-airport" onPick={() => plan.pickAirport(one.code)}>
          <span className="pl-airport-text">
            <b className="pl-code">{one.code}</b>
            <strong>{placeName(one.city, locale)}</strong>
            <small dir="auto">{one.name}</small>
          </span>
          <Tick />
        </Opt>
      ))}
    </CardRow>
  )
  return (
    <>
      {mode === 'side' ? <PlaceSearch step="arrival">{list}</PlaceSearch> : list}
      <Problem>{plan.problemFor('airport') && st(plan.problemFor('airport')!)}</Problem>
    </>
  )
}

/* ---------- 2. City ---------- */

/** Landing far from the city is allowed; what it means is said before it can surprise anyone. */
function FarNote({ action }: { action?: boolean }) {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const airports = useAirports()
  if (!plan.far || !plan.airport || !plan.city) return null
  const near = airports[0]!
  return (
    <div className="pl-note" role="status">
      <PlaneLanding size={18} aria-hidden="true" />
      <p>
        {st('You land in {from}, about {km} km from {city}. The journey between the two is not in this plan.', {
          from: placeName(plan.airport.city, locale),
          km: plan.farKm,
          city: plan.cityName,
        })}
        {action && (
          <button type="button" onClick={() => plan.pickAirport(near.code)}>
            {st('Land in {city} instead', { city: placeName(near.city, locale) })}
          </button>
        )}
      </p>
    </div>
  )
}

function CityStep() {
  const plan = usePlan()
  const st = useSt()
  const { locale } = useLanguage()
  const { mode } = useStage()
  const cities = [...plan.destinations].sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
  const list = (
    <CardRow chosen={plan.draft.city} label={st('Destinations')} className="pl-cards--cities">
      {cities.map((one, i) => {
        const on = one.key === plan.city?.key
        return (
          <div key={one.key} className="pl-city" data-on={on || undefined} data-soon={one.comingSoon || undefined}>
            <button
              type="button"
              className="pl-city-pick"
              data-field={i === 0 ? 'city' : undefined}
              aria-pressed={on}
              aria-label={one.comingSoon ? `${placeName(one.name, locale)}, ${st('Coming soon')}` : placeName(one.name, locale)}
              onClick={() => plan.pickCity(one.key)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={one.image} alt="" style={{ objectPosition: one.focus }} draggable={false} />
              <span>
                <b>{placeName(one.name, locale)}</b>
                <small>{one.comingSoon ? st('Coming soon') : placeTagline(one.tagline, locale)}</small>
              </span>
              <Tick />
            </button>
            {on && one.description && (
              <button type="button" className="pl-round pl-city-about" aria-label={st('About {city}', { city: placeName(one.name, locale) })} onClick={() => plan.openLayer('city')}>
                <Info size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        )
      })}
    </CardRow>
  )
  return (
    <>
      {mode === 'side' ? <PlaceSearch step="city">{list}</PlaceSearch> : list}
      <Problem>{plan.problemFor('city') && st(plan.problemFor('city')!)}</Problem>
      <FarNote action />
    </>
  )
}

/* ---------- 3. Dates and travellers ---------- */

function DatesStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const { draft } = plan
  // The same city the hero names: the picked one, or the one open city before he picks.
  const city = plan.city ?? plan.destinations.find((one) => !one.comingSoon) ?? plan.destinations[0] ?? null
  const dateProblem = plan.problemFor('date')
  const clockProblem = plan.problemFor('clock')
  return (
    <>
      <button type="button" className="pl-date" data-field="date" aria-haspopup="dialog" aria-expanded={plan.layer === 'calendar'} data-bad={dateProblem ? true : undefined} onClick={() => plan.openLayer('calendar')}>
        <CalendarDays size={22} aria-hidden="true" />
        <span>
          <small>{st('Arrival day')}</small>
          <b>{draft.startDate ? day(draft.startDate, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : st('Choose a date')}</b>
        </span>
        {draft.startDate && (
          <em>
            <small>{nights(draft.nights)}</small>
            <span>
              <ArrowRight size={14} className="pl-flip" aria-hidden="true" /> {day(addDaysIso(draft.startDate, draft.nights), { day: 'numeric', month: 'short' })}
            </span>
          </em>
        )}
      </button>
      <Problem>{dateProblem && st(dateProblem)}</Problem>
      <LandingTime value={draft.clock} city={city} date={draft.startDate} onChange={(clock) => plan.set({ clock })} />
      <Problem>{clockProblem && st(clockProblem)}</Problem>
      <div className="pl-two">
        <Stepper label={st('Nights')} value={draft.nights} min={1} max={MAX_NIGHTS} onChange={(value) => plan.set({ nights: value })} />
        <Stepper label={st('Travellers')} value={draft.people} min={1} max={MAX_PEOPLE} onChange={(value) => plan.set({ people: value })} />
      </div>
    </>
  )
}

/* ---------- 4. Stay ---------- */

const KINDS: { value: StayKind | null; label: string; Icon: LucideIcon }[] = [
  { value: null, label: 'Best match', Icon: Sparkles },
  { value: 'riad', label: 'Riad', Icon: Home },
  { value: 'hotel', label: 'Hotel', Icon: Building2 },
  { value: 'villa', label: 'Villa', Icon: BedDouble },
]
const KIND_ICON: Record<StayKind, LucideIcon> = { riad: Home, hotel: Building2, villa: BedDouble }
const LEVEL_LABEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }

function StayStep() {
  const plan = usePlan()
  const st = useSt()
  const { mode } = useStage()
  const { draft } = plan
  const problem = plan.problemFor('stay')
  return (
    <>
      <Segmented
        label={st('Your stay')}
        value={draft.stayMode}
        options={[
          { value: 'recommend', label: st('Find one for me') },
          { value: 'booked', label: st('I already booked') },
        ]}
        onChange={(stayMode) => plan.set({ stayMode })}
      />
      {draft.stayMode === 'recommend' ? (
        <>
          <div className="pl-kinds" role="group" aria-label={st('What do you prefer?')}>
            {KINDS.map(({ value, label, Icon }) => {
              const none = value !== null && plan.services !== null && !plan.allStays.some((one) => one.stayKind === value)
              return (
                <Opt key={label} on={draft.stayKind === value} disabled={none} className="pl-kind" onPick={() => plan.pickKind(value)}>
                  <Icon size={19} aria-hidden="true" />
                  <span>{st(label)}</span>
                </Opt>
              )
            })}
          </div>
          {plan.services === null && <div className="pl-cards pl-cards--stays" aria-hidden="true">{[0, 1, 2].map((i) => <span key={i} className="pl-bone" />)}</div>}
          {plan.stays.length > 0 && (
            <CardRow chosen={draft.stayId} label={st('Stays you can pick yourself')} className="pl-cards--stays">
              {plan.stays.map((one) => {
                const Icon = one.stayKind ? KIND_ICON[one.stayKind] : BedDouble
                return (
                  <Opt key={one.id} on={draft.stayId === one.id} className="pl-stay" onPick={() => plan.pickStay(one.id)}>
                    <Icon size={19} aria-hidden="true" />
                    <strong dir="auto">{cleanServiceTitle(one.title)}</strong>
                    <span>
                      <b>{plan.money(one.priceCents)}</b> <small>{st('per night')}</small>
                      {one.level && <em>{st(LEVEL_LABEL[one.level])}</em>}
                    </span>
                    <Tick />
                  </Opt>
                )
              })}
            </CardRow>
          )}
          <p className="pl-hint">
            {plan.services !== null && plan.allStays.length === 0
              ? st('No stays are mapped in {city} yet. We confirm a riad or hotel with our local partner before you pay.', { city: plan.cityName })
              : plan.stay
                ? st('Your pick. Tap it again to leave the choice to us.')
                : st('We choose the one that fits your group and budget. Pick one only if you want to.')}
          </p>
        </>
      ) : (
        <>
          {mode === 'side' && <PlaceSearch step="stay" />}
          {draft.stayName ? (
            <div className="pl-booked">
              <BedDouble size={22} aria-hidden="true" />
              <span>
                <b dir="auto">{draft.stayName}</b>
                <small dir="auto">{draft.stayPlace?.address || st('We confirm the address with you on WhatsApp.')}</small>
              </span>
              <button type="button" onClick={focusSearch}>
                {st('Change')}
              </button>
            </div>
          ) : (
            mode === 'sheet' && (
              <button type="button" className="pl-date" data-field="stay" data-bad={problem ? true : undefined} onClick={focusSearch}>
                <Search size={22} aria-hidden="true" />
                <span>
                  <small>{st('Your booked stay')}</small>
                  <b>{st('Riad, hotel or address')}</b>
                </span>
              </button>
            )
          )}
          <Problem>{problem && st(problem)}</Problem>
          <p className="pl-hint">{plan.far ? st('We plan every day around it.') : st('We plan around it and take you there from the airport.')}</p>
        </>
      )}
    </>
  )
}

/* ---------- 5. Interests and pace ---------- */

const PACE_INFO: Record<Pace, { label: string; hint: string }> = {
  relaxed: { label: 'Relaxed', hint: '1 activity a day' },
  balanced: { label: 'Balanced', hint: 'Up to 2 a day' },
  full: { label: 'Full', hint: 'Up to 3 a day' },
}

function InterestsStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('interests')
  const toggle = (interest: (typeof INTERESTS)[number]) =>
    plan.set({ interests: draft.interests.includes(interest) ? draft.interests.filter((one) => one !== interest) : [...draft.interests, interest] })
  return (
    <>
      <div className="pl-loves" role="group" aria-label={st('Interests')}>
        {INTERESTS.map((interest, i) => {
          const { label, hint, Icon } = INTEREST_INFO[interest]
          const soon = plan.services !== null && !plan.covered.has(interest)
          const count = plan.activities.filter((one) => one.interests.includes(interest)).length
          return (
            <Opt
              key={interest}
              data-field={i === 0 ? 'interests' : undefined}
              on={draft.interests.includes(interest)}
              soon={soon}
              disabled={soon && !draft.interests.includes(interest)}
              className="pl-love"
              onPick={() => toggle(interest)}
            >
              <Icon size={21} aria-hidden="true" />
              <span>
                <strong>{st(label)}</strong>
                <small>{soon ? st('Coming soon') : st(hint)}</small>
              </span>
              {count > 0 && <em aria-hidden="true">{count}</em>}
            </Opt>
          )
        })}
      </div>
      <Problem>{problem && st(problem)}</Problem>
      {plan.interestsOptional && <p className="pl-hint">{st('Nothing we can plan in {city} is live yet, so this step is optional: nothing chosen here could be planned today. Continue and we will build the rest of your trip without it.', { city: plan.cityName })}</p>}
      <div className="pl-pace">
        <div className="pl-pace-head">
          <span className="pl-label">{st('Pace')}</span>
          <span className="pl-hint">{st(PACE_INFO[draft.pace].hint)}</span>
        </div>
        <Segmented label={st('Pace')} value={draft.pace} options={PACES.map((pace) => ({ value: pace, label: st(PACE_INFO[pace].label) }))} onChange={(pace) => plan.set({ pace })} />
      </div>
    </>
  )
}

/* ---------- 6. Comfort and budget ---------- */

const LEVEL_INFO: Record<Level, { hint: string; Icon: LucideIcon }> = {
  essential: { hint: 'Simple and clean, best prices', Icon: Leaf },
  comfort: { hint: 'Good hotels and riads, easy transfers', Icon: Gem },
  vip: { hint: 'Luxury stays, private guides and driver', Icon: Crown },
}

function LevelStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const problem = plan.problemFor('budget')
  const amount = Number(draft.budget) || 0
  const share = Math.min(1, Math.max(0, (amount - BUDGET_RANGE.min) / (BUDGET_RANGE.max - BUDGET_RANGE.min)))
  const over = draft.budgetMode === 'set' && plan.estimate > plan.budgetCents && plan.budgetCents > 0
  return (
    <>
      <div className="pl-levels" role="group" aria-label={st('Level of service')}>
        {LEVELS.map((level) => {
          const { hint, Icon } = LEVEL_INFO[level]
          const price = plan.estimates?.[level] ?? 0
          return (
            <Opt key={level} on={draft.level === level} className="pl-level" onPick={() => plan.set({ level })}>
              <Icon size={24} aria-hidden="true" />
              <span>
                <strong>{st(LEVEL_LABEL[level])}</strong>
                <small>{st(hint)}</small>
              </span>
              <em data-wait={plan.pricing || undefined}>{price > 0 ? plan.money(price) : plan.pricing ? '···' : ''}</em>
            </Opt>
          )
        })}
      </div>
      <Segmented
        label={st('Budget')}
        value={draft.budgetMode}
        options={[
          { value: 'auto', label: st('Calculate it for me') },
          { value: 'set', label: st('I have a budget') },
        ]}
        onChange={(budgetMode) => plan.set({ budgetMode })}
      />
      {draft.budgetMode === 'set' && (
        <div className="pl-budget">
          <label className="pl-budget-sum" dir="ltr">
            <span aria-hidden="true">€</span>
            <input
              data-field="budget"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={draft.budget}
              aria-label={st('Total budget (EUR)')}
              aria-invalid={problem ? true : undefined}
              style={{ width: `${Math.max(2, draft.budget.length)}ch` }}
              onFocus={(event) => event.target.select()}
              onChange={(event) => plan.set({ budget: event.target.value.replace(/\D/g, '') })}
            />
          </label>
          <input
            type="range"
            className="pl-range"
            min={BUDGET_RANGE.min}
            max={BUDGET_RANGE.max}
            step={BUDGET_RANGE.step}
            value={Math.min(BUDGET_RANGE.max, Math.max(BUDGET_RANGE.min, amount))}
            aria-label={st('Total budget (EUR)')}
            aria-valuetext={plan.money(plan.budgetCents)}
            style={{ '--t': share } as CSSProperties}
            onChange={(event) => plan.set({ budget: event.target.value })}
          />
          <Problem>{problem && st(problem)}</Problem>
        </div>
      )}
      <p className="pl-hint">
        {plan.services !== null && plan.activities.length === 0 && plan.allStays.length === 0
          ? st('We cannot price a level in {city} yet: there are no stays or activities here to price against. The estimate appears once there are.', { city: plan.cityName })
          : over
            ? st('A {level} trip usually costs {price}. We adapt the plan so it stays within your budget.', { level: st(LEVEL_LABEL[draft.level]), price: plan.money(plan.estimate) })
            : st('Our 15% service fee is included in what you see, and charged only if you approve the plan.')}
      </p>
    </>
  )
}

/* ---------- 7. Details ---------- */

function DetailsStep() {
  const plan = usePlan()
  const st = useSt()
  const { draft } = plan
  const field = (name: 'name' | 'email', label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => {
    const problem = plan.problemFor(name)
    return (
      <div className="pl-field">
        <label className="pl-label" htmlFor={`pl-${name}`}>
          {st(label)}
        </label>
        <input
          id={`pl-${name}`}
          data-field={name}
          className="pl-input"
          value={draft[name]}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `pl-${name}-problem` : undefined}
          onChange={(event) => plan.set({ [name]: event.target.value })}
          {...props}
        />
        <Problem id={`pl-${name}-problem`}>{problem && st(problem)}</Problem>
      </div>
    )
  }
  const phoneProblem = plan.problemFor('whatsapp')
  return (
    <>
      {field('name', 'Full name', { type: 'text', autoComplete: 'name', maxLength: 120 })}
      <div className="pl-field">
        <label className="pl-label" htmlFor="pl-whatsapp">
          {st('WhatsApp number')}
        </label>
        <PhoneInput
          value={draft.whatsapp}
          onChange={(whatsapp) => plan.set({ whatsapp })}
          open={plan.layer === 'countries'}
          onOpen={() => plan.openLayer('countries')}
          onClose={plan.closeLayer}
          invalid={Boolean(phoneProblem)}
          describedBy={phoneProblem ? 'pl-whatsapp-problem' : 'pl-whatsapp-why'}
        />
        <Problem id="pl-whatsapp-problem">{phoneProblem && st(phoneProblem)}</Problem>
      </div>
      {field('email', 'Email (optional)', { type: 'email', inputMode: 'email', autoComplete: 'email', dir: 'ltr', maxLength: 160 })}
      <p id="pl-whatsapp-why" className="pl-hint">
        {st('We send your trip link on WhatsApp. After that we only message you about this trip, and you can reply STOP any time.')}
      </p>
    </>
  )
}

/* ---------- 8. Review ---------- */

function ReviewStep() {
  const plan = usePlan()
  const st = useSt()
  const day = useDay()
  const nights = useNights()
  const people = usePeople()
  const { locale } = useLanguage()
  const { draft, airport } = plan
  const leave = draft.startDate ? addDaysIso(draft.startDate, draft.nights) : ''
  const row = (step: StepId, Icon: LucideIcon, label: string, change: string, main: ReactNode, sub?: ReactNode) => (
    <li>
      <Icon size={19} aria-hidden="true" />
      <span>
        <small>{st(label)}</small>
        <b dir="auto">{main}</b>
        {sub && <i dir="auto">{sub}</i>}
      </span>
      <button type="button" className="pl-round" aria-label={st(change)} onClick={() => plan.edit(step)}>
        <PencilLine size={17} aria-hidden="true" />
      </button>
    </li>
  )
  const kind = KINDS.find((one) => one.value === draft.stayKind)!
  const contact = [draft.whatsapp && `\u2066${draft.whatsapp}\u2069`, draft.email].filter(Boolean).join(' · ')
  return (
    <>
      <div className="pl-slip">
        <div className="pl-slip-top">
          <span>
            <small>{st('Arrival')}</small>
            <b className="pl-code">{airport?.code}</b>
            <i>
              {draft.startDate && day(draft.startDate, { day: 'numeric', month: 'short' })} · <bdi dir="ltr">{draft.clock}</bdi>
            </i>
          </span>
          <PlaneLanding size={26} className="pl-flip" aria-hidden="true" />
          <span>
            <small>{st('Destination')}</small>
            <b>{plan.cityName}</b>
            <i>{airport && placeName(airport.city, locale) !== plan.cityName ? placeName(airport.city, locale) : airport?.name}</i>
          </span>
          <button type="button" className="pl-round" aria-label={st('Change arrival')} onClick={() => plan.edit('arrival')}>
            <PencilLine size={17} aria-hidden="true" />
          </button>
        </div>
        <ul className="pl-slip-rows">
          {plan.destinations.filter((one) => !one.comingSoon).length > 1 && row('city', MapPin, 'City', 'Change city', plan.cityName)}
          {row('dates', CalendarDays, 'Dates', 'Change dates', draft.startDate && `${day(draft.startDate)} – ${day(leave)}`, `${nights(draft.nights)} · ${people(draft.people)}`)}
          {draft.stayMode === 'booked'
            ? row('stay', BedDouble, 'Your stay', 'Change stay', draft.stayName, st('Already booked by you'))
            : plan.stay
              ? row('stay', BedDouble, 'Your stay', 'Change stay', cleanServiceTitle(plan.stay.title), `${plan.money(plan.stay.priceCents)} ${st('per night')}`)
              : row('stay', kind.Icon, 'Your stay', 'Change stay', draft.stayKind ? st(kind.label) : st('We choose it for you'), st('We confirm your riad or hotel with our local partner before you pay.'))}
          {row(
            'interests',
            Sparkles,
            'Interests',
            'Change interests',
            draft.interests.length ? draft.interests.map((one) => st(INTEREST_INFO[one].label)).join(', ') : st('We choose activities for you'),
            `${st(PACE_INFO[draft.pace].label)} · ${st(PACE_INFO[draft.pace].hint)}`,
          )}
          {row('level', LEVEL_INFO[draft.level].Icon, 'Comfort & budget', 'Change budget', st(LEVEL_LABEL[draft.level]), draft.budgetMode === 'set' ? st('Budget of {amount}', { amount: plan.money(plan.budgetCents) }) : st('Calculated from your level'))}
          {(contact || plan.account) && row('details', UsersRound, 'We send it to', 'Change contact', draft.name, contact)}
        </ul>
        <div className="pl-slip-total">
          <span>
            <small>{st('Estimated total')}</small>
            <i>{st('Service fee 15%, charged only if you approve the plan.')}</i>
          </span>
          <b data-wait={plan.pricing || undefined}>{plan.total > 0 ? plan.money(plan.total) : '—'}</b>
        </div>
      </div>
      <FarNote />
      <p className="pl-hint pl-hint--check">
        <Check size={16} aria-hidden="true" />
        {st('Nothing to pay now. Each partner confirms their part on WhatsApp.')}
      </p>
    </>
  )
}

const VIEWS: Record<StepId, () => ReactNode> = {
  arrival: ArrivalStep,
  city: CityStep,
  dates: DatesStep,
  stay: StayStep,
  interests: InterestsStep,
  level: LevelStep,
  details: DetailsStep,
  review: ReviewStep,
}

export function StepView({ step }: { step: StepId }) {
  const View = VIEWS[step]
  return <View />
}

/** The city in a few lines, over the step it was opened from. */
export function CityAbout({ className }: { className?: string }) {
  const plan = usePlan()
  const st = useSt()
  const [broken, setBroken] = useState(false)
  const { locale } = useLanguage()
  if (!plan.city) return null
  const stays = plan.allStays.length
  return (
    <div className={cn('pl-about', className)}>
      {!broken && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={plan.city.image} alt="" style={{ objectPosition: plan.city.focus }} onError={() => setBroken(true)} />
      )}
      <p className="pl-about-tag">{placeTagline(plan.city.tagline, locale)}</p>
      <p dir="auto">{plan.city.description}</p>
      {plan.services !== null && (
        <p className="pl-about-count">
          {st('{activities} activities and {stays} stays ready to plan today.', { activities: plan.activities.length, stays })}
        </p>
      )}
    </div>
  )
}
