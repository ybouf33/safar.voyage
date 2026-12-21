/* Diagnostic 3: try different QR/auth timeout settings. */
import { performance } from 'node:perf_hooks'

const t0 = performance.now()
const log = (msg: string) => console.log(`[+${Math.round(performance.now() - t0)}ms] ${msg}`)

const wa: any = await import('@open-wa/wa-automate')
const { create, ev } = wa

for (const name of ['qr.**', 'qr', 'qr_code_generated', 'qr_generated', 'qr_surface_available', 'launch.auth.qr.generated']) {
  ev.on(name, (...args: unknown[]) => {
    const a = args.map((x) => (typeof x === 'string' ? `string(${x.length})` : 'obj'))
    log(`EVENT "${name}" -> ${a.join(' | ')}`)
  })
}

const opts: Record<string, unknown> = {
  sessionId: `diag3-${Date.now()}`,
  sessionDataPath: 'C:/Users/ybouf/AppData/Local/hermes/cache/scratch/wa-diag3',
  multiDevice: true,
  headless: true,
  useChrome: true,
  disableSpins: true,
  logConsole: false,
  popup: false,
}
if (process.env.QRT) opts.qrTimeout = Number(process.env.QRT)
if (process.env.AT) opts.authTimeout = Number(process.env.AT)
log('OPTIONS ' + JSON.stringify(opts))

const client = await create(opts as any)
log('CREATE RESOLVED')
client.onStateChanged((state: string) => log(`STATE ${state}`))
log('DONE')