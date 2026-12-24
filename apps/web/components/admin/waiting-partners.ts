'use client'

import { useSyncExternalStore } from 'react'
import type { AdminPartner } from './types'

/** A business that registered or applied, and that no admin has approved yet. */
export const isWaiting = (partner: AdminPartner) => !partner.active && partner.details?.setup?.done === false

let waiting = 0
const listeners = new Set<() => void>()

/** Whoever loads the partners says how many wait, so the number in the menu is always the last one known. */
export function tellWaiting(partners: AdminPartner[]) {
  const next = partners.filter(isWaiting).length
  if (next === waiting) return
  waiting = next
  listeners.forEach((listener) => listener())
}

export const useWaitingPartners = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => waiting,
    () => 0,
  )
