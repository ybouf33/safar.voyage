'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { savePref } from '@/lib/prefs'

export type AdminTheme = 'dark' | 'light'

/** Same key as the pre-paint script in app/layout.tsx. */
export const ADMIN_THEME_KEY = 'safar-admin-theme'

type AdminThemeValue = {
  theme: AdminTheme
  setTheme: (next: AdminTheme) => void
  toggleTheme: () => void
}

const AdminThemeContext = createContext<AdminThemeValue | null>(null)

function readTheme(): AdminTheme {
  return document.documentElement.dataset.adminTheme === 'light' ? 'light' : 'dark'
}

const serverTheme = (): AdminTheme => 'dark'

function applyTheme(next: AdminTheme) {
  try {
    savePref(ADMIN_THEME_KEY, next)
  } catch {
    // Storage can be blocked; the theme still applies for this page view.
  }
}

/** Dark is the reference look; the choice is remembered in localStorage across admin pages. */
export function AdminThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<AdminTheme>('dark')
  const touched = useRef(false)
  const current = useRef<AdminTheme>('dark')

  const commit = useCallback((next: AdminTheme) => {
    current.current = next
    touched.current = true
    // Cross-fade every colour for the switch, then drop the class so normal transitions apply.
    const root = document.documentElement
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      root.classList.add('admin-theme-anim')
      window.setTimeout(() => root.classList.remove('admin-theme-anim'), 400)
    }
    setThemeState(next)
    root.dataset.adminTheme = next
  }, [])

  // React does not own the data-admin-theme attribute (the pre-paint script does), so it stays
  // untouched during hydration. After the first commit this switches to the stored/visible theme
  // and from then on the provider keeps the attribute in sync with its state.
  useEffect(() => {
    const next: AdminTheme = readTheme()
    current.current = next
    setThemeState(next)
  }, [])

  useEffect(() => {
    if (touched.current) document.documentElement.dataset.adminTheme = theme
  }, [theme])

  // Another tab changed the preference: follow it.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== ADMIN_THEME_KEY) return
      const next: AdminTheme = event.newValue === 'light' ? 'light' : 'dark'
      current.current = next
      setThemeState(next)
      document.documentElement.dataset.adminTheme = next
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const setTheme = useCallback((next: AdminTheme) => {
    applyTheme(next)
    commit(next)
  }, [commit])
  const toggleTheme = useCallback(() => {
    const next: AdminTheme = (touched.current ? current.current : readTheme()) === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    commit(next)
  }, [commit])

  const value = useMemo<AdminThemeValue>(() => ({ theme, setTheme, toggleTheme }), [theme, setTheme, toggleTheme])

  return <AdminThemeContext.Provider value={value}>{children}</AdminThemeContext.Provider>
}

export function useAdminTheme(): AdminThemeValue {
  const value = useContext(AdminThemeContext)
  if (!value) throw new Error('useAdminTheme must be used inside AdminThemeProvider')
  return value
}
