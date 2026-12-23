import type { StyleSpecification } from 'maplibre-gl'
import { DEFAULT_MAP_SETTINGS, freeStyleUrl, maptilerStyleUrl, type MapSettings } from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'

export type MapProvider = MapSettings['provider']
export type ResolvedStyle = { provider: MapProvider; style: StyleSpecification }

export function loadMapSettings(): Promise<MapSettings> {
  return apiFetch<MapSettings>(apiPath('/catalog/map')).catch(() => DEFAULT_MAP_SETTINGS)
}

/** Tries one provider; null when it does not answer or refuses the key. */
export async function fetchStyle(settings: MapSettings, provider: MapProvider): Promise<ResolvedStyle | null> {
  if (provider === 'maptiler' && !settings.maptilerKey) return null
  const url =
    provider === 'maptiler'
      ? maptilerStyleUrl(settings.maptilerStyle, settings.maptilerKey)
      : freeStyleUrl(settings.freeStyle)
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!response.ok) return null
    return { provider, style: (await response.json()) as StyleSpecification }
  } catch {
    return null
  }
}

/** The admin's provider first, then the other one, so visitors always get a working map. */
export async function resolveMapStyle(settings: MapSettings, except?: MapProvider): Promise<ResolvedStyle | null> {
  const order: MapProvider[] = settings.provider === 'maptiler' ? ['maptiler', 'openfreemap'] : ['openfreemap', 'maptiler']
  for (const provider of order) {
    if (provider === except) continue
    const found = await fetchStyle(settings, provider)
    if (found) return found
  }
  return null
}

/**
 * The planner draws one fixed style: the owner's own, served from this site, with its
 * tiles, sprite and fonts on OpenFreeMap. Used exactly as delivered, not restyled.
 */
export const PLANNER_STYLE_URL = '/map/glovo-light.json'
/** His dark counterpart, used when the device is in dark mode or the reader picks it. */
export const PLANNER_DARK_STYLE_URL = '/map/dark-waze.json?v=6'

export async function resolvePlannerStyle(dark = false): Promise<ResolvedStyle | null> {
  try {
    const response = await fetch(dark ? PLANNER_DARK_STYLE_URL : PLANNER_STYLE_URL, { signal: AbortSignal.timeout(8000) })
    if (!response.ok) return null
    return { provider: 'openfreemap', style: (await response.json()) as StyleSpecification }
  } catch {
    return null
  }
}
