import { lookup } from 'node:dns'
import { request } from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'

/**
 * The picture a business shows of itself: the one its website offers for link previews.
 *
 * The addresses come from an open map anyone can edit, so this never reaches into our own network:
 * https on its usual port only, no bare IP addresses, and the address a name resolves to is checked
 * on the very connection that uses it, for every redirect.
 */
const inside = new BlockList()
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) inside.addSubnet(net, bits, 'ipv4')
const world6 = new BlockList()
world6.addSubnet('2000::', 3, 'ipv6')
const reserved6 = new BlockList()
// Tunnels that carry an IPv4 address inside, and the ranges for documentation.
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]] as const) reserved6.addSubnet(net, bits, 'ipv6')
const isPublic = (address: string) => (isIP(address) === 4 ? !inside.check(address, 'ipv4') : isIP(address) === 6 && world6.check(address, 'ipv6') && !reserved6.check(address, 'ipv6'))

const guarded: LookupFunction = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (error, list) => {
    if (error) return done(error, '', 0)
    if (list.length === 0 || !list.every((one) => isPublic(one.address))) return done(new Error('This address is not on the public internet.'), '', 0)
    if (options.all) return done(null, list)
    done(null, list[0]!.address, list[0]!.family)
  })
}

function safeUrl(raw: string, base?: URL): URL | null {
  try {
    const url = new URL(base || /^https?:\/\//i.test(raw) ? raw : `https://${raw}`, base)
    if (url.protocol === 'http:') url.protocol = 'https:'
    if (url.protocol !== 'https:' || url.port || url.username || url.password) return null
    return isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.') ? null : url
  } catch {
    return null
  }
}

const MAX_BYTES = 400_000
type Answer = { html: string } | { to: string } | null
function read(url: URL, signal: AbortSignal): Promise<Answer> {
  return new Promise((resolve) => {
    const call = request(url, { lookup: guarded, signal, headers: { 'User-Agent': 'trip-planner/1.0', Accept: 'text/html', 'Accept-Encoding': 'identity' } }, (response) => {
      const { statusCode = 0, headers } = response
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.destroy()
        return resolve({ to: headers.location })
      }
      if (statusCode !== 200 || !/text\/html/i.test(headers['content-type'] ?? '')) {
        response.destroy()
        return resolve(null)
      }
      let html = ''
      response.setEncoding('utf8')
      response.on('data', (part: string) => {
        html += part
        // Most sites name their picture in the head: then the rest is not needed.
        if (html.length > MAX_BYTES || (/<\/head>/i.test(html) && /og:image/i.test(html))) {
          resolve({ html })
          response.destroy()
        }
      })
      response.on('end', () => resolve({ html }))
      response.on('error', () => resolve(null))
    })
    call.on('error', () => resolve(null))
    call.end()
  })
}

/** A logo or a drawing says nothing about the place. */
const NOT_PHOTO = /logo|avatar|banner-cookie|payment|tripadvisor|flags?[-_/]|-\d{2,3}x\d{2,3}\.|icon|favicon|placeholder|default|sprite|\.(svg|gif)(\?|$)/i
/** They answer a visitor who is not signed in with a page of their own. */
const WALLED = /(^|\.)(facebook|instagram|tiktok|twitter|x|linkedin|google|goo|wa|whatsapp)\.[a-z]+$/i

export function photoUrl(raw: string, base?: URL): string | null {
  const url = safeUrl(raw.replace(/&amp;/g, '&').trim(), base)
  return url && !NOT_PHOTO.test(url.pathname) && !WALLED.test(url.hostname) ? url.toString() : null
}

export async function sitePhoto(website: string): Promise<{ url: string; host: string; page: string } | null> {
  let url = safeUrl(website)
  const signal = AbortSignal.timeout(5_000)
  for (let hop = 0; url && hop < 4; hop++) {
    if (WALLED.test(url.hostname)) return null
    const answer = await read(url, signal)
    if (!answer) return null
    if ('to' in answer) {
      url = safeUrl(answer.to, url)
      continue
    }
    const page = url
    const give = (raw: string) => {
      const found = photoUrl(raw, page)
      return found && { url: found, host: page.hostname.replace(/^www\./, ''), page: page.toString() }
    }
    const valueOf = (tag: string, name: string) => {
      const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
      return found?.[1] ?? found?.[2] ?? ''
    }
    for (const tag of answer.html.match(/<meta\b[^>]*>/gi) ?? []) {
      if (!/(property|name)\s*=\s*["']?(og:image(:secure_url|:url)?|twitter:image(:src)?)["'\s]/i.test(tag)) continue
      const found = give(valueOf(tag, 'content'))
      if (found) return found
    }
    // None named: the first photograph on the page, which is where a business puts its best one.
    for (const tag of answer.html.match(/<img\b[^>]*>/gi) ?? []) {
      const width = Number.parseInt(valueOf(tag, 'width'), 10)
      if (width < 400) continue
      const src = [valueOf(tag, 'data-src'), valueOf(tag, 'data-lazy-src'), valueOf(tag, 'src')].find((one) => /\.(jpe?g|webp)(\?|$)/i.test(one))
      const found = src && give(src)
      if (found) return found
    }
    return null
  }
  return null
}
