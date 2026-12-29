import type { ExpressionSpecification, FilterSpecification, Map as MlMap } from 'maplibre-gl'

/**
 * The names of the places on our maps: banks, shops and markets, stations, pharmacies, hotels… each
 * with a small round sign in the colour of its kind. They come from OpenStreetMap, in the tiles the
 * map already loads. The more important a place, the earlier it shows while zooming in, and all of
 * them stay under our own pins and give way to them.
 */
type Sign = { /** On the pale map, and on the night one. */ ink: [string, string]; /** Drawn in a 24 x 24 box. */ path: string; kinds: string[] }
const SIGNS: Record<string, Sign> = {
  bank: { ink: ['#4a5fc1', '#a9b8ff'], path: 'M3 21h18M6 17v-7M10 17v-7M14 17v-7M18 17v-7M12 3l8 4.5H4z', kinds: ['bank', 'atm', 'bureau_de_change', 'money_transfer'] },
  market: { ink: ['#2f6fdb', '#9dc3ff'], path: 'M2 4h3l2.6 11.4a2 2 0 0 0 2 1.6h7.8a2 2 0 0 0 2-1.6L21 8H6M9.5 21h.01M17.5 21h.01', kinds: ['grocery', 'supermarket', 'marketplace', 'convenience', 'greengrocer', 'butcher', 'alcohol_shop'] },
  shop: { ink: ['#2f6fdb', '#9dc3ff'], path: 'M6 2.5 3.5 6v13.5a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2V6L18 2.5zM3.5 6.5h17M16 10.5a4 4 0 0 1-8 0', kinds: ['shop', 'clothing_store', 'mall', 'department_store', 'gift', 'jewelry', 'books', 'electronics', 'mobile_phone', 'furniture', 'hairdresser', 'laundry', 'music'] },
  food: { ink: ['#c4570c', '#ffbd8a'], path: 'M4 3v6a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2V3M7 3v18M19 15V3a5 5 0 0 0-4 5v5a2 2 0 0 0 2 2zM19 15v6', kinds: ['restaurant', 'fast_food', 'food_court'] },
  cafe: { ink: ['#c4570c', '#ffbd8a'], path: 'M17 9h1a3.5 3.5 0 0 1 0 7h-1M4 9h13v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM8 3v2.5M13 3v2.5', kinds: ['cafe', 'bakery', 'ice_cream', 'bar', 'beer', 'pub'] },
  health: { ink: ['#cf2f3f', '#ffa3ab'], path: 'M12 4v16M4 12h16', kinds: ['hospital', 'pharmacy', 'clinic', 'doctors', 'dentist', 'veterinary'] },
  station: { ink: ['#1666c9', '#8fc2ff'], path: 'M7 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM5 11h14M8.5 17 6 21M15.5 17l2.5 4M9 14h.01M15 14h.01', kinds: ['railway', 'aerialway', 'ferry_terminal', 'harbor'] },
  bus: { ink: ['#1666c9', '#8fc2ff'], path: 'M6 4h12a2 2 0 0 1 2 2v11H4V6a2 2 0 0 1 2-2zM4 11h16M7.5 17v3M16.5 17v3M8 14h.01M16 14h.01', kinds: ['bus', 'taxi'] },
  fuel: { ink: ['#55607a', '#c3cbe2'], path: 'M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 13h1.5a1.5 1.5 0 0 1 1.5 1.5V17a1.75 1.75 0 0 0 3.5 0V9L17.5 6', kinds: ['fuel', 'charging_station'] },
  car: { ink: ['#55607a', '#c3cbe2'], path: 'M4 17v-5l2.5-6h11L20 12v5zM4 12h16M7 17v2.5M17 17v2.5M7.5 14.5h.01M16.5 14.5h.01', kinds: ['car', 'car_rental', 'car_repair', 'parking'] },
  hotel: { ink: ['#c0357c', '#ff9dcb'], path: 'M3 5v15M3 9h15a3 3 0 0 1 3 3v8M3 17h18M7.5 9v8', kinds: ['lodging', 'hotel', 'guest_house', 'hostel', 'campsite'] },
  mosque: { ink: ['#55607a', '#c3cbe2'], path: 'M5 21v-9h14v9zM12 4.5c3.5 2 5 4 5 7.5H7c0-3.5 1.5-5.5 5-7.5zM12 2.5v2M10 21v-3.5a2 2 0 0 1 4 0V21', kinds: ['place_of_worship'] },
  school: { ink: ['#55607a', '#c3cbe2'], path: 'M22 9.5 12 5 2 9.5 12 14zM6 11.5V16c3 2.7 9 2.7 12 0v-4.5M22 9.5V15', kinds: ['school', 'college', 'university', 'kindergarten', 'library'] },
  sight: { ink: ['#00796f', '#7fe0d4'], path: 'M12 3l2.7 5.7 6.100.8-4.5 4.300 1.100 6.200L12 17l-5.400 3 1.100-6.200L3.200 9.5l6.100-.8z', kinds: ['attraction', 'museum', 'art_gallery', 'castle', 'monument', 'ruins', 'theatre', 'cinema', 'viewpoint', 'information', 'stadium', 'swimming', 'golf', 'sports_centre'] },
  park: { ink: ['#23803c', '#93dfa5'], path: 'M12 21v-5M12 3 6 11h3l-4 5h14l-4-5h3z', kinds: ['park', 'garden', 'zoo'] },
  civic: { ink: ['#55607a', '#c3cbe2'], path: 'M12 3l7.5 2.5V12c0 4.5-3 7.300-7.5 9-4.5-1.7-7.5-4.5-7.5-9V5.5z', kinds: ['town_hall', 'police', 'post', 'embassy', 'courthouse', 'fire_station', 'community_centre'] },
  // An office, a travel agency, a workshop: named, with a plain dot.
  other: { ink: ['#55607a', '#c3cbe2'], path: '', kinds: ['office', 'travel_agency', 'estate_agent', 'insurance', 'company', 'commercial'] },
}
const NAMES = Object.entries(SIGNS)
/** Street furniture: in the same tiles, but nobody looks for it on a map. */
const FURNITURE = ['bollard', 'gate', 'lift_gate', 'cycle_barrier', 'stile', 'sally_port', 'toll_booth', 'border_control', 'waste_basket', 'recycling', 'bicycle_parking', 'motorcycle_parking']
/** [zoom it starts at, first rank, last rank]: the tiles number the places of a block by importance. */
const TIERS: [number, number, number][] = [
  [12, 0, 4],
  [14, 5, 16],
  [14.8, 17, 45],
  [15.6, 46, 100_000],
]

const SIZE = 22
const DENSE = 3
function draw({ ink, path }: Sign, dark: boolean): ImageData | null {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SIZE * DENSE
  const pen = canvas.getContext('2d')
  if (!pen) return null
  pen.scale(DENSE, DENSE)
  const middle = SIZE / 2
  const round = (radius: number, colour: string) => {
    pen.beginPath()
    pen.arc(middle, middle, radius, 0, Math.PI * 2)
    pen.fillStyle = colour
    pen.fill()
  }
  round(path ? 10.5 : 6, dark ? '#0f1730' : '#ffffff')
  round(path ? 9.2 : 4.4, ink[0])
  if (path) {
    pen.translate(middle - 5.75, middle - 5.75)
    pen.scale(11.5 / 24, 11.5 / 24)
    pen.strokeStyle = '#ffffff'
    pen.lineWidth = 2.5
    pen.lineCap = pen.lineJoin = 'round'
    pen.stroke(new Path2D(path))
  }
  return pen.getImageData(0, 0, canvas.width, canvas.height)
}

/** The map draws Latin letters only: Arabic needs a separate shaping plugin, so its names come in Latin too. */
const nameIn = (locale: string): ExpressionSpecification => ['coalesce', ['get', `name:${locale === 'ar' ? 'fr' : locale}`], ['get', 'name:latin'], ['get', 'name_en'], '']

/** The place drawn under a tap, with its name as people there write it when there is no other. */
export function placeAt(map: MlMap, point: { x: number; y: number }): { name: string; /** As open sources write it. */ known: string; osm?: string; group: string; at: [number, number] } | null {
  const layers = TIERS.map((_, index) => `places-${index}`).filter((id) => map.getLayer(id))
  if (!layers.length) return null
  const found = map.queryRenderedFeatures([[point.x - 5, point.y - 5], [point.x + 5, point.y + 5]], { layers })[0]
  if (!found || found.geometry.type !== 'Point') return null
  const { properties } = found
  const name: unknown = properties[`name:${document.documentElement.lang || 'en'}`] ?? properties['name:latin'] ?? properties.name
  const kind = String(properties.class ?? '')
  const group = ['pharmacy', 'hospital', 'police'].includes(kind) ? kind : (NAMES.find(([, sign]) => sign.kinds.includes(kind))?.[0] ?? 'other')
  // The tiles keep the place's own number on OpenStreetMap; the last digit says what it is there.
  const number = typeof found.id === 'number' ? found.id : 0
  const type = ['', 'N', 'W', 'R'][number % 10]
  const osm = number > 10 && type ? `${type}${Math.floor(number / 10)}` : undefined
  const known = String(properties['name:en'] ?? properties['name:latin'] ?? name ?? '')
  return typeof name === 'string' && name ? { name, known, osm, group, at: found.geometry.coordinates as [number, number] } : null
}

/** Adds the places to a map whose style has just loaded. They are an extra: a map that cannot take them works without. */
export function addPlaces(map: MlMap, dark = false) {
  try {
    place(map, dark)
  } catch (error) {
    console.warn('The map shows no place names.', error)
  }
}

/** Does nothing on a map without these tiles. */
function place(map: MlMap, dark: boolean) {
  const style = map.getStyle()
  const source = style.layers.find((layer) => 'source-layer' in layer && layer['source-layer'] === 'transportation')
  if (!source || !('source' in source) || typeof source.source !== 'string' || map.getLayer('places-0')) return
  // The places the style itself may bring would only double ours.
  for (const layer of style.layers) if ('source-layer' in layer && layer['source-layer'] === 'poi') map.setLayoutProperty(layer.id, 'visibility', 'none')
  for (const [id, sign] of NAMES) {
    const image = draw(sign, dark)
    if (image && !map.hasImage(`place-${id}`)) map.addImage(`place-${id}`, image, { pixelRatio: DENSE })
  }
  const kindOf: ExpressionSpecification = ['get', 'class']
  const byKind = (value: (id: string, sign: Sign) => string, rest: string) => ['match', kindOf, ...NAMES.flatMap(([id, sign]) => [sign.kinds, value(id, sign)]), rest] as unknown as ExpressionSpecification
  const name = nameIn(document.documentElement.lang || 'en')
  const rank: ExpressionSpecification = ['to-number', ['get', 'rank'], 99]
  // Names of streets and districts stay readable: the places go under the first of them.
  const under = style.layers.find((layer) => layer.type === 'symbol' && 'source-layer' in layer && layer['source-layer'] === 'place')?.id
  TIERS.forEach(([minzoom, from, to], index) => {
    map.addLayer(
      {
        id: `places-${index}`,
        type: 'symbol',
        source: source.source as string,
        'source-layer': 'poi',
        minzoom,
        filter: ['all', ['!', ['in', kindOf, ['literal', FURNITURE]]], ['>=', rank, from], ['<=', rank, to], ['any', ['has', 'name'], ['!=', name, '']]] as FilterSpecification,
        layout: {
          'icon-image': byKind((id) => `place-${id}`, 'place-other'),
          'icon-size': ['interpolate', ['linear'], ['zoom'], 13, 0.82, 17, 1],
          'symbol-sort-key': rank,
          'text-field': name,
          'text-font': ['Noto Sans Regular'],
          'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11, 17, 12.5],
          'text-max-width': 8,
          'text-line-height': 1.15,
          'text-variable-anchor': ['left', 'right', 'top'],
          'text-radial-offset': 1.05,
          'text-justify': 'auto',
          'text-optional': true,
          'text-padding': 3,
          'icon-padding': 2,
          // Close enough to read a street, every place on it is there, even where they touch.
          'icon-allow-overlap': ['step', ['zoom'], false, 17, true],
        },
        paint: {
          'text-color': byKind((_, sign) => sign.ink[dark ? 1 : 0], dark ? '#c3cbe2' : '#55607a'),
          'text-halo-color': dark ? 'rgba(13, 19, 42, 0.92)' : 'rgba(255, 255, 255, 0.94)',
          'text-halo-width': 1.3,
          'icon-opacity': ['interpolate', ['linear'], ['zoom'], minzoom, 0, minzoom + 0.25, 1],
          'text-opacity': ['interpolate', ['linear'], ['zoom'], minzoom, 0, minzoom + 0.25, 1],
        },
      },
      under,
    )
  })
}
