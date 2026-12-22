/**
 * Splits a landscape photo into the layers the landing hero moves apart, so the city name can
 * stand between the sky and the skyline:
 *
 *   sky    the sky alone, painted in behind the skyline, the plane and the birds
 *   land   everything that stands on the ground, cut out with soft edges
 *   plane  the aircraft with its contrail (empty when the photo has none)
 *   birds  the flock (empty when the photo has none)
 *
 * It works from the picture itself: nothing is stored per photo, so a slide added in the admin
 * gets its layers the first time it is shown. Pure functions on raw pixels, no dependency.
 */

export type LayerName = 'sky' | 'land' | 'plane' | 'birds'

/** Three interleaved bytes for the sky, four (with alpha) for the cut-outs. */
export type PhotoLayers = {
  width: number
  height: number
  sky: Uint8Array
  land: Uint8Array
  plane: Uint8Array
  birds: Uint8Array
  hasPlane: boolean
  hasBirds: boolean
  /** Share of the photo that is open sky. Under about 12% there is nothing to stand a title in. */
  skyShare: number
}

const WORK_WIDTH = 836

const clampIndex = (value: number, max: number) => (value < 0 ? 0 : value > max ? max : value)

/** Box blur of one channel, edges repeated. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h)
  const out = new Float32Array(w * h)
  const n = 2 * r + 1
  for (let y = 0; y < h; y++) {
    const row = y * w
    let sum = 0
    for (let x = -r; x <= r; x++) sum += src[row + clampIndex(x, w - 1)]!
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / n
      sum += src[row + clampIndex(x + r + 1, w - 1)]! - src[row + clampIndex(x - r, w - 1)]!
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0
    for (let y = -r; y <= r; y++) sum += tmp[clampIndex(y, h - 1) * w + x]!
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n
      sum += tmp[clampIndex(y + r + 1, h - 1) * w + x]! - tmp[clampIndex(y - r, h - 1) * w + x]!
    }
  }
  return out
}

/** Chamfer distance, in pixels, to the nearest set pixel of the mask. */
function distanceTo(mask: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h)
  const far = 1e6
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 0 : far
  const D = Math.SQRT2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      let v = d[i]!
      if (x > 0) v = Math.min(v, d[i - 1]! + 1)
      if (y > 0) {
        v = Math.min(v, d[i - w]! + 1)
        if (x > 0) v = Math.min(v, d[i - w - 1]! + D)
        if (x < w - 1) v = Math.min(v, d[i - w + 1]! + D)
      }
      d[i] = v
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x
      let v = d[i]!
      if (x < w - 1) v = Math.min(v, d[i + 1]! + 1)
      if (y < h - 1) {
        v = Math.min(v, d[i + w]! + 1)
        if (x < w - 1) v = Math.min(v, d[i + w + 1]! + D)
        if (x > 0) v = Math.min(v, d[i + w - 1]! + D)
      }
      d[i] = v
    }
  }
  return d
}

/** Fills the unknown pixels (weight 0) smoothly from the known ones, coarse to fine. */
function pullPush(channels: Float32Array[], weight: Float32Array, w: number, h: number): Float32Array[] {
  if (w <= 2 || h <= 2) {
    return channels.map((channel) => {
      let sum = 0
      let total = 0
      for (let i = 0; i < w * h; i++) {
        sum += channel[i]! * weight[i]!
        total += weight[i]!
      }
      return new Float32Array(w * h).fill(total > 0 ? sum / total : 128)
    })
  }
  const cw = (w + 1) >> 1
  const ch = (h + 1) >> 1
  const cWeight = new Float32Array(cw * ch)
  const cChannels = channels.map(() => new Float32Array(cw * ch))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const wi = weight[i]!
      if (wi === 0) continue
      const c = (y >> 1) * cw + (x >> 1)
      cWeight[c] = cWeight[c]! + wi
      for (let k = 0; k < channels.length; k++) cChannels[k]![c] = cChannels[k]![c]! + channels[k]![i]! * wi
    }
  }
  for (let c = 0; c < cw * ch; c++) {
    const total = cWeight[c]!
    if (total > 0) for (let k = 0; k < channels.length; k++) cChannels[k]![c] = cChannels[k]![c]! / total
    cWeight[c] = Math.min(1, total)
  }
  const coarse = pullPush(cChannels, cWeight, cw, ch)
  return channels.map((channel, k) => {
    const out = new Float32Array(w * h)
    const from = coarse[k]!
    for (let y = 0; y < h; y++) {
      const fy = (y - 0.5) / 2
      const y0 = clampIndex(Math.floor(fy), ch - 1)
      const y1 = clampIndex(y0 + 1, ch - 1)
      const ty = Math.min(1, Math.max(0, fy - y0))
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        const wi = weight[i]!
        if (wi >= 1) {
          out[i] = channel[i]!
          continue
        }
        const fx = (x - 0.5) / 2
        const x0 = clampIndex(Math.floor(fx), cw - 1)
        const x1 = clampIndex(x0 + 1, cw - 1)
        const tx = Math.min(1, Math.max(0, fx - x0))
        const top = from[y0 * cw + x0]! * (1 - tx) + from[y0 * cw + x1]! * tx
        const bottom = from[y1 * cw + x0]! * (1 - tx) + from[y1 * cw + x1]! * tx
        const smooth = top * (1 - ty) + bottom * ty
        out[i] = channel[i]! * wi + smooth * (1 - wi)
      }
    }
    return out
  })
}

type Component = { id: number; area: number; x0: number; x1: number; y0: number; y1: number }

/** Connected groups (8 neighbours) of the set pixels. */
function components(mask: Uint8Array, w: number, h: number): { labels: Int32Array; list: Component[] } {
  const labels = new Int32Array(w * h)
  const queue = new Int32Array(w * h)
  const list: Component[] = []
  for (let seed = 0; seed < w * h; seed++) {
    if (!mask[seed] || labels[seed]) continue
    const id = list.length + 1
    const found: Component = { id, area: 0, x0: w, x1: 0, y0: h, y1: 0 }
    let head = 0
    let tail = 0
    queue[tail++] = seed
    labels[seed] = id
    while (head < tail) {
      const i = queue[head++]!
      const x = i % w
      const y = (i / w) | 0
      found.area++
      if (x < found.x0) found.x0 = x
      if (x > found.x1) found.x1 = x
      if (y < found.y0) found.y0 = y
      if (y > found.y1) found.y1 = y
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy
        if (ny < 0 || ny >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          if (nx < 0 || nx >= w) continue
          const k = ny * w + nx
          if (mask[k] && !labels[k]) {
            labels[k] = id
            queue[tail++] = k
          }
        }
      }
    }
    list.push(found)
  }
  return { labels, list }
}

/**
 * The open sky, grown from the top edge: a neighbour joins when its colour is close and no
 * outline lies between. Works on a small, slightly blurred copy, so grain does not stop it.
 */
function growSky(
  r: Float32Array,
  g: Float32Array,
  b: Float32Array,
  w: number,
  h: number,
): { sky: Uint8Array; edge: Float32Array } {
  const edge = new Float32Array(w * h)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      const across =
        Math.abs(r[i + 1]! - r[i - 1]!) + Math.abs(g[i + 1]! - g[i - 1]!) + Math.abs(b[i + 1]! - b[i - 1]!)
      const along =
        Math.abs(r[i + w]! - r[i - w]!) + Math.abs(g[i + w]! - g[i - w]!) + Math.abs(b[i + w]! - b[i - w]!)
      edge[i] = Math.max(across, along)
    }
  }
  const grow = (limit: number) => {
    const sky = new Uint8Array(w * h)
    const queue = new Int32Array(w * h)
    let head = 0
    let tail = 0
    for (let x = 0; x < w; x++) {
      sky[x] = 1
      queue[tail++] = x
    }
    while (head < tail) {
      const i = queue[head++]!
      const x = i % w
      const y = (i / w) | 0
      for (let n = 0; n < 4; n++) {
        const k = n === 0 ? (x > 0 ? i - 1 : -1) : n === 1 ? (x < w - 1 ? i + 1 : -1) : n === 2 ? i - w : y < limit ? i + w : -1
        if (k < 0 || sky[k]) continue
        const step = Math.max(Math.abs(r[k]! - r[i]!), Math.abs(g[k]! - g[i]!), Math.abs(b[k]! - b[i]!))
        if (step < 9 && edge[k]! < 26) {
          sky[k] = 1
          queue[tail++] = k
        }
      }
    }
    return sky
  }
  const lowest = Math.floor(h * 0.68)
  const sky = grow(lowest)
  // A sea horizon is one level line where the brightness steps the same way all along. Where the
  // glare hides part of it the sky leaks into the water, so find that row and stop above it.
  // Streaks of cloud are level too, but lighter in one place and darker in the next.
  const light = (i: number) => 0.299 * r[i]! + 0.587 * g[i]! + 0.114 * b[i]!
  for (let y = Math.floor(h * 0.42); y < lowest; y++) {
    let open = 0
    let lighter = 0
    let darker = 0
    for (let x = 0; x < w; x++) {
      if (!sky[(y - 5) * w + x]) continue
      open++
      const step = light((y + 1) * w + x) - light((y - 1) * w + x)
      if (step > 5) lighter++
      else if (step < -5) darker++
    }
    if (open > w * 0.12 && Math.max(lighter, darker) / open > 0.68) return { sky: grow(y - 1), edge }
  }
  return { sky, edge }
}

/**
 * Hands back to the sky what only looks solid: a cloud rim that happens to touch a tower. What
 * stands on the ground has ground under it all the way down. What overhangs (a palm crown, a
 * dome) has hard outlines. A cloud has neither.
 */
function dropClouds(sky: Uint8Array, edge: Float32Array, w: number, h: number) {
  const from = Math.floor(h * 0.72)
  const loose = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    let gap = 0
    for (let y = from; y >= 0; y--) {
      const i = y * w + x
      if (sky[i]) gap++
      else if (gap > 1) loose[i] = 1
    }
  }
  const reach = 2
  for (let y = 0; y < from; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!loose[i]) continue
      let strongest = 0
      for (let dy = -reach; dy <= reach; dy++) {
        for (let dx = -reach; dx <= reach; dx++) {
          const k = clampIndex(y + dy, h - 1) * w + clampIndex(x + dx, w - 1)
          if (edge[k]! > strongest) strongest = edge[k]!
        }
      }
      if (strongest < 78) loose[i] = 2
    }
  }
  for (let i = 0; i < w * h; i++) if (loose[i] === 2) sky[i] = 1
}

export function splitPhoto(px: Uint8Array | Uint8ClampedArray, W: number, H: number, channelsIn: 3 | 4): PhotoLayers {
  const N = W * H
  const R = new Float32Array(N)
  const G = new Float32Array(N)
  const B = new Float32Array(N)
  for (let i = 0, j = 0; i < N; i++, j += channelsIn) {
    R[i] = px[j]!
    G[i] = px[j + 1]!
    B[i] = px[j + 2]!
  }

  // --- 1. Find the sky on a small copy.
  const w = Math.min(WORK_WIDTH, W)
  const h = Math.round((H * w) / W)
  const shrink = (channel: Float32Array) => {
    const small = new Float32Array(w * h)
    for (let y = 0; y < h; y++) {
      const y0 = Math.floor((y * H) / h)
      const y1 = Math.max(y0 + 1, Math.floor(((y + 1) * H) / h))
      for (let x = 0; x < w; x++) {
        const x0 = Math.floor((x * W) / w)
        const x1 = Math.max(x0 + 1, Math.floor(((x + 1) * W) / w))
        let sum = 0
        let n = 0
        for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
          sum += channel[yy * W + xx]!
          n++
        }
        small[y * w + x] = sum / n
      }
    }
    return boxBlur(small, w, h, 1)
  }
  const r = shrink(R)
  const g = shrink(G)
  const b = shrink(B)
  const { sky, edge } = growSky(r, g, b, w, h)
  dropClouds(sky, edge, w, h)
  let open = 0
  for (let i = 0; i < w * h; i++) open += sky[i]!

  // --- 2. Sort what is not sky: the ground, the plane, the birds, and cloud rims (back to sky).
  const solid = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) solid[i] = sky[i] ? 0 : 1
  const { labels, list } = components(solid, w, h)
  const LAND = 1
  const PLANE = 2
  const BIRD = 3
  const kind = new Uint8Array(list.length + 1)
  const luma = (i: number) => 0.299 * r[i]! + 0.587 * g[i]! + 0.114 * b[i]!
  const skyBlur = {
    r: boxBlur(r, w, h, 14),
    g: boxBlur(g, w, h, 14),
    b: boxBlur(b, w, h, 14),
  }
  const contrast = new Float32Array(list.length + 1)
  const darkness = new Float32Array(list.length + 1)
  const signed = new Float32Array(list.length + 1)
  for (let i = 0; i < w * h; i++) {
    const id = labels[i]!
    if (!id) continue
    const around = 0.299 * skyBlur.r[i]! + 0.587 * skyBlur.g[i]! + 0.114 * skyBlur.b[i]!
    const difference = luma(i) - around
    contrast[id] = contrast[id]! + Math.abs(difference)
    signed[id] = signed[id]! + difference
    darkness[id] = Math.min(darkness[id]!, difference)
  }
  let plane: Component | null = null
  for (const item of list) {
    const reachesGround = item.y1 >= h * 0.72
    if (reachesGround) {
      kind[item.id] = LAND
      continue
    }
    const cx = (item.x0 + item.x1) / 2 / w
    const cy = (item.y0 + item.y1) / 2 / h
    const mean = contrast[item.id]! / item.area
    if (cx > 0.06 && cx < 0.6 && cy > 0.06 && cy < 0.42 && mean > 14 && darkness[item.id]! < -34 && item.area > w * h * 0.0006) {
      if (!plane || item.area > plane.area) plane = item
    }
  }
  if (plane) kind[plane.id] = PLANE
  let birds = 0
  for (const item of list) {
    if (kind[item.id]) continue
    const wide = (item.x1 - item.x0 + 1) / w
    const tall = (item.y1 - item.y0 + 1) / h
    const cy = (item.y0 + item.y1) / 2 / h
    const mean = signed[item.id]! / item.area
    if (wide < 0.03 && tall < 0.025 && item.area > 5 && cy < 0.5 && darkness[item.id]! < -40 && mean < -12) {
      kind[item.id] = BIRD
      birds++
    }
  }

  // --- 3. The contrail: a straight, bright streak behind the tail. Fit its line.
  let trail: { x0: number; x1: number; slope: number; at: number } | null = null
  if (plane) {
    const x1 = plane.x0 + Math.round((plane.x1 - plane.x0) * 0.2)
    let sw = 0
    let sx = 0
    let sy = 0
    let sxx = 0
    let sxy = 0
    let first = x1
    for (let x = Math.max(2, x1 - Math.round(w * 0.32)); x < x1; x++) {
      for (let y = plane.y0; y < Math.min(h - 1, plane.y1 + Math.round(h * 0.16)); y++) {
        const i = y * w + x
        const lift = luma(i) - (0.299 * skyBlur.r[i]! + 0.587 * skyBlur.g[i]! + 0.114 * skyBlur.b[i]!)
        if (lift < 7) continue
        // Clouds are broad; the trail is a thin line, so ask for darker sky just above and below.
        const above = luma(Math.max(0, y - 7) * w + x)
        const below = luma(Math.min(h - 1, y + 7) * w + x)
        if (luma(i) - above < 6 || luma(i) - below < 6) continue
        sw += lift
        sx += lift * x
        sy += lift * y
        sxx += lift * x * x
        sxy += lift * x * y
        if (x < first) first = x
      }
    }
    const spread = sw * sxx - sx * sx
    if (sw > 400 && spread > 0) {
      const slope = (sw * sxy - sx * sy) / spread
      if (slope < 0.02 && slope > -0.7) trail = { x0: first - 6, x1, slope, at: (sy - slope * sx) / sw }
    }
  }

  // --- 4. Back to full size: which pixels each layer may use.
  const scale = W / w
  const at = (x: number, y: number) => Math.min(h - 1, (y / scale) | 0) * w + Math.min(w - 1, (x / scale) | 0)
  const landMask = new Uint8Array(N)
  const flyMask = new Uint8Array(N)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = kind[labels[at(x, y)]!]!
      const i = y * W + x
      if (k === LAND) landMask[i] = 1
      else if (k === PLANE) flyMask[i] = PLANE
      else if (k === BIRD) flyMask[i] = BIRD
    }
  }
  const trailBand = new Uint8Array(N)
  if (trail) {
    const half = H * 0.013
    for (let x = Math.max(0, Math.floor(trail.x0 * scale)); x < Math.min(W, trail.x1 * scale); x++) {
      const centre = (trail.at + trail.slope * (x / scale)) * scale
      for (let y = Math.max(0, Math.floor(centre - half)); y <= Math.min(H - 1, centre + half); y++) trailBand[y * W + x] = 1
    }
  }

  const notLand = new Uint8Array(N)
  for (let i = 0; i < N; i++) notLand[i] = landMask[i] ? 0 : 1
  const toLand = distanceTo(landMask, W, H)
  const intoLand = distanceTo(notLand, W, H)
  const planeOnly = new Uint8Array(N)
  const birdOnly = new Uint8Array(N)
  for (let i = 0; i < N; i++) {
    if (flyMask[i] === PLANE) planeOnly[i] = 1
    else if (flyMask[i] === BIRD) birdOnly[i] = 1
  }
  const toPlane = plane ? distanceTo(planeOnly, W, H) : null
  const toBird = birds ? distanceTo(birdOnly, W, H) : null

  // --- 5. The sky, painted in wherever something stands in front of it.
  const known = new Float32Array(N)
  const reach = Math.max(4, W / 260)
  for (let i = 0; i < N; i++) {
    const near = Math.min(toLand[i]!, toPlane ? toPlane[i]! : 1e6, toBird ? toBird[i]! : 1e6)
    known[i] = trailBand[i] ? 0 : near <= reach ? 0 : near < reach * 2.5 ? (near - reach) / (reach * 1.5) : 1
  }
  const [SR, SG, SB] = pullPush([R, G, B], known, W, H) as [Float32Array, Float32Array, Float32Array]

  /** How far each pixel's colour is from the sky behind it. */
  const far = new Float32Array(N)
  for (let i = 0; i < N; i++) {
    const dr = R[i]! - SR[i]!
    const dg = G[i]! - SG[i]!
    const db = B[i]! - SB[i]!
    far[i] = Math.sqrt(dr * dr + dg * dg + db * db)
  }

  // --- 6. Soft edges. Around an outline each pixel is a mix of the sky behind it and the object:
  // take the most object-like colour nearby, measure where the pixel sits between the two, and
  // remove the sky from its colour so no bright fringe is left when something else is behind.
  const cut = (inside: (i: number) => number, radius: number): Uint8Array => {
    const out = new Uint8Array(N * 4)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const state = inside(i)
        if (state < 0) continue
        const o = i * 4
        if (state > 0) {
          out[o] = R[i]!
          out[o + 1] = G[i]!
          out[o + 2] = B[i]!
          out[o + 3] = 255
          continue
        }
        let best = i
        let bestFar = far[i]!
        for (let dy = -radius; dy <= radius; dy++) {
          const yy = y + dy
          if (yy < 0 || yy >= H) continue
          for (let dx = -radius; dx <= radius; dx++) {
            const xx = x + dx
            if (xx < 0 || xx >= W) continue
            const k = yy * W + xx
            if (far[k]! > bestFar && inside(k) >= 0) {
              bestFar = far[k]!
              best = k
            }
          }
        }
        if (bestFar < 15) {
          // No outline here: haze on the horizon. Follow the mask.
          if (landMask[i]) {
            out[o] = R[i]!
            out[o + 1] = G[i]!
            out[o + 2] = B[i]!
            out[o + 3] = 255
          }
          continue
        }
        const fr = R[best]! - SR[best]!
        const fg = G[best]! - SG[best]!
        const fb = B[best]! - SB[best]!
        const cr = R[i]! - SR[i]!
        const cg = G[i]! - SG[i]!
        const cb = B[i]! - SB[i]!
        let alpha = (cr * fr + cg * fg + cb * fb) / (fr * fr + fg * fg + fb * fb)
        // The furthest colour is an extreme (a highlight, a deep shadow): plain object pixels
        // sit a little short of it and are still solid.
        alpha = Math.min(1, Math.max(0, (alpha - 0.08) / 0.52))
        if (alpha < 0.03) continue
        out[o] = Math.min(255, Math.max(0, SR[i]! + cr / alpha))
        out[o + 1] = Math.min(255, Math.max(0, SG[i]! + cg / alpha))
        out[o + 2] = Math.min(255, Math.max(0, SB[i]! + cb / alpha))
        out[o + 3] = Math.round(alpha * 255)
      }
    }
    return out
  }

  // Past the outline itself, only what is plainly sky seen through leaves or an arch may stay open.
  // Without that, towers in the haze would let the name shine through them.
  const deep = W / 80
  const horizon = H * 0.66
  const land = cut((i) => {
    if (landMask[i]) return intoLand[i]! > deep || i / W > horizon || (intoLand[i]! > 2.5 && far[i]! > 24) ? 1 : 0
    return toLand[i]! <= 3 ? 0 : -1
  }, 4)

  // Specks: a few loose pixels left hanging in the sky after the soft cut.
  const kept = new Uint8Array(N)
  for (let i = 0; i < N; i++) kept[i] = land[i * 4 + 3]! > 60 ? 1 : 0
  const groups = components(kept, W, H)
  for (let i = 0; i < N; i++) {
    const id = groups.labels[i]!
    if (id && groups.list[id - 1]!.y1 < H * 0.7) land[i * 4 + 3] = 0
  }

  const empty = new Uint8Array(N * 4)
  const planeLayer = toPlane ? cut((i) => (toPlane[i]! <= 3 || trailBand[i] ? 0 : -1), 5) : empty
  const birdLayer = toBird ? cut((i) => (toBird[i]! <= 3 ? 0 : -1), 4) : empty
  // A bird is a dark mark. Anything lighter that came along with it is a wisp of cloud.
  if (toBird) {
    for (let i = 0; i < N; i++) {
      if (!birdLayer[i * 4 + 3]) continue
      const darker = SR[i]! + SG[i]! + SB[i]! - R[i]! - G[i]! - B[i]!
      if (darker < 45) birdLayer[i * 4 + 3] = 0
    }
  }

  if (trail && toPlane) {
    // The streak is a glow, not an object: white, as strong as it is brighter than the sky,
    // fading out towards its end.
    const from = Math.max(0, trail.x0 * scale)
    const to = trail.x1 * scale
    const half = H * 0.013
    for (let y = 0; y < H; y++) {
      for (let x = Math.floor(from); x < to; x++) {
        const i = y * W + x
        if (!trailBand[i] || toPlane[i]! <= 3) continue
        const lift = R[i]! - SR[i]! + (G[i]! - SG[i]!) + (B[i]! - SB[i]!)
        const room = 765 - (SR[i]! + SG[i]! + SB[i]!)
        const centre = (trail.at + trail.slope * (x / scale)) * scale
        const across = Math.max(0, 1 - Math.pow(Math.abs(y - centre) / half, 4))
        const along = Math.min(1, (x - from) / ((to - from) * 0.35))
        const alpha = Math.min(1, Math.max(0, (lift - 8) / Math.max(60, room))) * across * along
        const o = i * 4
        planeLayer[o] = 255
        planeLayer[o + 1] = 252
        planeLayer[o + 2] = 246
        planeLayer[o + 3] = Math.round(alpha * 255)
      }
    }
  }

  const skyLayer = new Uint8Array(N * 3)
  for (let i = 0, o = 0; i < N; i++, o += 3) {
    skyLayer[o] = SR[i]!
    skyLayer[o + 1] = SG[i]!
    skyLayer[o + 2] = SB[i]!
  }

  return {
    width: W,
    height: H,
    sky: skyLayer,
    land,
    plane: planeLayer,
    birds: birdLayer,
    hasPlane: Boolean(plane),
    hasBirds: birds > 0,
    skyShare: open / (w * h),
  }
}
