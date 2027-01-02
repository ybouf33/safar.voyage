import { fareCityKey } from './journeys.js'

export const ONCF_SITE = 'https://www.oncf-voyages.ma'
/** ONCF's code for the main station or coach stop of a city. */
const STATIONS: Record<string, string> = {
  agadir: '745', 'al hoceima': '700', asilah: '317', azrou: '852', 'beni mellal': '800', casablanca: '200', chefchaouen: '888', dakhla: '796',
  'el jadida': '610', errachidia: '860', erfoud: '862', essaouira: '740', fes: '380', guelmim: '760', kenitra: '250', laayoune: '790', larache: '324',
  marrakech: '110', meknes: '363', merzouga: '870', midelt: '856', nador: '664', ouarzazate: '825', ouezzane: '886', oujda: '490', rabat: '231',
  rissani: '864', safi: '57', settat: '139', tangier: '303', 'tan tan': '770', taroudant: '754', taza: '431', tetouan: '806', tinghir: '830', tiznit: '750', zagora: '834',
}
export const stationOf = (city: string): string | null => STATIONS[fareCityKey(city)] ?? null
/** ONCF's own page with the two stations and the day filled in: he buys his ticket there. Noon, so no time zone moves the day. */
export function oncfBookUrl(fromCity: string, toCity: string, date: string): string | null {
  const [from, to] = [stationOf(fromCity), stationOf(toCity)]
  return from && to && from !== to ? `${ONCF_SITE}/recherche-disponibilites/${from}/${to}/${Date.parse(`${date}T12:00:00Z`) / 1000}` : null
}
