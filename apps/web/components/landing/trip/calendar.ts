import { addDaysIso } from '@safar/shared'

const plain = (text: string) => text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const day = (iso: string) => iso.replace(/-/g, '')

/** Calendar files allow 75 bytes on a line; a longer one goes on after a space. */
function fold(line: string): string {
  const bytes = new TextEncoder()
  const rows: string[] = []
  let row = ''
  let size = 0
  for (const letter of line) {
    const own = bytes.encode(letter).length
    if (size + own > 73) {
      rows.push(row)
      row = ''
      size = 0
    }
    row += letter
    size += own
  }
  return [...rows, row].join('\r\n ')
}

/** The trip as one entry over all its days, with the day-by-day plan in its notes. */
export function tripCalendar(trip: { id: string; title: string; startDate: string; nights: number; notes: string; url: string }): string {
  const stamp = `${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Safar//Trip//EN',
    'BEGIN:VEVENT',
    `UID:${trip.id}@safar`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(trip.startDate)}`,
    // The end of an all-day entry is the day after its last one.
    `DTEND;VALUE=DATE:${day(addDaysIso(trip.startDate, trip.nights + 1))}`,
    `SUMMARY:${plain(trip.title)}`,
    `DESCRIPTION:${plain(trip.notes)}`,
    `URL:${trip.url}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
    .map(fold)
    .join('\r\n')
}

export function download(name: string, type: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
