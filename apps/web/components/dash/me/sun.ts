const RAD = Math.PI / 180
const DAY_MS = 86_400_000
const J2000 = 10_957.5

/** When the sun rises and sets on a day, in minutes on Morocco's clock. Good to about two minutes. */
export function sunTimes(day: string, lat: number, lon: number): { rise: number; set: number } {
  const sin = (degrees: number) => Math.sin(degrees * RAD)
  const noon = Math.round(Date.parse(day) / DAY_MS + 0.5 - J2000) - lon / 360
  const anomaly = (357.5291 + 0.98560028 * noon) % 360
  const centre = 1.9148 * sin(anomaly) + 0.02 * sin(2 * anomaly) + 0.0003 * sin(3 * anomaly)
  const longitude = (anomaly + centre + 282.9372) % 360
  const top = J2000 + noon + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * longitude)
  const tilt = Math.asin(sin(longitude) * sin(23.44))
  const half = Math.acos((sin(-0.833) - sin(lat) * Math.sin(tilt)) / (Math.cos(lat * RAD) * Math.cos(tilt))) / RAD / 360
  return { rise: clockOf(top - half), set: clockOf(top + half) }
}

function clockOf(days: number): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(days * DAY_MS))
  const of = (type: string) => Number(parts.find((part) => part.type === type)!.value)
  return of('hour') * 60 + of('minute')
}
