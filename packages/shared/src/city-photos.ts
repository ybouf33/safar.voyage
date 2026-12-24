/**
 * One real photograph for every city, used wherever the app shows a place before an admin has
 * chosen his own picture. All are from Unsplash, whose licence allows free commercial use; the
 * photographers are named here because their work deserves it.
 * `x` and `y` are what must stay in view when the photo is cropped, in percent.
 */
const PHOTOS = {
  marrakech: { id: '1597212618440-806262de4f6b', by: 'Paul Macallan', x: 48, y: 46 },
  casablanca: { id: '1780663684974-297689cbb95c', by: 'AJ Alao', x: 40, y: 45 },
  chefchaouen: { id: '1569383746724-6f1b882b8f46', by: 'Pretty Pink', x: 60, y: 50 },
  fes: { id: '1512958789358-4effcbe171a0', by: 'Hamza Demnati', x: 44, y: 46 },
  tangier: { id: '1582919534700-acf2374f10d3', by: 'Raúl Cacho Oses', x: 45, y: 50 },
  essaouira: { id: '1624802746702-60ca95bdb605', by: 'rigel', x: 30, y: 45 },
  agadir: { id: '1630172006681-a0b1d335c9e3', by: 'Hamza Yasri', x: 60, y: 46 },
  merzouga: { id: '1704929879909-2a972afed576', by: 'Mohamed Nohassi', x: 46, y: 50 },
  ouarzazate: { id: '1627895455412-9d4bcf481378', by: 'Jannes Jacobs', x: 46, y: 42 },
  dakhla: { id: '1661426795053-08140bc5c688', by: 'Layla Ait Laaraj', x: 55, y: 50 },
  taghazout: { id: '1538053367502-742497073841', by: 'Louis Hansel', x: 62, y: 46 },
  sahara: { id: '1662009867642-933d25d401fe', by: 'Mehdi El marouazi', x: 58, y: 56 },
  zagora: { id: '1520585811532-b2f4ea024e43', by: 'Max van den Oetelaar', x: 50, y: 46 },
} as const

export type PhotoCity = keyof typeof PHOTOS
export type CityPhoto = { src: string; by: string; x: number; y: number }

export const CITY_PHOTOS = Object.fromEntries(
  Object.entries(PHOTOS).map(([city, { id, ...rest }]) => [city, { ...rest, src: `https://images.unsplash.com/photo-${id}?w=2400&q=78&fm=jpg` }]),
) as Record<PhotoCity, CityPhoto>
