import { Agent, request } from 'node:https'
import { rootCertificates } from 'node:tls'
import { ONCF_SITE as SITE, oncfBookUrl, stationOf, type TrainDeparture, type TrainSearchDto } from '@safar/shared'
import { ONCF_ISSUER } from './certificate.js'

/**
 * The departures ONCF sells on oncf-voyages.ma: its trains, and the Supratours coaches that go on from
 * them. There is no published developer service, so this asks what the public search of that site asks
 * and keeps the answer for a while. It can change or stop without notice: every failure is answered
 * with `unavailable`, and the planner goes on with the published fares. Only two station codes and a day are sent.
 */
const KEEP_MS = 30 * 60_000
const KEEP_NONE_MS = 5 * 60_000
const TIMEOUT_MS = 9000

type Path = {
  dateTimeDepart?: string
  dateTimeArrivee?: string
  durationTrajet?: string
  listSegments?: { codeGamme?: string; codeClassification?: string }[]
  listPrixFlexibilite?: { prixFlexibilite?: { prix?: number; sup?: boolean }[] }[]
}
type Answer = { head?: { errorCode?: number | string }; body?: { departurePath?: Path[]; nextCta?: { next?: boolean } } | null }

const COACH = '1000'
const AL_BORAQ = '10002'
/** ONCF's own code for "nothing found". */
const NOTHING = 63

const minutesOf = (path: Path): number => {
  const [hours = 0, minutes = 0] = (path.durationTrajet ?? '').split(':').map(Number)
  const said = hours * 60 + minutes
  if (said > 0) return said
  return Math.round((Date.parse(path.dateTimeArrivee ?? '') - Date.parse(path.dateTimeDepart ?? '')) / 60_000)
}

/** The departures of one day. ONCF writes its clock times as they stand on the ticket, so they are read as they are. */
export function departuresOf(paths: Path[], date: string): TrainDeparture[] {
  const found = new Map<string, TrainDeparture>()
  for (const path of paths) {
    const { dateTimeDepart: from = '', dateTimeArrivee: to = '', listSegments: parts = [] } = path
    const minutes = minutesOf(path)
    if (!from.startsWith(date) || !/T\d\d:\d\d/.test(from) || !/T\d\d:\d\d/.test(to) || !(minutes > 0) || parts.length === 0) continue
    const prices = (path.listPrixFlexibilite ?? []).flatMap((one) => one.prixFlexibilite ?? []).filter((one) => typeof one.prix === 'number' && one.prix > 0)
    // `sup` is the better class: the price shown is one seat in the ordinary one.
    const ordinary = prices.filter((one) => !one.sup)
    const price = Math.min(...(ordinary.length > 0 ? ordinary : prices).map((one) => one.prix!))
    if (!Number.isFinite(price)) continue
    const coaches = parts.filter((one) => one.codeGamme === COACH || one.codeClassification === 'Au').length
    const one: TrainDeparture = {
      date,
      departs: from.slice(11, 16),
      arrives: to.slice(11, 16),
      minutes,
      priceMad: Math.ceil(price),
      changes: parts.length - 1,
      by: coaches === parts.length ? 'coach' : coaches > 0 ? 'both' : 'train',
      ...(parts.some((part) => part.codeGamme === AL_BORAQ) ? { fast: true } : {}),
    }
    const key = `${one.departs}:${one.by}`
    const held = found.get(key)
    if (!held || one.minutes < held.minutes) found.set(key, one)
  }
  return [...found.values()].sort((a, b) => a.departs.localeCompare(b.departs) || a.minutes - b.minutes)
}

const agent = new Agent({ keepAlive: true, maxSockets: 4, ca: [...rootCertificates, ONCF_ISSUER] })

function post<T>(path: string, body: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const sent = request(`${SITE}${path}`, { method: 'POST', agent, signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'content-type': 'application/json', accept: 'application/json' } }, (response) => {
      const parts: Buffer[] = []
      let size = 0
      response.on('data', (part: Buffer) => {
        size += part.length
        if (size > 3_000_000) return sent.destroy(new Error('ONCF sent too much'))
        parts.push(part)
      })
      response.on('error', reject)
      response.on('end', () => {
        if (response.statusCode !== 200) return reject(new Error(`ONCF answered ${response.statusCode}`))
        try {
          resolve(JSON.parse(Buffer.concat(parts).toString('utf8')) as T)
        } catch (error) {
          reject(error as Error)
        }
      })
    })
    sent.on('error', reject)
    sent.end(JSON.stringify(body))
  })
}

async function ask(from: string, to: string, at: string): Promise<{ paths: Path[]; more: boolean }> {
  const { head, body } = await post<Answer>('/api/availability', {
    codeGareDepart: from,
    codeGareArrivee: to,
    codeNiveauConfort: '2',
    dateDepartAller: at,
    dateDepartAllerMax: null,
    dateDepartRetour: null,
    dateDepartRetourMax: null,
    isTrainDirect: null,
    isPreviousTrainAller: null,
    isTarifReduit: true,
    adulte: 1,
    kids: 0,
    listVoyageur: [{ numeroClient: null, codeTarif: null, codeProfilDemographique: '3', dateNaissance: null }],
    booking: false,
    isEntreprise: false,
  })
  const code = Number(head?.errorCode)
  if (code === NOTHING) return { paths: [], more: false }
  if (code !== 0 || !body) throw new Error(`ONCF answered with code ${String(head?.errorCode)}`)
  return { paths: body.departurePath ?? [], more: body.nextCta?.next === true }
}

const kept = new Map<string, { until: number; answer: Promise<TrainSearchDto> }>()

export function searchTrains(fromCity: string, toCity: string, date: string): Promise<TrainSearchDto> {
  const [from, to] = [stationOf(fromCity), stationOf(toCity)]
  if (!from || !to || from === to) return Promise.resolve({ status: 'none', departures: [], bookUrl: null })
  const key = `${from}>${to}>${date}`
  const held = kept.get(key)
  if (held && held.until > Date.now()) return held.answer
  const bookUrl = oncfBookUrl(fromCity, toCity, date)
  const answer = (async (): Promise<TrainSearchDto> => {
    try {
      const first = await ask(from, to, `${date}T04:00:00+00:00`)
      const paths = [...first.paths]
      const last = paths.at(-1)?.dateTimeDepart
      // A busy line comes in parts: the evening is in the second one.
      if (first.more && last?.startsWith(date)) paths.push(...(await ask(from, to, new Date(Date.parse(last) + 60_000).toISOString().replace('.000Z', '+00:00')).catch(() => ({ paths: [] as Path[] }))).paths)
      const departures = departuresOf(paths, date)
      const now = kept.get(key)
      if (departures.length === 0 && now) now.until = Date.now() + KEEP_NONE_MS
      return { status: departures.length > 0 ? 'ok' : 'none', departures, bookUrl }
    } catch (error) {
      console.warn(`[trains] ${(error as Error).message}`)
      kept.delete(key)
      return { status: 'unavailable', departures: [], bookUrl }
    }
  })()
  if (kept.size >= 500) kept.delete(kept.keys().next().value!)
  kept.set(key, { until: Date.now() + KEEP_MS, answer })
  return answer
}
