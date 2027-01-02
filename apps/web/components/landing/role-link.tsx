'use client'

import { useRouter } from 'next/navigation'
import type { MouseEvent, ReactNode } from 'react'
import type { Role, UserDto } from '@safar/shared'
import { homeFor, loginFor } from '@/components/dash/roles'
import { apiFetch, apiPath } from '@/lib/api'

/** Opens the dashboard when this role is already signed in, otherwise that role's login page. */
export function RoleLink({ role, className, children }: { role: Role; className?: string; children: ReactNode }) {
  const router = useRouter()

  async function open(event: MouseEvent) {
    // Let "open in a new tab" clicks through to the plain link.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    const me = await apiFetch<UserDto>(apiPath(`/auth/me?role=${role}`)).catch(() => null)
    router.push(me?.role === role ? homeFor(role) : loginFor(role))
  }

  return (
    <a href={loginFor(role)} onClick={open} className={className}>
      {children}
    </a>
  )
}
