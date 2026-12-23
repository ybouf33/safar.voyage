'use client'

import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { moroccoToday } from '@/components/landing/planner/model'
import { useDates } from './parts'
import { covers, useMe, type Trip } from './store'
import { useW } from './words'

const DAY_MS = 86_400_000
export const indexOf = (trip: Trip, day: string) => Math.round((Date.parse(day) - Date.parse(trip.plan.startDate)) / DAY_MS)

/**
 * The trip and the day on screen; every map, calendar and chart of a page shares one. Until the
 * traveller picks: today while a trip runs, else the whole of the next trip (`day` is null).
 */
export function useAgenda() {
  const { upcoming } = useMe()
  const [pick, setPick] = useState<{ id: string; day: string | null } | null>(null)
  /** A day without a trip he pointed at in the calendar. */
  const [free, setFree] = useState<string | null>(null)
  const today = moroccoToday()
  const picked = pick && upcoming.find((one) => one.plan.id === pick.id)
  const trip = picked || upcoming[0] || null
  // The dates of a trip can change under a day picked before.
  const day = !trip ? null : picked ? (pick.day && covers(trip, pick.day) ? pick.day : null) : covers(trip, today) ? today : null
  return {
    trip,
    day,
    free,
    pickAll: () => trip && setPick({ id: trip.plan.id, day: null }),
    pickDay: (to: string) => {
      const there = trip && covers(trip, to) ? trip : upcoming.find((one) => covers(one, to))
      setFree(there ? null : to)
      if (there) setPick({ id: there.plan.id, day: to })
    },
    pickTrip: (id: string) => {
      const to = upcoming.find((one) => one.plan.id === id)
      setFree(null)
      if (to) setPick({ id, day: covers(to, today) ? today : null })
    },
  }
}
export type Agenda = ReturnType<typeof useAgenda>

export function TripPicker({ agenda }: { agenda: Agenda }) {
  const w = useW()
  const { upcoming, nameOf } = useMe()
  const { span } = useDates()
  if (upcoming.length < 2) return null
  return (
    <label className="sd-select">
      <span className="sr-only">{w('Which trip')}</span>
      <select value={agenda.trip?.plan.id ?? ''} onChange={(event) => agenda.pickTrip(event.target.value)}>
        {upcoming.map((one) => <option key={one.plan.id} value={one.plan.id}>{`${nameOf(one.plan)} · ${span(one)}`}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden="true" />
    </label>
  )
}
