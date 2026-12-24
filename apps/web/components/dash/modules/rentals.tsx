'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, Ban, CalendarPlus, CarFront, Clock3, Gauge, KeyRound, MessageCircle, Pencil, Phone, Plus, RotateCcw, Undo2, X } from 'lucide-react'
import { addDaysIso, carDayCents, extraKmCents, rentalDays, type RentalDto, type RentalUpdate, type ServiceDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { useDash } from '../i18n'
import { Dots, Empty, Head, Pill, useDates, type Tone } from '../me/parts'
import { useW } from '../me/words'
import { IconTile, P_INPUT, PButton, PError, refreshPartnerChrome } from '../partner-kit'
import { ServicePhoto, Sheet, Tabs } from '../pro/parts'
import { usePro } from '../pro/store'
import { Field, moroccoStamp, Num, Yes } from './fields'
import { byReturn, byStart, carName, clockOf, isCar, useRentals, useStamp } from './rental-store'

type Task = { kind: 'new' } | { kind: 'out' | 'back' | 'edit'; rental: RentalDto }
type View = 'out' | 'booked' | 'back' | 'all'

/** "2 days 5 h", as precise as the time that is left asks for. */
export function useTimeLeft() {
  const { t, unit } = useDash()
  return (minutes: number) => {
    const size = Math.abs(Math.round(minutes))
    const days = Math.floor(size / 1440)
    const hours = Math.floor((size % 1440) / 60)
    if (days > 0) return hours ? `${unit('day', days)} ${hours} ${t('unit.hours')}` : unit('day', days)
    return hours > 0 ? `${hours} ${t('unit.hours')} ${size % 60 ? `${size % 60} ${t('unit.minutes')}` : ''}`.trim() : `${size} ${t('unit.minutes')}`
  }
}
export function useMoment() {
  const { show } = useDates()
  return (stamp: string) => `${show(stamp.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })} · ${stamp.slice(11)}`
}

/** A car that is out, with the time left until it is home. */
export function OutCard({ rental, car, now, onBack, actions }: { rental: RentalDto; car: ServiceDto | undefined; now: string; onBack: () => void; actions?: React.ReactNode }) {
  const w = useW()
  const left = useTimeLeft()
  const moment = useMoment()
  const clock = clockOf(rental, now)
  const tone: Tone = clock.late ? 'rose' : clock.left < 180 ? 'peach' : 'mint'
  return (
    <article className="sd-card pm-out" data-tone={tone}>
      <header>
        {car && <ServicePhoto service={car} mark={false} />}
        <span className="sd-two"><b>{carName(car)}</b><small dir="ltr">{car?.details?.car?.plate}</small></span>
        {actions}
      </header>
      <div className="pm-clock">
        <p><Clock3 size={16} aria-hidden="true" />{w(clock.late ? 'Late by' : 'Back in')}</p>
        <strong>{left(clock.left)}</strong>
        <div aria-hidden="true"><i style={{ inlineSize: `${Math.max(4, clock.share * 100)}%` }} /></div>
        <small>{moment(rental.endAt)}</small>
      </div>
      <Client rental={rental} />
      <PButton onClick={onBack}><RotateCcw size={17} aria-hidden="true" />{w('The car is back')}</PButton>
    </article>
  )
}

function Client({ rental }: { rental: RentalDto }) {
  const w = useW()
  const digits = rental.clientPhone?.replace(/\D/g, '')
  return (
    <div className="pm-client">
      <span className="sd-two"><b>{rental.clientName}</b><small dir="ltr">{rental.clientPhone}</small></span>
      {digits && (
        <>
          <a className="sd-icon" href={`tel:+${digits}`} aria-label={w('Call {name}', { name: rental.clientName })}><Phone size={18} aria-hidden="true" /></a>
          <a className="sd-icon" href={`https://wa.me/${digits}`} target="_blank" rel="noreferrer" aria-label={w('Write to {name} on WhatsApp', { name: rental.clientName })}><MessageCircle size={18} aria-hidden="true" /></a>
        </>
      )}
    </div>
  )
}

const STATE: Record<RentalDto['status'], [string, Tone]> = { booked: ['Booked', 'sky'], out: ['On the road', 'mint'], back: ['Returned', 'grey'], cancelled: ['Cancelled', 'rose'] }

/** /partner/rentals — which cars are out, which leave next, who has them and when they are back. */
export function PartnerRentals() {
  const w = useW()
  const { t, money, unit } = useDash()
  const router = useRouter()
  const params = useSearchParams()
  const { services, say } = usePro()
  const { rentals, failed, reload } = useRentals()
  const now = useStamp()
  const moment = useMoment()
  const [view, setView] = useState<View>('out')
  const [task, setTask] = useState<Task | null>(params.get('new') === '1' ? { kind: 'new' } : null)
  const cars = (services ?? []).filter(isCar)
  const carOf = (rental: RentalDto) => (services ?? []).find((one) => one.id === rental.serviceId)
  const all = rentals ?? []
  const lists: Record<View, RentalDto[]> = {
    out: all.filter((one) => one.status === 'out').sort(byReturn),
    booked: all.filter((one) => one.status === 'booked').sort(byStart),
    back: all.filter((one) => one.status === 'back'),
    all,
  }
  // The start page leads here with ?back=<id> to take one car back.
  const returning = params.get('back')
  useEffect(() => {
    const rental = returning && rentals?.find((one) => one.id === returning && one.status === 'out')
    if (rental) setTask({ kind: 'back', rental })
  }, [returning, rentals])
  const close = () => {
    setTask(null)
    if (params.get('new') || returning) router.replace('/partner/rentals', { scroll: false })
  }
  const change = async (rental: RentalDto, body: RentalUpdate, done: string) => {
    try {
      await apiFetch(apiPath(`/partner/rentals/${rental.id}`), { method: 'PATCH', body: JSON.stringify(body) })
      say(w(done))
      await reload()
    } catch (caught) {
      say(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'), { bad: true })
    }
  }
  const dots = (rental: RentalDto) => (
    <Dots
      label={w('Actions for {title}', { title: rental.clientName })}
      actions={[
        (rental.status === 'booked' || rental.status === 'out') && { label: w('Change the rental'), Icon: Pencil, run: () => setTask({ kind: 'edit', rental }) },
        rental.status === 'out' && { label: w('Not handed over after all'), Icon: Undo2, run: () => void change(rental, { status: 'booked' }, 'Saved') },
        rental.status === 'booked' && { label: w('Cancel the rental'), Icon: Ban, bad: true, run: () => window.confirm(w('Cancel this rental?')) && void change(rental, { status: 'cancelled' }, 'Rental cancelled') },
      ]}
    />
  )
  const add = <button type="button" className="sd-main" onClick={() => setTask({ kind: 'new' })}><span>{w('New rental')}</span><i><Plus size={18} aria-hidden="true" /></i></button>

  return (
    <>
      <Head title={w('Rentals')} body={w('Who has which car, and when it comes home.')}>{cars.length > 0 && add}</Head>
      {services === null || (rentals === null && !failed) ? (
        <div className="sd-wait" aria-hidden="true"><span /><span /><span /></div>
      ) : rentals === null ? (
        <PError message={t('common.errorTitle')} hint={t('common.connectionError')} action={<PButton variant="secondary" onClick={() => void reload()}>{t('common.retry')}</PButton>} />
      ) : cars.length === 0 ? (
        <Empty Icon={CarFront} title={w('Add your first car')} body={w('Travellers can rent it as soon as it is in your catalogue.')} action={<Link href="/partner/services?new=1" className="sd-main">{w('Add a car')}</Link>} />
      ) : (
        <>
          <FleetBoard cars={cars} rentals={all} now={now} onOpen={(rental) => setTask({ kind: rental.status === 'out' ? 'back' : 'out', rental })} />
          <Tabs
            label={w('Rentals')}
            value={view}
            onPick={setView}
            options={[
              { id: 'out' as const, label: w('On the road'), count: lists.out.length },
              { id: 'booked' as const, label: w('To hand over'), count: lists.booked.length },
              { id: 'back' as const, label: w('Returned'), count: lists.back.length },
              { id: 'all' as const, label: t('inbox.filter.all'), count: all.length },
            ]}
          />
          {lists[view].length === 0 ? (
            <Empty Icon={KeyRound} title={w(view === 'out' ? 'Every car is home' : view === 'booked' ? 'No car to hand over' : 'No rental yet')} body={w('Rentals from Safar trips and from your own counter appear here.')} />
          ) : view === 'out' ? (
            <div className="pm-outs">{lists.out.map((rental) => <OutCard key={rental.id} rental={rental} car={carOf(rental)} now={now} onBack={() => setTask({ kind: 'back', rental })} actions={dots(rental)} />)}</div>
          ) : (
            <ul className="pm-rows">
              {lists[view].map((rental) => {
                const car = carOf(rental)
                const [text, tone] = STATE[rental.status]
                const due = rental.status === 'booked' && rental.startAt <= now
                return (
                  <li key={rental.id} className="sd-card">
                    {car && <ServicePhoto service={car} mark={false} />}
                    <span className="sd-two"><b>{carName(car)}</b><small dir="ltr">{car?.details?.car?.plate}</small></span>
                    <span className="sd-two pm-when"><b>{moment(rental.startAt)}</b><small>{moment(rental.endAt)} · {unit('day', rentalDays(rental.startAt, rental.endAt))}</small></span>
                    <Client rental={rental} />
                    <span className="pm-sum"><b><bdi>{money(rental.totalCents)}</bdi></b><Pill tone={due ? 'peach' : tone}>{w(due ? 'Waiting for the keys' : text)}</Pill></span>
                    <span className="pm-acts">
                      {rental.status === 'booked' && <PButton variant="secondary" onClick={() => setTask({ kind: 'out', rental })}><KeyRound size={16} aria-hidden="true" />{w('Hand over')}</PButton>}
                      {rental.status === 'out' && <PButton variant="secondary" onClick={() => setTask({ kind: 'back', rental })}><RotateCcw size={16} aria-hidden="true" />{w('The car is back')}</PButton>}
                      {rental.status !== 'back' && rental.status !== 'cancelled' && dots(rental)}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
      {task && <RentalSheet key={task.kind === 'new' ? 'new' : `${task.kind}${task.rental.id}`} task={task} cars={cars} onClose={close} onSaved={() => { close(); void reload(); refreshPartnerChrome() }} />}
    </>
  )
}

const DAYS = 14
/** Two weeks of the whole fleet on one board: a bar for every rental, room between them for the next. */
function FleetBoard({ cars, rentals, now, onOpen }: { cars: ServiceDto[]; rentals: RentalDto[]; now: string; onOpen: (rental: RentalDto) => void }) {
  const w = useW()
  const { show } = useDates()
  const today = now.slice(0, 10)
  const days = Array.from({ length: DAYS }, (_, index) => addDaysIso(today, index))
  const end = addDaysIso(today, DAYS)
  const live = rentals.filter((one) => (one.status === 'booked' || one.status === 'out') && one.startAt.slice(0, 10) < end && (one.status === 'out' || one.endAt.slice(0, 10) >= today))
  const at = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000)
  return (
    <section className="sd-card pm-board" aria-label={w('The next two weeks of your cars')}>
      <div style={{ '--days': DAYS } as React.CSSProperties}>
        <div className="pm-board-days" aria-hidden="true"><span />{days.map((day) => <span key={day} data-now={day === today || undefined}><small>{show(day, { weekday: 'short' })}</small>{Number(day.slice(8))}</span>)}</div>
        {cars.map((car) => (
          <div key={car.id} className="pm-board-row">
            <span className="sd-two"><b>{carName(car)}</b><small dir="ltr">{car.details?.car?.plate}</small></span>
            {live.filter((one) => one.serviceId === car.id).map((one) => {
              const from = Math.max(0, at(one.startAt.slice(0, 10)))
              // A late car keeps its bar until today: it is still not home.
              const to = Math.min(DAYS - 1, Math.max(from, at(one.endAt.slice(0, 10))))
              return (
                <button key={one.id} type="button" data-out={one.status === 'out' || undefined} data-late={(one.status === 'out' && one.endAt < now) || undefined} style={{ gridColumn: `${from + 2} / ${to + 3}` }} title={`${one.clientName} · ${one.startAt.slice(11)} – ${one.endAt.slice(11)}`} onClick={() => onOpen(one)}>
                  {one.clientName}
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
}

/** The tank in eighths, as on the dashboard of a car. */
function Tank({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number) => void }) {
  const w = useW()
  return (
    <div className="pro-field">
      <p>{w(label)}</p>
      <div className="pm-tank" role="group" aria-label={w(label)}>
        {Array.from({ length: 8 }, (_, index) => index + 1).map((part) => (
          <button key={part} type="button" aria-pressed={value !== null && part <= value} aria-label={`${part}/8`} onClick={() => onChange(part === value ? part - 1 : part)} />
        ))}
        <b dir="ltr">{value === null ? '–' : `${value}/8`}</b>
      </div>
    </div>
  )
}

/** One sheet for the life of a rental: a client at the counter, the keys, a change of dates, the return. */
function RentalSheet({ task, cars, onClose, onSaved }: { task: Task; cars: ServiceDto[]; onClose: () => void; onSaved: () => void }) {
  const w = useW()
  const { t, money, unit } = useDash()
  const { say } = usePro()
  const old = task.kind === 'new' ? null : task.rental
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [carId, setCarId] = useState(old?.serviceId ?? cars[0]?.id ?? '')
  const [client, setClient] = useState({ name: old?.clientName ?? '', phone: old?.clientPhone ?? '', licence: old?.licenceNo ?? '' })
  const [startAt, setStartAt] = useState(old?.startAt ?? moroccoStamp())
  const [endAt, setEndAt] = useState(old?.endAt ?? `${addDaysIso(moroccoStamp().slice(0, 10), 3)}T${moroccoStamp().slice(11)}`)
  const [total, setTotal] = useState<number | undefined>(old?.totalCents)
  const [deposit, setDeposit] = useState<number | undefined>(old?.depositCents)
  const [km, setKm] = useState<number | undefined>(task.kind === 'back' ? undefined : (old?.kmOut ?? undefined))
  const [fuel, setFuel] = useState<number | null>(task.kind === 'back' ? (old?.fuelBack ?? null) : (old?.fuelOut ?? 8))
  const [paidBack, setPaidBack] = useState(old?.depositBack ?? true)
  const [note, setNote] = useState(old?.note ?? '')

  const car = cars.find((one) => one.id === carId)
  const valid = startAt.length === 16 && endAt.length === 16 && endAt > startAt
  const days = valid ? rentalDays(startAt, endAt) : 0
  const usual = car && days > 0 ? carDayCents(car, days) * days : undefined
  const extra = old && task.kind === 'back' && km !== undefined ? extraKmCents(car?.details?.car, { ...old, kmBack: km }) : 0
  const title = task.kind === 'new' ? 'New rental' : task.kind === 'out' ? 'Hand over the car' : task.kind === 'back' ? 'The car is back' : 'Change the rental'

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (task.kind !== 'back' && (client.name.trim().length < 2 || !valid)) return setError(w(valid ? 'Write the name of the client.' : 'The return must be after the departure.'))
    const who = { clientName: client.name.trim(), clientPhone: client.phone.trim() || null, licenceNo: client.licence.trim() || null }
    const sums = { totalCents: total ?? usual ?? 0, depositCents: deposit ?? car?.details?.car?.depositCents ?? 0 }
    setBusy(true)
    try {
      if (task.kind === 'new') await apiFetch(apiPath('/partner/rentals'), { method: 'POST', body: JSON.stringify({ serviceId: carId, ...who, startAt, endAt, ...sums, note: note.trim() || null }) })
      else {
        const body: RentalUpdate =
          task.kind === 'out'
            ? { status: 'out', ...who, ...sums, kmOut: km, fuelOut: fuel ?? undefined, note: note.trim() || null }
            : task.kind === 'back'
              ? { status: 'back', kmBack: km, fuelBack: fuel ?? undefined, depositBack: paidBack, totalCents: task.rental.totalCents + extra, note: note.trim() || null }
              : { ...who, ...sums, startAt, endAt, note: note.trim() || null }
        await apiFetch(apiPath(`/partner/rentals/${task.rental.id}`), { method: 'PATCH', body: JSON.stringify(body) })
      }
      say(w(task.kind === 'new' ? 'Rental added' : task.kind === 'out' ? 'Have a good trip! The car is on the road.' : task.kind === 'back' ? 'The car is home and can be rented again' : 'Saved'))
      onSaved()
    } catch (caught) {
      setError(caught instanceof Error && !(caught instanceof TypeError) ? w(caught.message) : t('common.connectionError'))
      setBusy(false)
    }
  }

  return (
    <Sheet label={w(title)} locked={busy} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <header>
          <IconTile Icon={task.kind === 'back' ? RotateCcw : task.kind === 'new' ? CalendarPlus : KeyRound} tone="ride" />
          <h2>{w(title)}</h2>
          <button type="button" className="sd-icon" disabled={busy} aria-label={t('common.close')} onClick={onClose}><X size={20} aria-hidden="true" /></button>
        </header>
        <div className="pro-form">
          {error && <PError message={error} />}
          {task.kind === 'new' ? (
            <Field label="Car" id="r-car">
              <select id="r-car" className={P_INPUT} value={carId} onChange={(event) => setCarId(event.target.value)}>
                {cars.map((one) => <option key={one.id} value={one.id}>{[carName(one), one.details?.car?.plate].filter(Boolean).join(' · ')}</option>)}
              </select>
            </Field>
          ) : (
            car && <div className="pm-client"><span className="sd-two"><b>{carName(car)}</b><small dir="ltr">{car.details?.car?.plate}</small></span></div>
          )}
          {task.kind !== 'back' && (
            <>
              <Field label="Client" id="r-name"><input id="r-name" className={P_INPUT} placeholder={w('First and last name')} maxLength={120} autoComplete="off" value={client.name} onChange={(event) => setClient({ ...client, name: event.target.value })} /></Field>
              <div className="pm-grid">
                <Field label="Phone or WhatsApp" id="r-phone"><input id="r-phone" type="tel" dir="ltr" className={P_INPUT} placeholder="+212 6 12 34 56 78" maxLength={60} autoComplete="off" value={client.phone} onChange={(event) => setClient({ ...client, phone: event.target.value })} /></Field>
                <Field label="Driving licence number" id="r-licence"><input id="r-licence" className={P_INPUT} placeholder="12AB34567" maxLength={60} autoComplete="off" value={client.licence} onChange={(event) => setClient({ ...client, licence: event.target.value })} /></Field>
              </div>
            </>
          )}
          {(task.kind === 'new' || task.kind === 'edit') && (
            <div className="pm-grid">
              <Field label="Leaves on" id="r-start"><input id="r-start" type="datetime-local" className={P_INPUT} value={startAt} onChange={(event) => setStartAt(event.target.value.slice(0, 16))} /></Field>
              <Field label="Comes back on" id="r-end"><input id="r-end" type="datetime-local" className={P_INPUT} min={startAt} value={endAt} onChange={(event) => setEndAt(event.target.value.slice(0, 16))} /></Field>
            </div>
          )}
          {task.kind !== 'back' && (
            <>
              <div className="pm-grid">
                <Field label="Total price" id="r-total"><Num id="r-total" placeholder="120" money value={total ?? usual} onChange={setTotal} /></Field>
                <Field label="Deposit" id="r-deposit"><Num id="r-deposit" placeholder="300" money value={deposit ?? car?.details?.car?.depositCents} onChange={setDeposit} /></Field>
              </div>
              {usual !== undefined && <p className="pm-hint"><ArrowRight size={15} className="rtl:rotate-180" aria-hidden="true" />{w('{days} at the usual price: {price}', { days: unit('day', days), price: money(usual) })}</p>}
            </>
          )}
          {(task.kind === 'out' || task.kind === 'back') && (
            <>
              <Field label={task.kind === 'out' ? 'Kilometres at the departure' : 'Kilometres at the return'} id="r-km"><Num id="r-km" placeholder="45200" end="km" max={9_999_999} value={km} onChange={setKm} /></Field>
              <Tank label="Fuel in the tank" value={fuel} onChange={setFuel} />
            </>
          )}
          {task.kind === 'back' && old && (
            <>
              <dl className="pm-lines">
                {old.kmOut !== null && km !== undefined && km >= old.kmOut && <div><dt><Gauge size={16} aria-hidden="true" />{w('Driven')}</dt><dd dir="ltr">{km - old.kmOut} km</dd></div>}
                {extra > 0 && <div><dt>{w('Kilometres over the allowance')}</dt><dd><bdi>{money(extra)}</bdi></dd></div>}
                {old.fuelOut !== null && fuel !== null && fuel < old.fuelOut && <div><dt>{w('Fuel missing')}</dt><dd dir="ltr">{old.fuelOut - fuel}/8</dd></div>}
                <div><dt>{w('Total of the rental')}</dt><dd><bdi>{money(old.totalCents + extra)}</bdi></dd></div>
              </dl>
              {old.depositCents > 0 && <Yes label="Deposit given back" on={paidBack} onChange={setPaidBack} />}
            </>
          )}
          <Field label="Note" hint={task.kind === 'back' ? 'Damage, cleaning, anything to remember.' : undefined} id="r-note"><textarea id="r-note" rows={2} maxLength={1000} className={P_INPUT} placeholder={w('A scratch, a child seat, the hour of the flight…')} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        </div>
        <footer>
          <PButton variant="ghost" disabled={busy} onClick={onClose}>{t('common.cancel')}</PButton>
          <PButton type="submit" disabled={busy || (task.kind === 'new' && !car)}>{busy ? w('Saving…') : w(task.kind === 'new' ? 'Add the rental' : task.kind === 'out' ? 'Give the keys' : task.kind === 'back' ? 'Close the rental' : 'Save')}</PButton>
        </footer>
      </form>
    </Sheet>
  )
}
