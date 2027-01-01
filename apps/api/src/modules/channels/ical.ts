import { addDaysIso, channelOfUrl, type ChannelError, type OutsideChannel, type OutsideKind } from '@safar/shared'
import type { NightSpan } from '../../db/schema.js'

export type CalendarEvent = NightSpan & { uid: string; kind: OutsideKind; phoneEnd: string | null; pageUrl: string | null }

const MAX_BYTES = 2_000_000
const TIMEOUT_MS = 10_000
const MAX_HOPS = 3

export class CalendarError extends Error {
  constructor(readonly code: ChannelError) {
    super(code)
  }
}

/** Reads the calendar of a listing. Only Airbnb and Booking.com are ever asked, also after a redirect. */
export async function readCalendar(address: string): Promise<string> {
  const channel = channelOfUrl(address)
  if (!channel) throw new CalendarError('refused')
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = address
  try {
    for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
      const answer = await fetch(url, { redirect: 'manual', signal, headers: { accept: 'text/calendar, text/plain;q=0.8', 'user-agent': 'Mozilla/5.0 (compatible; calendar-sync/1.0)' } })
      if (answer.status >= 300 && answer.status < 400) {
        await answer.body?.cancel()
        url = new URL(answer.headers.get('location') ?? '', url).toString()
        if (channelOfUrl(url) !== channel) throw new CalendarError('refused')
        continue
      }
      if (!answer.ok) {
        await answer.body?.cancel()
        throw new CalendarError(answer.status >= 500 || answer.status === 429 ? 'unreachable' : 'refused')
      }
      const text = await limited(answer)
      // A page cut in the middle would look like cancelled reservations.
      if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text) || !/END:VCALENDAR\s*$/i.test(text)) throw new CalendarError('not_calendar')
      return text
    }
    throw new CalendarError('refused')
  } catch (error) {
    throw error instanceof CalendarError ? error : new CalendarError('unreachable')
  }
}

async function limited(answer: Response): Promise<string> {
  const reader = answer.body?.getReader()
  if (!reader) return ''
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > MAX_BYTES) {
      await reader.cancel()
      throw new CalendarError('not_calendar')
    }
    parts.push(value)
  }
  return Buffer.concat(parts).toString('utf8')
}

const dayOf = (value: string | undefined) => {
  const found = /^(\d{4})(\d{2})(\d{2})/.exec(value ?? '')
  if (!found) return null
  const day = `${found[1]}-${found[2]}-${found[3]}`
  const time = Date.parse(`${day}T00:00:00Z`)
  return Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== day ? null : day
}
/** Longer than this nobody sleeps in a room: it is a season the host does not sell. */
const LONGEST_STAY = 60

/** Airbnb names its reservations. Booking.com writes "CLOSED - Not available" for both. */
function kindOf(channel: OutsideChannel, summary: string, nights: number): OutsideKind {
  if (channel === 'airbnb') return /not available/i.test(summary) ? 'closed' : 'reservation'
  if (nights > LONGEST_STAY) return 'closed'
  return /closed|not available/i.test(summary) ? 'unsure' : 'reservation'
}

export function parseCalendar(text: string, channel: OutsideChannel): CalendarEvent[] {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
  const events = new Map<string, CalendarEvent>()
  let fields: Record<string, string> | null = null
  for (const line of lines) {
    if (/^BEGIN:VEVENT$/i.test(line)) fields = {}
    else if (/^END:VEVENT$/i.test(line)) {
      if (fields) {
        const from = dayOf(fields.DTSTART)
        const end = dayOf(fields.DTEND)
        if (from && !/^cancelled$/i.test(fields.STATUS ?? '')) {
          const to = end && end > from ? end : addDaysIso(from, 1)
          const uid = (fields.UID || `${from}/${to}`).slice(0, 255)
          const about = (fields.DESCRIPTION ?? '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1')
          const page = /https:\/\/(?:www\.)?airbnb\.[a-z.]+\/hosting\/reservations\/details\/[A-Za-z0-9]+/.exec(about)?.[0]
          const nights = (Date.parse(to) - Date.parse(from)) / 86_400_000
          events.set(uid, { uid, from, to, kind: kindOf(channel, fields.SUMMARY ?? '', nights), phoneEnd: /last 4 digits\)?\s*:?\s*(\d{4})\b/i.exec(about)?.[1] ?? null, pageUrl: page ?? null })
        }
      }
      fields = null
    } else if (fields) {
      const at = line.indexOf(':')
      if (at > 0) fields[line.slice(0, at).split(';')[0]!.toUpperCase()] = line.slice(at + 1).trim()
    }
  }
  return [...events.values()]
}

const compact = (day: string) => day.replaceAll('-', '')
/** The closed nights of a room, without a word about who sleeps there. */
export function writeCalendar(key: string, spans: NightSpan[], now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Safar//Calendar//EN',
    'CALSCALE:GREGORIAN',
    ...spans.flatMap(({ from, to }) => ['BEGIN:VEVENT', `UID:${key}-${compact(from)}-${compact(to)}@safar`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(from)}`, `DTEND;VALUE=DATE:${compact(to)}`, 'SUMMARY:Safar - Not available', 'END:VEVENT']),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
