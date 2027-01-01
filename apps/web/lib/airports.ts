import { useEffect, useState } from 'react'
import { AIRPORTS, type Airport } from '@safar/shared'
import { apiFetch, apiPath } from './api'

let known: Airport[] | null = null
let asking: Promise<Airport[]> | null = null

/** Every airport of the admin, hidden ones included: a saved trip may still name one. Read once per visit. */
export function useKnownAirports(): Airport[] {
  const [list, setList] = useState(known ?? AIRPORTS)
  useEffect(() => {
    if (known) return
    let gone = false
    asking ??= apiFetch<Airport[]>(apiPath('/catalog/airports?all=1'))
    asking.then(
      (rows) => {
        if (rows.length > 0) known = rows
        if (!gone) setList(known ?? AIRPORTS)
      },
      () => {
        // The built-in list stands in; the next page that needs it asks again.
        asking = null
      },
    )
    return () => {
      gone = true
    }
  }, [])
  return list
}
