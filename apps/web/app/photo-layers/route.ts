import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { splitPhoto, type LayerName } from '@/lib/photo-layers'

/**
 * GET /photo-layers?src=/media/hero/…/marrakech.jpg&part=land
 *
 * One layer of a photo from our own media library, cut out on the first request and kept on
 * disk after that. The landing hero stacks them so the city name stands behind the skyline.
 * When a layer cannot be made the hero shows the plain photo, so every failure is a 404.
 */
export const runtime = 'nodejs'

const API_ORIGIN = (process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')
const PARTS: LayerName[] = ['sky', 'land', 'plane', 'birds']
/** Our own media only: this must never fetch an address a visitor chose. */
const SOURCE = /^\/media\/(?:[\w-]+\/)*[\w-]+(?:\.[\w-]+)*\.(?:jpe?g|png|webp|avif)$/i
const MAX_WIDTH = 1920
/** Raise when lib/photo-layers changes, so old cut-outs are not served. */
const VERSION = '5'
const CACHE_DIR = path.join(/* turbopackIgnore: true */ process.cwd(), '.next', 'cache', 'photo-layers')

type Layers = Record<LayerName, Buffer>
const memory = new Map<string, Promise<Layers | null>>()
/** One photo at a time: cutting one out takes most of a second of processor time. */
let queue: Promise<unknown> = Promise.resolve()

const fileFor = (src: string, part: LayerName) =>
  path.join(CACHE_DIR, `${createHash('sha1').update(`${VERSION}:${src}`).digest('hex')}-${part}.webp`)

async function fromDisk(src: string): Promise<Layers | null> {
  try {
    const files = await Promise.all(PARTS.map((part) => readFile(fileFor(src, part))))
    return Object.fromEntries(PARTS.map((part, i) => [part, files[i]])) as Layers
  } catch {
    return null
  }
}

async function make(src: string): Promise<Layers | null> {
  const response = await fetch(`${API_ORIGIN}/v1${src}`)
  if (!response.ok) return null
  const { default: sharp } = await import('sharp')
  const { data, info } = await sharp(Buffer.from(await response.arrayBuffer()))
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  // Portrait or skyless photos have no room for a name in the sky.
  if (info.width < info.height * 1.2 || info.channels !== 3) return null
  const cut = splitPhoto(data, info.width, info.height, 3)
  if (cut.skyShare < 0.12) return null

  const { width, height } = cut
  const rgba = { raw: { width, height, channels: 4 as const } }
  const [sky, land, plane, birds] = await Promise.all([
    sharp(cut.sky, { raw: { width, height, channels: 3 } }).webp({ quality: 82 }).toBuffer(),
    sharp(cut.land, rgba).webp({ quality: 84, alphaQuality: 92 }).toBuffer(),
    sharp(cut.plane, rgba).webp({ quality: 86, alphaQuality: 92 }).toBuffer(),
    sharp(cut.birds, rgba).webp({ quality: 86, alphaQuality: 92 }).toBuffer(),
  ])
  const layers: Layers = { sky, land, plane, birds }
  await mkdir(CACHE_DIR, { recursive: true })
    .then(() => Promise.all(PARTS.map((part) => writeFile(fileFor(src, part), layers[part]))))
    // A read-only disk only costs the work again after a restart.
    .catch(() => undefined)
  return layers
}

function layersOf(src: string): Promise<Layers | null> {
  const known = memory.get(src)
  if (known) return known
  const job = fromDisk(src).then((saved) => {
    if (saved) return saved
    const next = queue.then(() => make(src))
    queue = next.catch(() => undefined)
    return next
  })
  memory.set(src, job)
  // A failure is not remembered: the API may simply have been starting.
  job.then(
    (layers) => {
      if (!layers) memory.delete(src)
    },
    () => memory.delete(src),
  )
  if (memory.size > 24) memory.delete(memory.keys().next().value!)
  return job
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const src = params.get('src') ?? ''
  const part = params.get('part') as LayerName
  const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  if (!PARTS.includes(part) || !SOURCE.test(src)) return missing()
  const layers = await layersOf(src).catch(() => null)
  if (!layers) return missing()
  return new Response(new Uint8Array(layers[part]), {
    headers: {
      'Content-Type': 'image/webp',
      // Every upload has its own path, so a photo's layers never change.
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  })
}
