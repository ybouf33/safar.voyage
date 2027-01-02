import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from '../db/index.js'
import { appSettings } from '../db/schema.js'
import { env } from '../env.js'

/**
 * Web Push with nothing but node's own crypto: the message is encrypted for one browser (RFC 8291)
 * and signed with this server's key (VAPID, RFC 8292). The push service in between cannot read it.
 */
export type PushTarget = { endpoint: string; p256dh: string; auth: string }
type Keys = { publicKey: string; jwk: { kty: string; crv: string; x: string; y: string; d: string } }

const KEY = 'push_keys'
const TTL_S = 12 * 3600
const url64 = (data: Buffer | string) => Buffer.from(data as string).toString('base64url')

/** Only the push services of the browsers themselves: the address comes from the visitor. */
export function isPushService(endpoint: string): boolean {
  try {
    const { protocol, hostname, port, username } = new URL(endpoint)
    return (
      protocol === 'https:' &&
      port === '' &&
      username === '' &&
      (hostname === 'fcm.googleapis.com' || /(^|\.)(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)$/.test(hostname))
    )
  } catch {
    return false
  }
}

let loaded: Promise<Keys> | null = null
async function readKeys(): Promise<Keys> {
  const read = async () => (await db.select().from(appSettings).where(eq(appSettings.key, KEY)).limit(1))[0]?.value as Keys | undefined
  const saved = await read()
  if (saved) return saved
  const jwk = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' }) as Keys['jwk']
  const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')]).toString('base64url')
  // Two servers starting together: the first key written is the one both use.
  await db.insert(appSettings).values({ key: KEY, value: { publicKey, jwk } }).onDuplicateKeyUpdate({ set: { key: KEY } })
  return (await read())!
}
/** Made once and kept: another key would cut off every browser already subscribed. */
export const pushKeys = (): Promise<Keys> =>
  (loaded ??= readKeys().catch((error) => {
    loaded = null
    throw error
  }))

export function encryptPush(text: string, target: Pick<PushTarget, 'p256dh' | 'auth'>, salt: Buffer = randomBytes(16), privateKey?: Buffer): Buffer {
  const theirs = Buffer.from(target.p256dh, 'base64url')
  const ecdh = createECDH('prime256v1')
  if (privateKey) ecdh.setPrivateKey(privateKey)
  else ecdh.generateKeys()
  const ours = ecdh.getPublicKey()
  const derive = (secret: Buffer, by: Buffer, info: Buffer | string, size: number) => Buffer.from(hkdfSync('sha256', secret, by, info, size))
  const secret = derive(ecdh.computeSecret(theirs), Buffer.from(target.auth, 'base64url'), Buffer.concat([Buffer.from('WebPush: info\0'), theirs, ours]), 32)
  const cipher = createCipheriv('aes-128-gcm', derive(secret, salt, 'Content-Encoding: aes128gcm\0', 16), derive(secret, salt, 'Content-Encoding: nonce\0', 12))
  const size = Buffer.alloc(4)
  size.writeUInt32BE(4096)
  return Buffer.concat([salt, size, Buffer.from([ours.length]), ours, cipher.update(text, 'utf8'), cipher.update(Buffer.from([2])), cipher.final(), cipher.getAuthTag()])
}

/** 'gone' when the browser has unsubscribed: that address is never used again. */
export async function sendPush(target: PushTarget, message: unknown): Promise<'sent' | 'gone' | 'failed'> {
  if (!isPushService(target.endpoint)) return 'gone'
  const { publicKey, jwk } = await pushKeys()
  const claims = {
    aud: new URL(target.endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + TTL_S,
    // Push services want an address to write to; a local one is refused by some of them.
    sub: env.WEB_ORIGIN.startsWith('https://') ? env.WEB_ORIGIN : 'https://example.com',
  }
  const head = `${url64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))}.${url64(JSON.stringify(claims))}`
  const signature = sign('sha256', Buffer.from(head), { key: createPrivateKey({ key: jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' })
  const response = await fetch(target.endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: {
      authorization: `vapid t=${head}.${signature.toString('base64url')}, k=${publicKey}`,
      'content-encoding': 'aes128gcm',
      'content-type': 'application/octet-stream',
      ttl: String(TTL_S),
      urgency: 'high',
    },
    body: new Uint8Array(encryptPush(JSON.stringify(message), target)),
    signal: AbortSignal.timeout(10_000),
  })
  if (response.status === 404 || response.status === 410) return 'gone'
  return response.ok ? 'sent' : 'failed'
}
