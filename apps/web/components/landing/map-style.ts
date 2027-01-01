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
 * The planner draws one fixed style in Waze's colours, served from this site, with its
 * tiles, sprite and fonts on OpenFreeMap.
 */
export const PLANNER_STYLE_URL = '/map/waze-light.json'
/** His dark counterpart, used when the device is in dark mode or the reader picks it. */
export const PLANNER_DARK_STYLE_URL = '/map/dark-waze.json'

/** What the map shows under our pins: the drawn map, real satellite photos, or the drawn map with its mountains. */
export const MAP_VIEWS = ['map', 'satellite', 'terrain'] as const
export type MapView = (typeof MAP_VIEWS)[number]
/** The sources a view adds. When one refuses us, the drawn map is still there. */
export const VIEW_SOURCES = ['photos', 'relief']

/** Photos under the names and the large roads of the night map, which are white with a dark edge. */
function onPhotos(style: StyleSpecification): StyleSpecification {
  const kept = style.layers.flatMap((layer): StyleSpecification['layers'] => {
    if (layer.type === 'symbol') return [layer]
    if (layer.type !== 'line') return []
    if (layer.id.startsWith('boundary')) return [{ ...layer, paint: { ...layer.paint, 'line-color': '#ffffff', 'line-opacity': 0.55 } }]
    // From near, the road itself is in the photo.
    if (['road_motorway', 'road_trunk_primary'].includes(layer.id)) return [{ ...layer, paint: { ...layer.paint, 'line-color': '#ffe3a3', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.7, 12, 0.45, 15, 0] } }]
    return []
  })
  return {
    ...style,
    sources: {
      ...style.sources,
      photos: {
        type: 'raster',
        tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
        tileSize: 256,
        // Closer than this there are no photos of most of Morocco: the last ones are enlarged.
        maxzoom: 18,
        attribution: 'Esri, Maxar, Earthstar Geographics, GIS User Community',
      },
    },
    layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#10161f' } }, { id: 'photos', type: 'raster', source: 'photos', paint: { 'raster-fade-duration': 200 } }, ...kept],
  }
}

/** Shaded mountains on the land, under the water, the roads and the names. */
function withRelief(style: StyleSpecification, dark: boolean): StyleSpecification {
  const at = Math.max(1, style.layers.findIndex((layer) => 'source-layer' in layer && ['water', 'waterway'].includes(layer['source-layer'] ?? '')))
  return {
    ...style,
    sources: {
      ...style.sources,
      relief: {
        type: 'raster-dem',
        encoding: 'terrarium',
        tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 14,
        attribution: 'Terrain: Mapzen, NASA, USGS',
      },
    },
    layers: [
      ...style.layers.slice(0, at),
      {
        id: 'relief',
        type: 'hillshade',
        source: 'relief',
        paint: {
          'hillshade-exaggeration': ['interpolate', ['linear'], ['zoom'], 4, 0.45, 10, 0.6, 15, 0.4],
          'hillshade-shadow-color': dark ? '#05080f' : '#5b5346',
          'hillshade-highlight-color': dark ? '#8c97b3' : '#ffffff',
          'hillshade-accent-color': dark ? '#0c111c' : '#8a7f6a',
        },
      },
      ...style.layers.slice(at),
    ],
  }
}

export async function resolvePlannerStyle(dark = false, view: MapView = 'map'): Promise<ResolvedStyle | null> {
  const night = dark || view === 'satellite'
  try {
    const response = await fetch(night ? PLANNER_DARK_STYLE_URL : PLANNER_STYLE_URL, { signal: AbortSignal.timeout(8000) })
    if (!response.ok) return null
    const style = (await response.json()) as StyleSpecification
    return { provider: 'openfreemap', style: view === 'satellite' ? onPhotos(style) : view === 'terrain' ? withRelief(style, night) : style }
  } catch {
    return null
  }
}
