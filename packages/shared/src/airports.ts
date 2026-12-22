/** Morocco's international airports (IATA code, city served, coordinates). */
export type Airport = { code: string; name: string; city: string; lat: number; lon: number }

export const AIRPORTS: Airport[] = [
  { code: 'RAK', name: 'Marrakech Menara', city: 'Marrakech', lat: 31.6069, lon: -8.0363 },
  { code: 'CMN', name: 'Casablanca Mohammed V', city: 'Casablanca', lat: 33.3675, lon: -7.59 },
  { code: 'RBA', name: 'Rabat-Salé', city: 'Rabat', lat: 34.0515, lon: -6.7515 },
  { code: 'FEZ', name: 'Fès-Saïss', city: 'Fès', lat: 33.9273, lon: -4.9779 },
  { code: 'TNG', name: 'Tangier Ibn Battouta', city: 'Tangier', lat: 35.7269, lon: -5.9169 },
  { code: 'TTU', name: 'Tétouan Sania Ramel', city: 'Tétouan', lat: 35.5943, lon: -5.32 },
  { code: 'AGA', name: 'Agadir Al Massira', city: 'Agadir', lat: 30.325, lon: -9.4131 },
  { code: 'ESU', name: 'Essaouira Mogador', city: 'Essaouira', lat: 31.3975, lon: -9.6817 },
  { code: 'OZZ', name: 'Ouarzazate', city: 'Ouarzazate', lat: 30.9391, lon: -6.9094 },
  { code: 'OZG', name: 'Zagora', city: 'Zagora', lat: 30.3203, lon: -5.8667 },
  { code: 'ERH', name: 'Errachidia Moulay Ali Cherif', city: 'Errachidia', lat: 31.9475, lon: -4.3983 },
  { code: 'NDR', name: 'Nador Al Aroui', city: 'Nador', lat: 34.9888, lon: -3.0282 },
  { code: 'OUD', name: 'Oujda Angads', city: 'Oujda', lat: 34.7872, lon: -1.924 },
  { code: 'EUN', name: 'Laâyoune Hassan I', city: 'Laâyoune', lat: 27.1517, lon: -13.2192 },
  { code: 'VIL', name: 'Dakhla', city: 'Dakhla', lat: 23.7183, lon: -15.932 },
  { code: 'AHU', name: 'Al Hoceima Cherif Al Idrissi', city: 'Al Hoceima', lat: 35.1771, lon: -3.8395 },
  { code: 'BEM', name: 'Béni Mellal', city: 'Béni Mellal', lat: 32.4019, lon: -6.3159 },
  { code: 'GLN', name: 'Guelmim', city: 'Guelmim', lat: 29.0267, lon: -10.0503 },
  { code: 'TTA', name: 'Tan-Tan Plage Blanche', city: 'Tan-Tan', lat: 28.4482, lon: -11.1613 },
  { code: 'UAR', name: 'Bouarfa', city: 'Bouarfa', lat: 32.5143, lon: -1.9831 },
  { code: 'SMW', name: 'Smara', city: 'Smara', lat: 26.7318, lon: -11.6847 },
]

/** Great-circle distance in km. */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLon = (bLon - aLon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(h))
}

const plain = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

/** The airports of one city; when it has none, only the closest one. */
export function airportsForCity(name: string, lat: number, lon: number) {
  const own = AIRPORTS.filter((a) => plain(a.city) === plain(name))
  const nearest = airportsByDistance(lat, lon)
  const airports = own.length > 0 ? nearest.filter((a) => own.some((o) => o.code === a.code)) : nearest.slice(0, 1)
  return { inCity: own.length > 0, airports }
}

/**
 * Whether a city is reached from this airport: one of its own, or the closest one when it has none.
 * A traveller may land anywhere, but only these airports are covered by the city's transfers.
 */
export function airportServes(code: string, city: string, lat: number, lon: number): boolean {
  return airportsForCity(city, lat, lon).airports.some((airport) => airport.code === code)
}

/** Airports ordered by distance from a point (road time is roughly 1 min per km here). */
export function airportsByDistance(lat: number, lon: number): Array<Airport & { km: number }> {
  return AIRPORTS.map((a) => ({ ...a, km: Math.round(distanceKm(lat, lon, a.lat, a.lon)) })).sort((a, b) => a.km - b.km)
}
