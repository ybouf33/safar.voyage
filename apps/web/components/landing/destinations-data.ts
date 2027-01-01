import { CITY_PHOTOS } from '@safar/shared'
import type { CityRow } from './types'

/*
 * The destination list and the mapping from the cities table to what the pages render.
 * Kept in a plain module (no 'use client') so the server components for /destinations can
 * use the same data the wizard does.
 */

export type Destination = {
  key: string
  name: string
  tagline: string
  category: string
  image: string
  focus: string
  lat: number
  lon: number
  description: string
  /** Activity keys this destination is recommended for (empty for API rows). */
  activities?: string[]
  /** Not bookable yet: shown greyed out with a "Coming soon" badge. */
  comingSoon?: boolean
}

/** City names in Arabic, for the Arabic site; other locales use the catalogue name. */
export const CITY_NAMES_AR: Record<string, string> = {
  marrakech: 'مراكش',
  chefchaouen: 'شفشاون',
  merzouga: 'مرزوكة',
  agadir: 'أكادير',
  essaouira: 'الصويرة',
  fes: 'فاس',
  tangier: 'طنجة',
  casablanca: 'الدار البيضاء',
  rabat: 'الرباط',
  ouarzazate: 'ورزازات',
  dakhla: 'الداخلة',
  taghazout: 'تغازوت',
}

export const DESTINATIONS: Destination[] = [
  {
    key: 'marrakech',
    name: 'Marrakech',
    tagline: 'The Red City',
    category: 'cities',
    image: CITY_PHOTOS.marrakech.src,
    focus: '48% 46%',
    lat: 31.6295,
    lon: -7.9811,
    description:
      'Rose-coloured walls, buzzing souks and the call to prayer over Jemaa el-Fna. Marrakech is the gateway to the south, with riads, gardens and the High Atlas on its doorstep.',
    activities: ['riad-craft', 'food-walk'],
  },
  {
    key: 'chefchaouen',
    name: 'Chefchaouen',
    tagline: 'The Blue Pearl',
    category: 'mountains',
    image: CITY_PHOTOS.chefchaouen.src,
    focus: '60% 50%',
    lat: 35.1688,
    lon: -5.2636,
    description:
      'A hillside town washed in blue, tucked into the Rif mountains. Slow lanes, craft workshops and easy hikes into the surrounding peaks.',
    activities: ['hiking', 'medina-walk'],
  },
  {
    key: 'merzouga',
    name: 'Merzouga',
    tagline: 'The Golden Dunes',
    category: 'deserts',
    image: CITY_PHOTOS.merzouga.src,
    focus: '46% 50%',
    lat: 31.0802,
    lon: -4.0134,
    description:
      'The edge of the Erg Chebbi dunes. Camel treks at sunset, desert camps under the stars and the quiet of the Sahara stretching in every direction.',
    activities: ['dune-safari', 'camel-trek'],
  },
  {
    key: 'agadir',
    name: 'Agadir',
    tagline: 'The Atlantic Coast',
    category: 'coast',
    image: CITY_PHOTOS.agadir.src,
    focus: '60% 46%',
    lat: 30.4278,
    lon: -9.5981,
    description:
      'A wide crescent of sand, a palm-lined seafront promenade and year-round sun on the southern Atlantic coast — easy days and fresh seafood.',
    activities: ['surf', 'coastal-drive'],
  },
  {
    key: 'essaouira',
    name: 'Essaouira',
    tagline: 'The City of the Wind',
    category: 'coast',
    image: CITY_PHOTOS.essaouira.src,
    focus: '30% 45%',
    lat: 31.5085,
    lon: -9.7595,
    description:
      'White-and-blue ramparts, a working fishing port and breezy squares. A favourite of artists, surfers and anyone who likes their coast calm.',
    activities: ['seafood-walk', 'wind-sport'],
  },
]

/**
 * Destinations shown in the trip planner, built from the cities table (managed in admin).
 * Missing fields fall back to the built-in destination with the same key/name so legacy
 * rows and cities created with only a name still render cleanly. When the API returned
 * nothing the built-in list is used as-is. With `planner` the admin's switch alone decides: the
 * cities are the ones of his list, and each can be chosen or is coming soon as he set it.
 */
export function buildDestinations(cities: CityRow[], planner = false): Destination[] {
  // No catalogue data means nothing is known to be bookable: show every city as coming
  // soon rather than claiming trips we cannot deliver.
  if (cities.length === 0) return DESTINATIONS.map((dest) => ({ ...dest, comingSoon: true }))
  return cities.filter((row) => !planner || row.planner !== 'none').map((row) => {
    const key =
      row.slug ||
      row.city
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') ||
      'city'
    const fallback = DESTINATIONS.find(
      (dest) => dest.key === key || dest.name.toLowerCase() === row.city.toLowerCase(),
    )
    return {
      key,
      name: row.city,
      tagline: row.tagline || fallback?.tagline || 'Morocco',
      category: row.category ?? fallback?.category ?? 'cities',
      image: row.image || fallback?.image || DESTINATIONS[0].image,
      focus: row.focus || fallback?.focus || '50% 50%',
      lat: row.lat || fallback?.lat || DESTINATIONS[0].lat,
      lon: row.lon || fallback?.lon || DESTINATIONS[0].lon,
      description: row.description || fallback?.description || '',
      activities: (row as { activities?: string[] }).activities ?? fallback?.activities ?? [],
      // A city with no bookable services is coming soon, whatever the flag says.
      comingSoon: planner && row.planner ? row.planner === 'soon' : Boolean(row.comingSoon) || !(row.serviceCount > 0),
    }
  })
}

