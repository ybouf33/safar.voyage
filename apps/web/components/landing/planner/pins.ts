import type { Cover, Pin, PinKind } from './map'

/**
 * Every pin of the planner. A place with a price is a price tag whose tip stands on its point; one
 * without is a round sign centred on it; the chosen one is a large drop. None of them ever leaves
 * its point: where they are close together they turn, shrink, and at last become a dot.
 */
export type MapPin = {
  el: HTMLElement
  hit: HTMLButtonElement
  pill: HTMLElement
  drop: HTMLElement
  name: HTMLElement
  card: HTMLElement | null
  cardKey: string
  /** Widths of the full tag, of the small one, and the size of the name. Measured when the text changes. */
  w: number
  tagW: number
  nameW: number
  nameH: number
}
/** `keys` is the side of the screen where the map's own buttons stand. */
export type Screen = { w: number; h: number; cover: Cover; keys: 'left' | 'right' }
export type Box = { l: number; r: number; t: number; b: number }
export type Placed = { pin: Pin; mark: MapPin; x: number; y: number }
type Look = 'price' | 'tag' | 'sign' | 'dot' | 'drop'
type Spot = { look: Look; dx: number; down: boolean; box: Box }

const HEIGHT = { price: 32, tag: 24 }
const TIP = 7
const SIGN = 28
const DROP = { w: 40, h: 52 }

const svg = (inner: string) => `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${inner}</svg>`
const BED = svg('<path d="M7 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm12-6h-6a2 2 0 0 0-2 2v5H3V5H1v15h2v-3h18v3h2v-9a4 4 0 0 0-4-4z"/>')
const COMPASS = svg('<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm2.6 12.6L6.5 17.5l2.9-8.1 8.1-2.9z"/>')
const PLANE = svg('<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>')
const FLAG = svg('<path d="M6 2a1 1 0 0 1 1 1v18a1 1 0 0 1-2 0V3a1 1 0 0 1 1-1zm2 2.2C10.5 3 12 5.2 14.6 5.2c1.9 0 2.9-1 5.4-1v8.6c-2.5 0-3.5 1-5.4 1C12 13.8 10.5 11.6 8 12.8z"/>')
const SHARE = svg('<path d="M18 16a3 3 0 0 0-2.2 1L8.9 12.9a3.2 3.2 0 0 0 0-1.8l6.9-4a3 3 0 1 0-.9-2.1c0 .3 0 .5.1.8L8 9.8a3 3 0 1 0 0 4.4l7 4.1-.1.7A3 3 0 1 0 18 16z"/>')
const CAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.9 6c-.2-.6-.8-1-1.4-1h-11c-.7 0-1.2.4-1.4 1L3 12v8c0 .6.5 1 1 1h1c.6 0 1-.4 1-1v-1h12v1c0 .6.5 1 1 1h1c.6 0 1-.4 1-1v-8l-2.1-6zM6.5 16a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zm11 0a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM5 11l1.5-4.5h11L19 11H5z"/></svg>'
const SPOT = svg('<path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.800 7-13a7 7 0 0 0-7-7zm0 9.5A2.500 2.500 0 1 1 12 6.500a2.500 2.500 0 0 1 0 5z"/>')
const GLYPH: Record<PinKind, string> = { airport: PLANE, city: FLAG, stay: BED, place: BED, activity: COMPASS, agency: CAR, spot: SPOT }

const make = (tag: string, className: string, text?: string) => {
  const node = document.createElement(tag)
  node.className = className
  if (text) node.textContent = text
  return node
}

export function createPin(el: HTMLElement, kind: PinKind, onPress: () => void): MapPin {
  // Added, not set: the map keeps a class of its own on its markers.
  el.classList.add('pl-g')
  el.dataset.kind = kind
  const hit = make('button', 'pl-g-hit') as HTMLButtonElement
  hit.type = 'button'
  const pill = make('span', 'pl-g-pill')
  const tail = make('span', 'pl-g-tail')
  tail.innerHTML = '<svg viewBox="0 0 14 8" width="14" height="8" aria-hidden="true"><path d="M0 0 7 7.4 14 0"/></svg>'
  const drop = make('span', 'pl-g-drop')
  drop.innerHTML = `<svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true"><path d="M20 1C9.5 1 1 9.4 1 19.8c0 13.2 14.6 21.6 17.3 30.2a1.8 1.8 0 0 0 3.4 0C24.4 41.4 39 33 39 19.8 39 9.4 30.5 1 20 1z"/></svg><i>${GLYPH[kind]}</i>`
  const name = make('span', 'pl-g-name')
  const check = make('span', 'pl-g-check')
  check.innerHTML = svg('<path d="M9.2 16.6 4.8 12.2l-1.6 1.6 6 6L21 8l-1.6-1.6z"/>')
  hit.append(make('span', 'pl-g-spot'), pill, tail, drop, check, name)
  el.append(hit)
  hit.addEventListener('click', (event) => {
    event.stopPropagation()
    onPress()
  })
  return { el, hit, pill, drop, name, card: null, cardKey: '', w: 0, tagW: 0, nameW: 0, nameH: 0 }
}

export function updatePin(mark: MapPin, pin: Pin) {
  const { el, hit, pill, name } = mark
  pill.innerHTML = `<i>${GLYPH[pin.kind]}</i>`
  let text = 0
  if (pin.label) {
    const label = document.createElement('b')
    label.dir = 'auto'
    label.textContent = pin.label
    pill.append(label)
    text = label.offsetWidth
  }
  hit.setAttribute('aria-label', pin.title)
  hit.setAttribute('aria-pressed', String(Boolean(pin.chosen)))
  el.toggleAttribute('data-chosen', Boolean(pin.chosen))
  el.toggleAttribute('data-plain', Boolean(pin.plain))
  el.toggleAttribute('data-picked', Boolean(pin.picked))
  el.toggleAttribute('data-lit', Boolean(pin.lit))
  el.toggleAttribute('data-soon', Boolean(pin.soon))
  name.replaceChildren()
  if (pin.name) {
    const title = make('b', '', pin.name)
    title.dir = 'auto'
    name.append(title)
    // The drop has no room for a price: it moves under the name.
    const note = pin.note ?? (pin.chosen ? pin.label : '')
    if (note) name.append(make('small', '', note))
  }
  // Icon 24, gap 6 and the paddings of the full tag; the small one is only its price, a size down.
  mark.w = text ? text + 46 : SIGN
  mark.tagW = text ? Math.ceil(text * 0.9) + 20 : SIGN
  mark.nameW = name.offsetWidth
  mark.nameH = name.offsetHeight
}

const hits = (a: Box, b: Box) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t
const shared = (a: Box, b: Box) => (hits(a, b) ? (Math.min(a.r, b.r) - Math.max(a.l, b.l)) * (Math.min(a.b, b.b) - Math.max(a.t, b.t)) : 0)
const around = (x: number, y: number, size: number): Box => ({ l: x - size / 2, r: x + size / 2, t: y - size / 2, b: y + size / 2 })

/** A tag may stand above or below its point and slide along its own tip, which never moves. */
function tagSpots(look: 'price' | 'tag', w: number, x: number, y: number): Spot[] {
  const h = HEIGHT[look]
  const slide = Math.max(0, w / 2 - 13)
  return [false, true].flatMap((down) =>
    [0, 0.5, -0.5, 1, -1].map((part) => {
      const dx = Math.round(part * slide)
      const t = down ? y + TIP : y - TIP - h
      return { look, dx, down, box: { l: x + dx - w / 2 - 1, r: x + dx + w / 2 + 1, t: t - 1, b: t + h + 1 } }
    }),
  )
}

type NameSpot = [side: 'right' | 'left' | 'under', area: Box]

/** A name stands beside its pin, or centred under or over it. */
function nameSpots({ mark: { nameW: w, nameH: h }, x, y }: Placed, { look, box }: Spot): NameSpot[] {
  const mid = look === 'drop' ? y - 31 : (box.t + box.b) / 2
  const rows = { t: mid - h / 2, b: mid + h / 2 }
  const wide = { l: x - w / 2, r: x + w / 2 }
  return [
    ['right', { ...rows, l: box.r + 4, r: box.r + 4 + w }],
    ['left', { ...rows, l: box.l - 4 - w, r: box.l - 4 }],
    ['under', { ...wide, t: box.b + 2, b: box.b + 2 + h }],
    ['under', { ...wide, t: box.t - 2 - h, b: box.t - 2 }],
  ]
}

/** Gives every pin the largest look it has room for, then the names what is left. */
export function settlePins(list: Placed[], screen: Screen, blocked: Box[]) {
  const edge = { l: screen.cover.left + (screen.keys === 'left' ? 54 : 4), r: screen.w - screen.cover.right - (screen.keys === 'right' ? 54 : 4) }
  const seen = (one: Placed) => one.x > screen.cover.left && one.x < screen.w - screen.cover.right && one.y > 0 && one.y < screen.h - screen.cover.bottom
  const rank = ({ pin }: Placed) => (pin.chosen && !pin.plain ? 8 : 0) + (pin.active ? 4 : 0) + (pin.lit ? 2 : 0) + (pin.soon || pin.quiet ? 0 : 1)
  const order = [...list].sort((a, b) => rank(b) - rank(a) || list.indexOf(a) - list.indexOf(b))
  const held = new Map<Placed, Spot>()
  /** Where the name of a chosen place goes: decided first, and prices keep off it. */
  const kept = new Map<Placed, NameSpot>()
  /** Pixels of `box` that something else already covers, or the edge of the screen cuts off. */
  const lost = (box: Box, one: Placed) => {
    let sum = blocked.reduce((all, other) => all + shared(box, other), 0)
    held.forEach((spot, other) => {
      if (other !== one && spot.look !== 'dot') sum += shared(box, spot.box)
    })
    kept.forEach(([, area], other) => {
      if (other !== one) sum += shared(box, area)
    })
    return sum + (seen(one) ? (Math.max(0, edge.l - box.l) + Math.max(0, box.r - edge.r)) * (box.b - box.t) : 0)
  }

  // First a small tag for everyone, so no large one takes a neighbour's price away.
  for (const one of order) {
    const { pin, mark, x, y } = one
    const dot: Spot = { look: 'dot', dx: 0, down: false, box: around(x, y, 14) }
    if (pin.chosen && !pin.plain) {
      const spot: Spot = { look: 'drop', dx: 0, down: false, box: { l: x - DROP.w / 2, r: x + DROP.w / 2, t: y - DROP.h, b: y + 5 } }
      held.set(one, spot)
      if (mark.nameW) {
        // Standing where a price would go costs as much as covering one.
        const taken = (area: Box) => order.filter((other) => other !== one && hits(area, around(other.x, other.y - 12, 30))).length * 600 + Math.max(0, screen.cover.top - area.t) * 100
        const sides = nameSpots(one, spot).map((side) => ({ side, cost: lost(side[1], one) + taken(side[1]) }))
        kept.set(one, sides.reduce((best, next) => (next.cost < best.cost ? next : best)).side)
      }
    } else if (!pin.label) {
      const size = pin.plain ? 22 : SIGN
      const box = around(x, y, size)
      held.set(one, lost(box, one) <= size * size * 0.35 || pin.lit || pin.kind === 'city' || pin.kind === 'airport' ? { look: 'sign', dx: 0, down: false, box } : dot)
    } else {
      let best = { spot: dot, cost: Infinity }
      for (const spot of tagSpots('tag', mark.tagW, x, y)) {
        const cost = lost(spot.box, one)
        if (cost < best.cost) best = { spot, cost }
        if (cost === 0) break
      }
      held.set(one, best.cost <= mark.tagW * HEIGHT.tag * 0.16 || pin.active || pin.lit ? best.spot : dot)
    }
  }
  for (const one of order) {
    if (held.get(one)!.look !== 'tag' || one.pin.quiet) continue
    const spot = tagSpots('price', one.mark.w, one.x, one.y).find(({ box }) => lost(box, one) === 0)
    if (spot) held.set(one, spot)
  }

  const names = [...kept.values()].map(([, area]) => area)
  for (const one of order) {
    const { pin, mark, x, y } = one
    const { look, dx, down, box } = held.get(one)!
    mark.el.dataset.look = look
    mark.el.toggleAttribute('data-down', down)
    mark.el.style.setProperty('--dx', `${dx}px`)
    // The ground the pin stands on, up to where a card begins: it stays under the mouse once the
    // pin has folded away, so opening the card never counts as leaving the pin.
    const ground = REACH + 6
    const l = Math.min(box.l - x, -ground)
    const t = Math.min(box.t - y, -ground)
    mark.el.style.setProperty('--gl', `${Math.round(l)}px`)
    mark.el.style.setProperty('--gt', `${Math.round(t)}px`)
    mark.el.style.setProperty('--gw', `${Math.round(Math.max(box.r - x, ground) - l)}px`)
    mark.el.style.setProperty('--gh', `${Math.round(Math.max(box.b - y, ground) - t)}px`)
    const layer = { drop: 2000, price: 600, tag: 500, sign: 400, dot: 100 }[look]
    mark.el.style.zIndex = String(mark.card ? 3000 : pin.lit ? 1500 : layer + Math.max(0, Math.min(99, Math.round(y / 12))))

    let side = ''
    if (mark.nameW && look !== 'dot' && !(look === 'tag' && pin.quiet)) {
      const free = ([, area]: NameSpot) =>
        area.l > edge.l && area.r < edge.r && area.t > screen.cover.top && !blocked.some((other) => hits(area, other)) && !names.some((other) => hits(area, other)) && ![...held].some(([other, spot]) => other !== one && hits(area, spot.box))
      // A city or airport name is never dropped for crowding: when no spot is fully
      // free it takes the one that overlaps least, clear of the top bar and sheet.
      const spots = nameSpots(one, held.get(one)!)
      const fallback = pin.kind === 'city' || pin.kind === 'airport'
        ? spots.reduce((best, spot) => {
            const cost = ([, area]: NameSpot) =>
              blocked.reduce((all, other) => all + shared(area, other), 0) +
              names.reduce((all, other) => all + shared(area, other), 0) +
              [...held].reduce((all, [other, heldSpot]) => all + (other !== one ? shared(area, heldSpot.box) : 0), 0) +
              (Math.max(0, edge.l - area.l) + Math.max(0, area.r - edge.r)) * (area.b - area.t) +
              Math.max(0, screen.cover.top - area.t) * 100 +
              Math.max(0, area.b - (screen.h - screen.cover.bottom)) * 100
            return cost(spot) < cost(best) ? spot : best
          })
        : undefined
      const found = kept.get(one) ?? spots.find(free) ?? fallback
      if (found) {
        const [key, area] = found
        side = key
        if (!kept.has(one)) names.push(area)
        mark.name.style.left = `${Math.round((area.l + area.r) / 2 - x)}px`
        mark.name.style.top = `${Math.round((area.t + area.b) / 2 - y)}px`
      }
    }
    if (mark.name.dataset.side !== side) mark.name.dataset.side = side
  }
}

/** An open card has taken the place of its pin: only the point is left, and the card points at it. */
const REACH = 16

/** Puts an open card where all of it can be read. False when there is no such place. */
export function placeCard(mark: MapPin, x: number, y: number, { w, h, cover }: Screen): boolean {
  const { card } = mark
  if (!card) return true
  const width = card.offsetWidth
  const height = card.offsetHeight
  const area = { l: cover.left + 10, r: w - cover.right - 10, t: cover.top + 6, b: h - cover.bottom - 8 }
  const above = y - REACH - height
  const below = y + REACH
  const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)))
  let left = clamp(x - width / 2, area.l, area.r - width)
  let top = above
  let fits = x > area.l && x < area.r
  let at = 'above'
  if (above < area.t) {
    if (below + height <= area.b) {
      top = below
      at = 'below'
    } else {
      // Neither above nor below: beside the point when there is room, else as high as it can go.
      top = clamp(y - height / 2, area.t, area.b - height)
      at = 'side'
      if (x + REACH + width <= area.r) left = x + REACH
      else if (x - REACH - width >= area.l) left = x - REACH - width
      else {
        top = above
        at = 'above'
        fits = false
      }
    }
  }
  card.dataset.at = at
  card.style.left = `${Math.round(left - x)}px`
  card.style.top = `${Math.round(top - y)}px`
  // It grows out of its point, and folds back into it.
  card.style.transformOrigin = `${Math.round(x - left)}px ${Math.round(y - top)}px`
  card.style.setProperty('--tip', `${Math.round(clamp(x - left, 24, width - 24))}px`)
  return fits
}

/** How far the map has to move for the card to stand whole above its point. */
export function cardShift(mark: MapPin, x: number, y: number, { w, h, cover }: Screen): [number, number] {
  const { card } = mark
  if (!card) return [0, 0]
  const half = card.offsetWidth / 2
  const tall = REACH + card.offsetHeight
  const midX = Math.max(cover.left + 10 + half, Math.min(x, w - cover.right - 10 - half))
  // When the free band is shorter than card and pin together, the card wins.
  const wantY = Math.max(cover.top + 6 + tall, Math.min(y, h - cover.bottom - 14))
  return [midX - x, wantY - y]
}

export function closeCard(mark: MapPin) {
  const { card, el } = mark
  if (!card) return
  mark.card = null
  mark.cardKey = ''
  el.removeAttribute('data-open')
  card.dataset.leaving = ''
  window.setTimeout(() => card.remove(), 260)
}

export type CardKeys = { choose: () => void; details: (card: HTMLElement) => void; share: () => void; close: () => void; words: { details: string; share: string; close: string } }

export function openCard(mark: MapPin, pin: Pin, keys: CardKeys) {
  if (!pin.card) return closeCard(mark)
  const key = JSON.stringify([pin.card, pin.chosen])
  if (mark.card && mark.cardKey === key) return
  const again = Boolean(mark.card)
  mark.card?.remove()
  mark.cardKey = key
  const card = buildCard(pin, keys)
  // Only its words changed: it must not jump in a second time.
  if (again) card.dataset.still = ''
  mark.card = card
  mark.el.append(card)
  mark.el.setAttribute('data-open', '')
  mark.el.style.zIndex = '3000'
}

function buildCard(pin: Pin, on: CardKeys): HTMLElement {
  const info = pin.card!
  const card = make('div', 'pl-gcard')
  card.setAttribute('role', 'group')
  card.setAttribute('aria-label', info.title)
  // The map listens underneath: what happens on the card stays on the card.
  for (const type of ['click', 'dblclick', 'mousedown', 'touchstart', 'wheel']) card.addEventListener(type, (event) => event.stopPropagation(), { passive: true })

  const photo = make('div', 'pl-gcard-photo')
  const empty = () => {
    photo.dataset.empty = ''
    photo.insertAdjacentHTML('afterbegin', GLYPH[pin.kind])
    if (!info.photos) return
    const link = make('a', 'pl-gcard-photos', info.photos.label) as HTMLAnchorElement
    link.href = info.photos.href
    link.target = '_blank'
    link.rel = 'noreferrer noopener'
    link.title = info.photos.title
    link.setAttribute('aria-label', info.photos.title)
    photo.append(link)
  }
  if (info.imageUrl) {
    const img = document.createElement('img')
    // Some sites only give their pictures to a visitor who does not say where he comes from.
    img.referrerPolicy = 'no-referrer'
    img.src = info.imageUrl
    img.alt = ''
    img.addEventListener('error', () => {
      img.remove()
      empty()
    })
    photo.append(img)
  } else empty()

  const text = make('div', 'pl-gcard-text')
  const title = make('b', '', info.title)
  title.dir = 'auto'
  text.append(title)
  const kind = [info.type, ...(info.facts ?? [])].filter(Boolean).join(' · ') || info.meta
  if (kind) {
    const line = make('small', '', kind)
    line.dir = 'auto'
    text.append(line)
  }
  if (info.price) text.append(make('strong', '', info.price))

  const button = (className: string, label: string, run: () => void) => {
    const key = make('button', className) as HTMLButtonElement
    key.type = 'button'
    key.addEventListener('click', run)
    key.append(make('span', '', label))
    return key
  }
  const keys = make('div', 'pl-gcard-keys')
  const share = button('pl-gcard-share', on.words.share, on.share)
  share.insertAdjacentHTML('afterbegin', SHARE)
  keys.append(share, button('pl-gcard-more', on.words.details, () => on.details(card)))
  if (info.chooseLabel) {
    const choose = button('pl-gcard-choose', info.chooseLabel, on.choose)
    if (pin.chosen) choose.dataset.chosen = ''
    keys.append(choose)
  }
  const shut = make('button', 'pl-gcard-x') as HTMLButtonElement
  shut.type = 'button'
  shut.setAttribute('aria-label', on.words.close)
  shut.title = on.words.close
  shut.innerHTML = svg('<path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/>')
  shut.addEventListener('click', on.close)
  card.append(photo, text, keys, shut)
  return card
}
