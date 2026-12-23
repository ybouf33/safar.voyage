import { clockMinutes } from './model'

const rad = Math.PI / 180
const clamp = (value: number) => Math.min(1, Math.max(0, value))
/** 0 before a, 1 after b, a soft slope between. */
const slope = (value: number, a: number, b: number) => {
  const t = clamp((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/**
 * Morocco's offset, in hours: UTC+1 all year, and UTC+0 through Ramadan.
 *
 * The time-zone database cannot answer this here - the preview browser reports Casablanca as UTC -
 * so the rule is the product's own. Ramadan is the ninth month of the Hijri calendar, which the
 * formatter gives without any time-zone data.
 */
function offsetHours(iso: string) {
  try {
    const date = new Date(`${iso}T12:00:00Z`)
    if (Number.isNaN(date.getTime())) return 1
    const month = Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', timeZone: 'UTC' }).format(date))
    if (Number.isFinite(month) && month >= 1 && month <= 12) return month === 9 ? 0 : 1
  } catch {
    // No Hijri calendar in this build: the year-round offset is right outside Ramadan.
  }
  return 1
}

export type SunTimes = { sunrise: number; sunset: number }

/**
 * Sunrise and sunset for a place and a day, in local hours, from its latitude and longitude and
 * the sun's declination for that date. Good to a few minutes, which is all the knob needs.
 */
export function sunTimes(lat: number, lon: number, iso: string): SunTimes {
  const date = new Date(`${iso}T12:00:00Z`)
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Number.isNaN(date.getTime())) return { sunrise: 6.6, sunset: 19.2 }
  const dayOfYear = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86400000)
  const declination = 23.44 * rad * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365)
  const noon = 12 - lon / 15 + offsetHours(iso)
  const cosHour = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(declination)) / (Math.cos(lat * rad) * Math.cos(declination))
  // No sunrise at all inside the polar circles: give the day a body rather than a NaN.
  if (cosHour >= 1) return { sunrise: noon, sunset: noon }
  if (cosHour <= -1) return { sunrise: noon - 6, sunset: noon + 6 }
  const hourAngle = Math.acos(cosHour) / rad / 15
  return { sunrise: noon - hourAngle, sunset: noon + hourAngle }
}

/**
 * How much of the knob is sun: none at night, all of it through the day, and a ramp of about an
 * hour either side of sunrise and sunset so the change reads as dawn and dusk.
 */
export function sunShare(clock: string, sunrise: number, sunset: number) {
  const hour = clockMinutes(clock) / 60
  return clamp(slope(hour, sunrise - 0.55, sunrise + 0.55) - slope(hour, sunset - 0.55, sunset + 0.55))
}
