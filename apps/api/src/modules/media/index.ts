import { randomUUID } from 'node:crypto'
import { createReadStream, existsSync } from 'node:fs'
import { mkdir, readdir, rmdir, stat, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { count, eq, or } from 'drizzle-orm'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { mediaUploadSchema, partnerMediaSchema } from '@safar/shared'
import { db } from '../../db/index.js'
import { heroSlides, services, type PartnerRow } from '../../db/schema.js'
import { guard } from '../../plugins/auth-guard.js'
import { partnerFor } from '../partner/own.js'

const here = path.dirname(fileURLToPath(import.meta.url))

/**
 * Media lives outside the web public folder, on the API host only:
 *   storage/media/hero/<slide-slug>-<slide-id>/<slide-slug>-card-<upload>.jpg
 *   storage/media/hero/<slide-slug>-<slide-id>/<slide-slug>-slider-<upload>.jpg
 *   storage/media/destinations/  bundled destination photos used across the site
 *   storage/media/partners/<partner-id>/<photo-id>.jpg
 * Every hero slide owns a folder named after the slide plus its id and keeps
 * its card image and its full-bleed slider image together inside it.
 * The web app reaches media through a /media/* rewrite to /v1/media/*.
 */
export const MEDIA_ROOT = process.env.MEDIA_DIR
  ? path.resolve(process.env.MEDIA_DIR)
  : path.resolve(here, '../../../storage/media')

const FOLDERS = ['hero', 'destinations', 'partners'] as const
type MediaFolder = (typeof FOLDERS)[number]

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
}

/** Largest decoded upload we accept (the admin page compresses before sending). */
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024
/** Largest accepted request body: base64 inflates the image by roughly a third. */
const UPLOAD_BODY_LIMIT = 14 * 1024 * 1024

const SAFE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/
const SAFE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Identifies the image format from its magic bytes instead of trusting the data URL. */
function detectImage(buffer: Buffer): { ext: string } | null {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg' }
  }
  if (
    buffer.length > 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return { ext: 'png' }
  }
  if (
    buffer.length > 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp' }
  }
  if (
    buffer.length > 12 &&
    buffer.subarray(4, 8).toString('ascii') === 'ftyp' &&
    /^(avif|avis)$/.test(buffer.subarray(8, 12).toString('ascii'))
  ) {
    return { ext: 'avif' }
  }
  return null
}

/** Splits `/media/hero/...` into validated path segments (one flat file or a folder + file). */
function heroMediaSegments(url: string): string[] | null {
  if (!url.startsWith('/media/hero/')) return null
  const rest = url.slice('/media/hero/'.length).split('/')
  if (rest.length < 1 || rest.length > 2) return null
  if (rest.some((segment) => !SAFE_NAME.test(segment) || segment.includes('..'))) return null
  return rest
}

/**
 * Deletes uploaded hero images once no slide references them any more.
 * Bundled `/media/destinations/...` photos and external URLs are never touched.
 */
export async function deleteHeroMediaIfUnused(urls: string[]): Promise<void> {
  const unique = [...new Set(urls)]
  for (const url of unique) {
    const segments = heroMediaSegments(url)
    if (!segments) continue
    const [row] = await db
      .select({ value: count() })
      .from(heroSlides)
      .where(or(eq(heroSlides.backdropUrl, url), eq(heroSlides.cardUrl, url)))
    if (Number(row?.value ?? 0) > 0) continue
    const full = path.join(MEDIA_ROOT, 'hero', ...segments)
    await unlink(full).catch(() => undefined)
    // Removing a slide's last image should not leave an empty folder behind.
    if (segments.length === 2) {
      await rmdir(path.join(MEDIA_ROOT, 'hero', segments[0]!)).catch(() => undefined)
    }
  }
}

/** Most photos kept for one partner, those of his offers included. */
const MAX_PARTNER_FILES = 400
const DAY_MS = 86_400_000

/**
 * Removes photos of a partner that nothing shows any more. Fresh uploads are left alone: he may
 * still be filling in the form they belong to.
 */
export async function sweepPartnerMedia(partner: PartnerRow): Promise<void> {
  const dir = path.join(MEDIA_ROOT, 'partners', partner.id)
  const names = await readdir(dir).catch(() => [] as string[])
  if (names.length === 0) return
  const offers = await db.select({ imageUrl: services.imageUrl, details: services.details }).from(services).where(eq(services.partnerId, partner.id))
  const used = new Set([...(partner.details?.photos ?? []), ...offers.flatMap((one) => [one.imageUrl ?? '', ...(one.details?.photos ?? [])])])
  for (const name of names) {
    if (!SAFE_NAME.test(name) || used.has(`/media/partners/${partner.id}/${name}`)) continue
    const file = path.join(dir, name)
    const info = await stat(file).catch(() => null)
    if (info?.isFile() && Date.now() - info.mtimeMs > DAY_MS) await unlink(file).catch(() => undefined)
  }
}

// Public: serve a stored image. Flat files (`/media/hero/name.jpg`) and slide
// folders (`/media/hero/<slug>-<id>/<slug>-card.jpg`) are both supported.
async function serveMedia(request: FastifyRequest, reply: FastifyReply) {
  const { folder } = request.params as { folder: string; '*': string }
  if (!FOLDERS.includes(folder as MediaFolder)) {
    return reply.status(404).send({ error: 'NotFound', message: 'Image not found.' })
  }
  const segments = String((request.params as { '*': string })['*'] ?? '')
    .split('/')
    .filter(Boolean)
  if (segments.length < 1 || segments.length > 2) {
    return reply.status(404).send({ error: 'NotFound', message: 'Image not found.' })
  }
  if (segments.some((segment) => !SAFE_NAME.test(segment) || segment.includes('..'))) {
    return reply.status(404).send({ error: 'NotFound', message: 'Image not found.' })
  }
  const file = segments[segments.length - 1]!
  const mime = MIME_BY_EXT[path.extname(file).toLowerCase()]
  if (!mime) return reply.status(404).send({ error: 'NotFound', message: 'Image not found.' })

  const root = path.join(MEDIA_ROOT, folder)
  const full = path.join(root, ...segments)
  if (!full.startsWith(root + path.sep) || !existsSync(full)) {
    return reply.status(404).send({ error: 'NotFound', message: 'Image not found.' })
  }

  // Uploaded file names include the slide id, so the content never changes under the same URL.
  return reply
    .type(mime)
    .header('Cache-Control', 'public, max-age=31536000, immutable')
    .header('X-Content-Type-Options', 'nosniff')
    .send(createReadStream(full))
}

/**
 * The same files at the API root, without the /v1 prefix: stored URLs are
 * `/media/...`, and a front door that forwards /media straight to the API
 * (the preview proxy does) must find them there, not only under /v1/media.
 */
export async function mediaFilesModule(app: FastifyInstance): Promise<void> {
  app.get('/media/:folder/*', serveMedia)
}

export async function mediaModule(app: FastifyInstance): Promise<void> {
  app.get('/media/:folder/*', serveMedia)

  // Partner: one photo of his house, car or activity, compressed in his browser.
  app.post('/partner/media', { preHandler: guard('POST /v1/partner/media'), bodyLimit: UPLOAD_BODY_LIMIT }, async (request, reply) => {
    const { dataUrl } = partnerMediaSchema.parse(request.body)
    const partner = await partnerFor(request)
    const buffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
    if (buffer.length > MAX_UPLOAD_BYTES) return reply.status(413).send({ error: 'PayloadTooLarge', message: 'Images must be 8 MB or smaller.' })
    const detected = detectImage(buffer)
    if (!detected) return reply.status(400).send({ error: 'ValidationError', message: 'The file is not a valid JPEG, PNG, WebP or AVIF image.' })
    const dir = path.join(MEDIA_ROOT, 'partners', partner.id)
    await mkdir(dir, { recursive: true })
    if ((await readdir(dir)).length >= MAX_PARTNER_FILES) return reply.status(409).send({ error: 'Conflict', message: 'You have reached the limit of photos. Remove some first.' })
    const name = `${randomUUID()}.${detected.ext}`
    await writeFile(path.join(dir, name), buffer)
    return reply.status(201).send({ url: `/media/partners/${partner.id}/${name}` })
  })

  // Admin: upload an image. The browser compresses the file and sends it as a data URL,
  // so the endpoint stays JSON like every other admin route (same CSRF handling).
  // Uploads are stored per slide: hero/<slug>-<slideId>/<slug>-<card|slider>-<upload>.<ext>.
  app.post(
    '/admin/media',
    { preHandler: guard('POST /v1/admin/media'), bodyLimit: UPLOAD_BODY_LIMIT },
    async (request, reply) => {
      const { dataUrl, slideId, slideSlug, kind } = mediaUploadSchema.parse(request.body)
      const buffer = Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64')
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return reply
          .status(413)
          .send({ error: 'PayloadTooLarge', message: 'Images must be 8 MB or smaller.' })
      }
      const detected = detectImage(buffer)
      if (!detected) {
        return reply.status(400).send({
          error: 'ValidationError',
          message: 'The file is not a valid JPEG, PNG, WebP or AVIF image.',
        })
      }

      const slug = slideSlug && SAFE_SLUG.test(slideSlug) ? slideSlug : 'slide'
      if (slideId) {
        const folder = `${slug}-${slideId}`
        const dir = path.join(MEDIA_ROOT, 'hero', folder)
        await mkdir(dir, { recursive: true })
        // Uploads of a form that was never saved: no slide shows them, and a day has passed.
        for (const name of await readdir(dir).catch(() => [] as string[])) {
          const info = await stat(path.join(dir, name)).catch(() => null)
          if (info?.isFile() && Date.now() - info.mtimeMs > DAY_MS) await deleteHeroMediaIfUnused([`/media/hero/${folder}/${name}`])
        }
        await mkdir(dir, { recursive: true })
        // A new name each time: browsers keep an image for a year, and the live one stays until the slide is saved.
        const name = `${slug}-${kind}-${randomUUID().slice(0, 8)}.${detected.ext}`
        await writeFile(path.join(dir, name), buffer)
        return reply.status(201).send({
          url: `/media/hero/${folder}/${name}`,
          bytes: buffer.length,
        })
      }

      const name = `${slug}-${kind}-${randomUUID()}.${detected.ext}`
      const dir = path.join(MEDIA_ROOT, 'hero')
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, name), buffer)
      return reply.status(201).send({
        url: `/media/hero/${name}`,
        bytes: buffer.length,
      })
    },
  )
}
