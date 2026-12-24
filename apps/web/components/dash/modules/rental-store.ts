'use client'

import { useCallback, useEffect, useState } from 'react'
import { rentalDays, type RentalDto, type ServiceDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { PARTNER_REFRESH_EVENT } from '../partner-kit'
import { usePro } from '../pro/store'
import { minutesBetween, moroccoStamp } from './fields'

/** The agency's book of rentals, renewed with the rest of the dashboard. Null until the first answer. */
export function useRentals(on = true) {
  const { rows } = usePro()
  const [rentals, setRentals] = useState<RentalDto[] | null>(null)
  const [failed, setFailed] = useState(false)
  const reload = useCallback(async () => {
    // Only an agency has this book.
    if (!on) return
    try {
      setRentals(await apiFetch<RentalDto[]>(apiPath('/partner/rentals')))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [on])
  // A booking he accepts becomes a rental, so the book follows the requests.
  useEffect(() => {
    void reload()
  }, [reload, rows])
  useEffect(() => {
    const now = () => void reload()
    window.addEventListener(PARTNER_REFRESH_EVENT, now)
    return () => window.removeEventListener(PARTNER_REFRESH_EVENT, now)
  }, [reload])
  return { rentals, failed, reload }
}

/** The clock of Morocco, renewed every minute: the time left until a car is back. */
export function useStamp() {
  const [now, setNow] = useState(moroccoStamp)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(moroccoStamp()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

export const isCar = (service: ServiceDto) => Boolean(service.details?.car)
export const carName = (service: ServiceDto | undefined) => {
  const car = service?.details?.car
  return car ? [car.make, car.model].filter(Boolean).join(' ') || service!.title : (service?.title ?? '—')
}
/** Where a rental stands now: minutes to the return, below zero when the car is late. */
export function clockOf(rental: RentalDto, now: string) {
  const whole = Math.max(1, minutesBetween(rental.startAt, rental.endAt))
  const left = minutesBetween(now, rental.endAt)
  return { left, late: left < 0, share: Math.min(1, Math.max(0, 1 - left / whole)), days: rentalDays(rental.startAt, rental.endAt) }
}
export const byReturn = (a: RentalDto, b: RentalDto) => a.endAt.localeCompare(b.endAt)
export const byStart = (a: RentalDto, b: RentalDto) => a.startAt.localeCompare(b.startAt)
