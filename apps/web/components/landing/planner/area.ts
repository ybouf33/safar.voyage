import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { CityArea } from './city-areas'

const SOURCE = 'sf-area'
const LAYERS = ['sf-area-line', 'sf-area-glow', 'sf-area-fill']
const SUN = '#e56720'
const GENTLE = { duration: 700 }

export function clearArea(map: MlMap) {
  for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SOURCE)) map.removeSource(SOURCE)
}

/** The city's own edge, drawn under the labels so the streets keep their names. It lights up softly. */
export function drawArea(map: MlMap, area: CityArea, dark: boolean) {
  const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [[...area.ring, area.ring[0]!]] } }
  const under = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
  const source = map.getSource(SOURCE) as GeoJSONSource | undefined
  if (source) source.setData(data)
  else {
    const round = { 'line-cap': 'round' as const, 'line-join': 'round' as const }
    map.addSource(SOURCE, { type: 'geojson', data })
    map.addLayer({ id: 'sf-area-fill', type: 'fill', source: SOURCE, paint: { 'fill-color': SUN, 'fill-opacity': 0, 'fill-opacity-transition': GENTLE } }, under)
    map.addLayer({ id: 'sf-area-glow', type: 'line', source: SOURCE, layout: round, paint: { 'line-color': SUN, 'line-width': 12, 'line-blur': 10, 'line-opacity': 0, 'line-opacity-transition': GENTLE } }, under)
    map.addLayer({ id: 'sf-area-line', type: 'line', source: SOURCE, layout: round, paint: { 'line-color': SUN, 'line-width': 2.4, 'line-opacity': 0, 'line-opacity-transition': GENTLE } }, under)
  }
  // One frame later, so the first time fades in instead of appearing.
  requestAnimationFrame(() => {
    if (!map.getLayer('sf-area-fill')) return
    map.setPaintProperty('sf-area-fill', 'fill-opacity', dark ? 0.16 : 0.09)
    map.setPaintProperty('sf-area-glow', 'line-opacity', dark ? 0.6 : 0.38)
    map.setPaintProperty('sf-area-line', 'line-opacity', 0.9)
  })
}
