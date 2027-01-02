'use client'

import { useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import type { Role, UserDto } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { safeNextFor } from '@/components/dash/roles'

/**
 * A user signed in for THIS role who opens its login page goes straight to
 * that dashboard: the session stays open until he signs out himself.
 * Sessions are separate per role, so a traveller session never sends the
 * partner login page to the traveller dashboard, or the other way round.
 */
export function useAlreadySignedIn(role: Role) {
  const router = useRouter()
  const params = useSearchParams()
  const next = params.get('next')
  useEffect(() => {
    let gone = false
    apiFetch<UserDto>(apiPath(`/auth/me?role=${role}`))
      .then((me) => {
        if (!gone && me.role === role) router.replace(safeNextFor(next, me.role))
      })
      .catch(() => undefined)
    return () => {
      gone = true
    }
  }, [next, role, router])
}
