import { distanceKm, type GeoPlaceInfoDto } from '@safar/shared'
import { photoUrl, sitePhoto } from './site-photo.js'

/**
 * What free, open sources know about a point on the map: Wikipedia for the text, Wikimedia Commons
 * for the photo and who took it, OpenStreetMap for the address and opening hours. None needs a key.
 *
 * A text is only given when the article is about this very place. Otherwise the answer says what
 * stands nearby, and a photo is marked as one of the neighbourhood, never as the place itself.
 */
export type PlaceQuery = { name: string; lat: number; lon: number; kind: string; lang: Lang; /** The very place on OpenStreetMap, "N123", when a tap on the map gave it. */ osm?: string | null }
export const LANGS = ['en', 'fr', 'ar', 'es'] as const
export type Lang = (typeof LANGS)[number]

type Page = {
  title: string
  missing?: boolean
  pageimage?: string
  description?: string
  langlinks?: Array<{ title: string }>
  coordinates?: Array<{ lat: number; lon: number }>
  extract?: string
  fullurl?: string
}
type FileInfo = { url: string; thumburl?: string; width: number; mime: string; descriptionurl: string; extmetadata?: Record<string, { value: string } | undefined> }

const HEADERS = { 'User-Agent': 'trip-planner/1.0', Accept: 'application/json' }

/* Wikimedia asks for one request at a time, and for silence after a refusal. */
const GAP_MS = 350
let line: Promise<unknown> = Promise.resolve()
let quietUntil = 0

/** One question at a time. `null` when the source did not answer, which is not the same as "nothing found". */
function ask(url: string): Promise<unknown | null> {
  const turn = line.then(async () => {
    if (Date.now() < quietUntil) return null
    try {
      const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(5_000) })
      if (response.status === 429) {
        const wait = Number(response.headers.get('retry-after'))
        quietUntil = Date.now() + Math.min(600, Math.max(30, Number.isFinite(wait) ? wait : 60)) * 1_000
        return null
      }
      return response.ok ? await response.json() : null
    } catch {
      return null
    }
  })
  line = turn.then(() => new Promise((resolve) => setTimeout(resolve, GAP_MS)))
  return turn
}
/** Words that say what a place is, not which one. */
const COMMON = new Set('the and for with from marrakesh marrakech morocco medina city visit tour guided walk half full day private museum mosque garden gardens palace square airport international hotel riad villa room suite restaurant hammam spa'.split(' '))
/** Articles that are on the map but are no use to a traveller. */
const NOT_SIGHTS = /\b(battle|siege|massacre|bombing|attack|crash|disaster|flight|hospital|university|faculty|school|stadium|football|club|consulate|embassy|company|prefecture|province|commune|election)\b|^(city|town|capital|region|village)\b/i

const words = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 2)
const own = (text: string) => words(text).filter((word) => !COMMON.has(word))
/** "Majorelle Garden and YSL Museum visit" is about the article "Majorelle Garden". */
const sameplace = (name: string, title: string) => {
  const mine = new Set(own(name))
  const theirs = own(title)
  return theirs.length > 0 && theirs.every((word) => mine.has(word))
}

const wiki = (lang: Lang | 'commons', params: Record<string, string>) => {
  const url = new URL(lang === 'commons' ? 'https://commons.wikimedia.org/w/api.php' : `https://${lang}.wikipedia.org/w/api.php`)
  for (const [key, value] of Object.entries({ action: 'query', format: 'json', formatversion: '2', ...params })) url.searchParams.set(key, value)
  return url.toString()
}
const pagesOf = (body: unknown): Page[] => ((body as { query?: { pages?: Page[] } } | null)?.query?.pages ?? []).filter((page) => !page.missing)
const plain = (html: string | undefined) => html?.replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&#0?39;|&quot;/g, "'").replace(/\s+/g, ' ').trim() || null

/** Whole sentences, up to a length that still reads as an introduction. */
function intro(text: string): string {
  const clean = text.replace(/\s*\([^()]*\)|\u200b/g, '').replace(/\s+/g, ' ').trim()
  if (clean.length <= 520) return clean
  const cut = clean.slice(0, 520)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟ '))
  return end > 160 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Remembers whether every source answered: only then is the result worth keeping. */
type Heard = { all: boolean }
async function hear(url: string, heard: Heard) {
  const body = await ask(url)
  if (body === null) heard.all = false
  return body
}

async function articles({ name, lat, lon, kind, lang }: PlaceQuery, heard: Heard): Promise<Page[]> {
  const props = { prop: 'coordinates|pageimages|langlinks|description', piprop: 'name', lllang: lang, lllimit: 'max' }
  if (kind === 'city') return pagesOf(await hear(wiki('en', { ...props, titles: name, redirects: '1' }), heard))
  const near = { ggscoord: `${lat}|${lon}`, ggsradius: kind === 'airport' ? '6000' : '1500', ggslimit: '20' }
  const found = pagesOf(await hear(wiki('en', { ...props, generator: 'geosearch', ...near, colimit: 'max', pilimit: 'max' }), heard))
  const away = (page: Page) => (page.coordinates?.[0] ? distanceKm(lat, lon, page.coordinates[0].lat, page.coordinates[0].lon) : 99)
  return found.sort((a, b) => away(a) - away(b))
}

async function photoOf(pages: Page[], heard: Heard): Promise<{ page: Page; file: FileInfo } | null> {
  const list = pages.filter((page) => page.pageimage).slice(0, 5)
  if (list.length === 0) return null
  // Only files that live on Commons are free to show; a local one (a logo, say) is not found there.
  const body = await hear(wiki('commons', { titles: list.map((page) => `File:${page.pageimage}`).join('|'), prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'Artist|LicenseShortName' }), heard)
  const files = new Map(((body as { query?: { pages?: Array<{ title: string; imageinfo?: FileInfo[] }> } } | null)?.query?.pages ?? []).map((one) => [one.title.replace(/^File:/, '').replace(/_/g, ' '), one.imageinfo?.[0]]))
  for (const page of list) {
    const file = files.get(page.pageimage!.replace(/_/g, ' '))
    if (file && file.mime === 'image/jpeg' && file.width >= 640) return { page, file }
  }
  return null
}

async function textOf(page: Page, lang: Lang, heard: Heard): Promise<GeoPlaceInfoDto['about']> {
  const local = lang === 'en' ? page.title : page.langlinks?.[0]?.title
  // No article in his language: the English one, marked as English.
  for (const [code, title] of [...(local ? [[lang, local] as const] : []), ...(lang !== 'en' ? [['en', page.title] as const] : [])]) {
    const [found] = pagesOf(await hear(wiki(code, { titles: title, redirects: '1', prop: 'extracts|info', exintro: '1', explaintext: '1', inprop: 'url' }), heard))
    if (found?.extract && found.extract.trim().length > 60) return { title: found.title, text: intro(found.extract), url: found.fullurl ?? `https://${code}.wikipedia.org/wiki/${encodeURIComponent(title)}`, lang: code }
  }
  return null
}

type Tags = Record<string, string>
/** The photo OpenStreetMap itself names for a place: a file on Commons, straight or through Wikidata. */
async function taggedFile(tags: Tags, heard: Heard): Promise<string | null> {
  const named = [tags.wikimedia_commons, tags.image].map((raw) => /(?:^|\/)(?:File|Fichier|Archivo|Datei|Image):([^?#]+)/i.exec(raw ?? '')?.[1]).find(Boolean)
  if (named) {
    try {
      return decodeURIComponent(named).replace(/_/g, ' ')
    } catch {
      return null
    }
  }
  if (!/^Q\d+$/.test(tags.wikidata ?? '')) return null
  const body = await hear(`https://www.wikidata.org/w/api.php?action=wbgetclaims&format=json&property=P18&entity=${tags.wikidata}`, heard)
  const value = (body as { claims?: { P18?: Array<{ mainsnak?: { datavalue?: { value?: unknown } } }> } } | null)?.claims?.P18?.[0]?.mainsnak?.datavalue?.value
  return typeof value === 'string' ? value : null
}

/** What the business shows of itself: a picture named on the map, or the one of its own website. */
async function ownPhoto(tags: Tags, title: string): Promise<GeoPlaceInfoDto['photo']> {
  const direct = tags.image && /\.(jpe?g|png|webp)(\?|$)/i.test(tags.image) ? photoUrl(tags.image) : null
  if (direct) return { url: direct, title, credit: new URL(direct).hostname.replace(/^www\./, ''), licence: null, source: direct, exact: true }
  const website = tags.website ?? tags['contact:website']
  const found = website ? await sitePhoto(website) : null
  return found && { url: found.url, title, credit: found.host, licence: null, source: found.page, exact: true }
}

export async function findPlace(query: PlaceQuery, reverse: (url: string) => Promise<unknown | null>): Promise<{ place: GeoPlaceInfoDto; complete: boolean }> {
  const heard: Heard = { all: true }
  const { name, lat, lon, kind, lang } = query
  type Spot = { name?: string; address?: Record<string, string>; extratags?: Tags | null }
  let certain = false
  const street = async (): Promise<Spot | null> => {
    if (kind === 'city' || kind === 'airport') return null
    if (query.osm) {
      const [found] = ((await reverse(`https://nominatim.openstreetmap.org/lookup?format=jsonv2&extratags=1&addressdetails=1&accept-language=${lang}&osm_ids=${query.osm}`)) ?? []) as Array<Spot & { lat: string; lon: string }>
      // The number is only believed when it leads back to the point he tapped.
      if (found && distanceKm(lat, lon, Number(found.lat), Number(found.lon)) < 0.6) {
        certain = true
        return found
      }
    }
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&extratags=1&addressdetails=1&accept-language=${lang}&lat=${lat}&lon=${lon}`
    const body = await reverse(url)
    if (body === null) heard.all = false
    return body as Spot | null
  }
  const [pages, spot] = await Promise.all([articles(query, heard), street()])
  const exact = kind === 'city' ? pages[0] : (pages.find((page) => sameplace(name, page.title)) ?? (kind === 'airport' ? pages.find((page) => /airport/i.test(page.title)) : undefined))
  const sights = kind === 'city' || kind === 'airport' ? [] : pages.filter((page) => page !== exact && !NOT_SIGHTS.test(page.title) && !NOT_SIGHTS.test(page.description ?? ''))
  // Opening hours and the like only count when the map's own place here is the one asked about.
  const mine: Tags = spot && (certain || (spot.name && (sameplace(name, spot.name) || sameplace(spot.name, name)))) ? (spot.extratags ?? {}) : {}
  const file = await taggedFile(mine, heard)
  const tagged: Page | null = file ? { title: name, pageimage: file } : null
  const [openPhoto, about, shown] = await Promise.all([photoOf([...(tagged ? [tagged] : []), ...(exact ? [exact] : []), ...(kind === 'spot' ? [] : sights)], heard), exact ? textOf(exact, lang, heard) : null, tagged || exact?.pageimage ? null : ownPhoto(mine, name)])
  // Its own picture beats one of the neighbourhood. A shop never gets the photo of the palace next door.
  const photo = shown ? null : openPhoto

  const titleOf = (page: Page) => (lang === 'en' ? page.title : (page.langlinks?.[0]?.title ?? page.title))
  const { address = {} } = spot ?? {}
  const road = [address.road ?? address.pedestrian ?? address.footway, address.suburb ?? address.neighbourhood ?? address.quarter, address.city ?? address.town ?? address.village].filter(Boolean)
  const wheelchair = mine.wheelchair
  const place: GeoPlaceInfoDto = {
    address: road.length > 0 ? [...new Set(road)].join(', ') : null,
    hours: mine.opening_hours ?? null,
    phone: mine.phone ?? mine['contact:phone'] ?? null,
    website: mine.website ?? mine['contact:website'] ?? null,
    wheelchair: wheelchair === 'yes' || wheelchair === 'limited' || wheelchair === 'no' ? wheelchair : null,
    about,
    photo: shown ?? (photo
      ? {
          url: (photo.file.thumburl ?? photo.file.url).split('?')[0]!,
          title: titleOf(photo.page),
          credit: plain(photo.file.extmetadata?.Artist?.value)?.slice(0, 80) ?? null,
          licence: plain(photo.file.extmetadata?.LicenseShortName?.value),
          source: photo.file.descriptionurl,
          exact: photo.page === exact || photo.page === tagged,
        }
      : null),
    near: sights.slice(0, 5).map((page) => ({ title: titleOf(page), meters: Math.round(distanceKm(lat, lon, page.coordinates![0]!.lat, page.coordinates![0]!.lon) * 1000), lat: page.coordinates![0]!.lat, lon: page.coordinates![0]!.lon })),
  }
  return { place, complete: heard.all }
}
