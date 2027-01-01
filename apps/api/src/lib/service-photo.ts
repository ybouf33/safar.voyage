import { lookup } from 'node:dns/promises'
import { readFile } from 'node:fs/promises'
import { BlockList, isIP } from 'node:net'
import path from 'node:path'
import type { ServiceRow } from '../db/schema.js'

/** The picture of an offer: its own, else the first of its photos. */
export const photoOf = (service: Pick<ServiceRow, 'imageUrl' | 'details'>): string | null => service.imageUrl || service.details?.photos?.[0] || null

const MAX_BYTES = 8 * 1024 * 1024

// A partner may give the address of a photo on his own site. It must never lead inside ours.
const inside = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) inside.addSubnet(net, bits)

async function download(url: string): Promise<Buffer | null> {
  const { protocol, hostname, port } = new URL(url)
  if (protocol !== 'https:' || port || isIP(hostname.replace(/^\[|\]$/g, ''))) return null
  const found = await lookup(hostname, { all: true, family: 4 })
  if (found.length === 0 || found.some(({ address }) => inside.check(address))) return null
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8_000) })
  if (!response.ok || !response.body || !response.headers.get('content-type')?.startsWith('image/')) return null
  const parts: Uint8Array[] = []
  let size = 0
  for await (const part of response.body) {
    size += part.length
    if (size > MAX_BYTES) return null
    parts.push(part)
  }
  return Buffer.concat(parts)
}

/** A photo ready for WhatsApp: a JPEG of a reasonable size. Null when it cannot be had. */
export async function photoBytes(url: string): Promise<Buffer | null> {
  try {
    let raw: Buffer | null = null
    if (url.startsWith('/media/')) {
      const { MEDIA_ROOT } = await import('../modules/media/index.js')
      const file = path.resolve(MEDIA_ROOT, url.slice('/media/'.length))
      if (!file.startsWith(MEDIA_ROOT + path.sep)) return null
      raw = await readFile(file)
    } else raw = await download(url)
    if (!raw) return null
    const { default: sharp } = await import('sharp')
    return await sharp(raw).rotate().resize({ width: 1280, height: 1280, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82 }).toBuffer()
  } catch (error) {
    console.error('Photo for WhatsApp could not be read', error instanceof Error ? error.message : error)
    return null
  }
}
