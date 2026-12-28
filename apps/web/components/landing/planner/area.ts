import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl'
import type { CityArea } from './city-areas'
import type { LonLat } from './road'

const SOURCE = 'sf-area'
const LAYERS = ['sf-area-line', 'sf-area-fill']

export function clearArea(map: MlMap) {
  for (const id of LAYERS) if (map.getLayer(id)) map.removeLayer(id)
  if (map.getSource(SOURCE)) map.removeSource(SOURCE)
}

/** The middle of the outline, where its name stands. */
export function middleOfArea(ring: LonLat[]): LonLat {
  let lon = 0
  let lat = 0
  for (const [x, y] of ring) {
    lon += x
    lat += y
  }
  return [lon / ring.length, lat / ring.length]
}

/** The city's own edge, drawn under the labels so the streets keep their names. */
export function drawArea(map: MlMap, area: CityArea, dark: boolean) {
  const ink = dark ? '#ffffff' : '#0b1634'
  const data = { type: 'Feature' as const, properties: {}, geometry: { type: 'Polygon' as const, coordinates: [[...area.ring, area.ring[0]!]] } }
  const under = map.getStyle().layers.find((layer) => layer.type === 'symbol')?.id
  const source = map.getSource(SOURCE) as GeoJSONSource | undefined
  if (source) source.setData(data)
  else {
    map.addSource(SOURCE, { type: 'geojson', data })
    map.addLayer({ id: 'sf-area-fill', type: 'fill', source: SOURCE, paint: { 'fill-color': ink, 'fill-opacity': dark ? 0.1 : 0.06 } }, under)
    map.addLayer(
      { id: 'sf-area-line', type: 'line', source: SOURCE, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ink, 'line-width': 2, 'line-opacity': 0.62, 'line-dasharray': [2, 1.4] } },
      under,
    )
  }
  map.setPaintProperty('sf-area-fill', 'fill-color', ink)
  map.setPaintProperty('sf-area-fill', 'fill-opacity', dark ? 0.1 : 0.06)
  map.setPaintProperty('sf-area-line', 'line-color', ink)
}
