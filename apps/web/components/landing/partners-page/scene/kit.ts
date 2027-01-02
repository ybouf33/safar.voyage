import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** One metre is one unit. Every solid is collected by material and drawn in one go, so detail stays cheap. */
export class Kit {
  private bins = new Map<THREE.Material, THREE.BufferGeometry[]>()
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()]

  /** Everything put inside `make` stands at this place, turned by `ry`. */
  at(x: number, y: number, z: number, ry: number, make: () => void, scale = 1) {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(scale, scale, scale))
    this.stack.push(this.stack.at(-1)!.clone().multiply(local))
    make()
    this.stack.pop()
  }

  put(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const local = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))
    const flat = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv'].includes(name)) flat.deleteAttribute(name)
    flat.applyMatrix4(this.stack.at(-1)!.clone().multiply(local))
    const bin = this.bins.get(material)
    if (bin) bin.push(flat)
    else this.bins.set(material, [flat])
  }

  /** A block standing on y, with its surface measured in metres so that no texture stretches. */
  box(material: THREE.Material, w: number, h: number, d: number, x = 0, y = 0, z = 0, ry = 0) {
    const geometry = new THREE.BoxGeometry(w, h, d)
    const uv = geometry.attributes.uv!
    const sides = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]] as const
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = sides[Math.floor(i / 4)]!
      uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v)
    }
    this.put(geometry, material, x, y + h / 2, z, 0, ry)
  }

  pole(material: THREE.Material, r: number, h: number, x = 0, y = 0, z = 0, top = r, sides = 14) {
    this.put(new THREE.CylinderGeometry(top, r, h, sides), material, x, y + h / 2, z)
  }

  ball(material: THREE.Material, r: number, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
    this.put(new THREE.SphereGeometry(r, 18, 12), material, x, y, z, 0, 0, 0, sx, sy, sz)
  }

  /** A turned shape, from its outline as [radius, height] pairs. */
  turned(material: THREE.Material, outline: [number, number][], x = 0, y = 0, z = 0, scale = 1, sides = 28) {
    this.put(new THREE.LatheGeometry(outline.map(([r, h]) => new THREE.Vector2(r, h)), sides), material, x, y, z, 0, 0, 0, scale)
  }

  tube(material: THREE.Material, points: [number, number, number][], r: number, sides = 8) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)))
    this.put(new THREE.TubeGeometry(curve, points.length * 5, r, sides), material)
  }

  build(): THREE.Group {
    const group = new THREE.Group()
    for (const [material, parts] of this.bins) {
      const merged = mergeGeometries(parts, false)
      parts.forEach((part) => part.dispose())
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, material)
      mesh.castShadow = !material.transparent
      mesh.receiveShadow = true
      group.add(mesh)
    }
    this.bins.clear()
    return group
  }
}

/* ---------- Surfaces, painted at start-up: nothing is downloaded ---------- */

/** The same dust and cracks on every visit. */
let seed = 7
export const random = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}
export const between = (a: number, b: number) => a + random() * (b - a)

type Paint = (ctx: CanvasRenderingContext2D, size: number) => void

export function paint(size: number, draw: Paint, metres = 1, colour = true) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  draw(canvas.getContext('2d')!, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(1 / metres, 1 / metres)
  texture.anisotropy = 8
  if (colour) texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

const speckle = (ctx: CanvasRenderingContext2D, size: number, count: number, colours: string[], min: number, max: number, soft = false) => {
  for (let i = 0; i < count; i++) {
    const colour = colours[Math.floor(random() * colours.length)]!
    const r = between(min, max)
    const cx = random() * size
    const cy = random() * size
    // Drawn again past each edge it crosses, so that the seam does not show.
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const x = cx + dx
      const y = cy + dy
      if (x + r < 0 || x - r > size || y + r < 0 || y - r > size) continue
      if (soft) {
        const cloud = ctx.createRadialGradient(x, y, 0, x, y, r)
        cloud.addColorStop(0, colour)
        cloud.addColorStop(1, colour.replace(/[\d.]+\)$/, '0)'))
        ctx.fillStyle = cloud
      } else ctx.fillStyle = colour
      ctx.beginPath()
      ctx.arc(x, y, r, 0, 7)
      ctx.fill()
    }
  }
}

const earthen = (base: string, dark: string, light: string): Paint => (ctx, size) => {
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, 70, [dark, light], size * 0.06, size * 0.2, true)
  speckle(ctx, size, 1600, [dark, light], 0.6, 2.4)
}

const star: Paint = (ctx, size) => {
  const tile = size / 4
  ctx.fillStyle = '#f1e7d6'
  ctx.fillRect(0, 0, size, size)
  const colours = ['#1d6f7c', '#2c56a8', '#23805c', '#c98a2c']
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = (i + 0.5) * tile
    const y = (j + 0.5) * tile
    ctx.fillStyle = colours[(i + j * 3) % 4]!
    for (const turn of [0, Math.PI / 4]) {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(turn)
      ctx.fillRect(-tile * 0.28, -tile * 0.28, tile * 0.56, tile * 0.56)
      ctx.restore()
    }
    ctx.fillStyle = '#f7f0e2'
    ctx.beginPath()
    ctx.arc(x, y, tile * 0.13, 0, 7)
    ctx.fill()
    ctx.fillStyle = '#16314f'
    ctx.save()
    ctx.translate(i * tile, j * tile)
    ctx.rotate(Math.PI / 4)
    ctx.fillRect(-tile * 0.1, -tile * 0.1, tile * 0.2, tile * 0.2)
    ctx.restore()
  }
  ctx.strokeStyle = 'rgba(90, 70, 50, 0.35)'
  ctx.lineWidth = 1.5
  for (let i = 0; i <= 4; i++) {
    ctx.strokeRect(i * tile, -2, 0, size + 4)
    ctx.strokeRect(-2, i * tile, size + 4, 0)
  }
}

const planks = (base: string, dark: string): Paint => (ctx, size) => {
  ctx.fillStyle = base
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = dark
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = between(0.08, 0.3)
    ctx.beginPath()
    const x = random() * size
    ctx.moveTo(x, 0)
    ctx.bezierCurveTo(x + between(-5, 5), size * 0.3, x + between(-5, 5), size * 0.7, x, size)
    ctx.stroke()
  }
  ctx.globalAlpha = 0.75
  ctx.lineWidth = 3
  for (let i = 0; i < 4; i++) ctx.strokeRect((i * size) / 4, -4, 0, size + 8)
  ctx.globalAlpha = 1
}

const rug = (field: string, border: string, line: string): Paint => (ctx, size) => {
  ctx.fillStyle = border
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = field
  ctx.fillRect(size * 0.1, size * 0.1, size * 0.8, size * 0.8)
  ctx.strokeStyle = line
  ctx.lineWidth = size * 0.012
  ctx.strokeRect(size * 0.055, size * 0.055, size * 0.89, size * 0.89)
  const step = size * 0.2
  for (let y = size * 0.2; y < size * 0.85; y += step) for (let x = size * 0.2; x < size * 0.85; x += step) for (const r of [0.42, 0.26, 0.1]) {
    ctx.beginPath()
    ctx.moveTo(x, y - step * r)
    ctx.lineTo(x + step * r, y)
    ctx.lineTo(x, y + step * r)
    ctx.lineTo(x - step * r, y)
    ctx.closePath()
    if (r === 0.26) {
      ctx.fillStyle = border
      ctx.fill()
    }
    ctx.stroke()
  }
  ctx.globalAlpha = 0.12
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = y % 2 ? '#000' : '#fff'
    ctx.fillRect(0, y, size, 1.4)
  }
  ctx.globalAlpha = 1
}

const stripes = (a: string, b: string, n: number): Paint => (ctx, size) => {
  for (let i = 0; i < n * 2; i++) {
    ctx.fillStyle = i % 2 ? a : b
    ctx.fillRect((i * size) / (n * 2), 0, size / (n * 2) + 1, size)
  }
  ctx.globalAlpha = 0.07
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, y, size, 1)
  }
  ctx.globalAlpha = 1
}

/** A palm branch: ribs and leaflets on nothing. */
const branch: Paint = (ctx, size) => {
  ctx.clearRect(0, 0, size, size)
  const mid = size / 2
  ctx.lineCap = 'round'
  for (let x = size * 0.05; x < size * 0.99; x += size * 0.019) {
    const t = x / size
    const long = Math.sin(Math.min(1, t * 1.5 + 0.16) * Math.PI * 0.62) * (1 - Math.max(0, t - 0.6) * 1.7) * mid * 0.95
    for (const side of [-1, 1]) {
      ctx.strokeStyle = ['#4f8a3c', '#3c7434', '#6a9d47', '#2f632f'][Math.floor(random() * 4)]!
      ctx.lineWidth = size * 0.0135
      ctx.beginPath()
      ctx.moveTo(x, mid)
      ctx.quadraticCurveTo(x + long * 0.25, mid + side * long * 0.6, x + long * 0.5, mid + side * long)
      ctx.stroke()
    }
  }
  ctx.strokeStyle = '#a5a256'
  ctx.lineWidth = size * 0.022
  ctx.beginPath()
  ctx.moveTo(0, mid)
  ctx.lineTo(size * 0.97, mid)
  ctx.stroke()
}

/** Turned-wood screen: a grid with round knots, empty between. */
const screen: Paint = (ctx, size) => {
  ctx.clearRect(0, 0, size, size)
  ctx.strokeStyle = ctx.fillStyle = '#6b4226'
  ctx.lineWidth = size * 0.045
  for (let i = 0; i <= 5; i++) {
    const at = (i * size) / 5
    ctx.beginPath()
    ctx.moveTo(at, 0)
    ctx.lineTo(at, size)
    ctx.moveTo(0, at)
    ctx.lineTo(size, at)
    ctx.stroke()
    for (let j = 0; j <= 5; j++) {
      ctx.beginPath()
      ctx.arc(at, (j * size) / 5, size * 0.055, 0, 7)
      ctx.fill()
    }
  }
}

const carved: Paint = (ctx, size) => {
  ctx.fillStyle = '#d99a72'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#8c4f35'
  ctx.lineWidth = size * 0.05
  for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) {
    ctx.beginPath()
    ctx.moveTo((i + 0.5) * size, j * size)
    ctx.quadraticCurveTo((i + 0.95) * size, (j + 0.2) * size, (i + 1) * size, (j + 0.5) * size)
    ctx.quadraticCurveTo((i + 0.95) * size, (j + 0.8) * size, (i + 0.5) * size, (j + 1) * size)
    ctx.quadraticCurveTo((i + 0.05) * size, (j + 0.8) * size, i * size, (j + 0.5) * size)
    ctx.quadraticCurveTo((i + 0.05) * size, (j + 0.2) * size, (i + 0.5) * size, j * size)
    ctx.stroke()
  }
}

const waves: Paint = (ctx, size) => {
  ctx.fillStyle = '#808080'
  ctx.fillRect(0, 0, size, size)
  speckle(ctx, size, 130, ['rgba(255,255,255,0.14)', 'rgba(0,0,0,0.14)'], size * 0.05, size * 0.14, true)
}

export type Look = ReturnType<typeof surfaces>

export function surfaces() {
  const std = (options: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...options })
  const grain = paint(256, earthen('#808080', 'rgba(40,40,40,0.16)', 'rgba(230,230,230,0.16)'), 2.2, false)
  const wall = (base: string, dark: string, light: string) => std({ map: paint(512, earthen(base, dark, light), 5), bumpMap: grain, bumpScale: 1.6, roughness: 0.94 })
  const water = std({ color: '#1fa3ae', roughness: 0.06, metalness: 0.1, bumpMap: paint(256, waves, 2, false), bumpScale: 1.4, envMapIntensity: 1.6 })
  return {
    wall: wall('#c9734f', 'rgba(140,66,42,0.13)', 'rgba(240,172,130,0.13)'),
    wall2: wall('#d88a64', 'rgba(150,76,48,0.12)', 'rgba(250,196,156,0.14)'),
    roof: wall('#e0b08c', 'rgba(150,96,62,0.12)', 'rgba(255,226,196,0.14)'),
    sand: wall('#e3c295', 'rgba(176,130,80,0.13)', 'rgba(255,236,202,0.15)'),
    soil: wall('#a8744c', 'rgba(90,52,30,0.2)', 'rgba(214,158,112,0.2)'),
    soil2: wall('#7c5038', 'rgba(56,30,20,0.24)', 'rgba(160,110,80,0.2)'),
    road: wall('#4a4c55', 'rgba(20,22,30,0.2)', 'rgba(150,152,165,0.12)'),
    paving: std({ map: paint(512, (ctx, size) => {
      earthen('#d6c3a4', 'rgba(140,112,78,0.12)', 'rgba(255,242,220,0.14)')(ctx, size)
      ctx.strokeStyle = 'rgba(112,86,58,0.55)'
      ctx.lineWidth = 3
      for (let row = 0; row < 8; row++) for (let i = 0; i < 4; i++) ctx.strokeRect((i + (row % 2) / 2) * (size / 4), (row * size) / 8, size / 4, size / 8)
    }, 3) }),
    stone: std({ map: paint(256, earthen('#efe1c8', 'rgba(170,140,100,0.12)', 'rgba(255,252,240,0.2)'), 2), roughness: 0.8 }),
    zellige: std({ map: paint(512, star, 1.5), roughness: 0.25, envMapIntensity: 1.2 }),
    carved: std({ map: paint(128, carved, 0.75), bumpMap: paint(128, carved, 0.75, false), bumpScale: 3 }),
    wood: std({ map: paint(256, planks('#8a5632', '#41230f'), 1), roughness: 0.7 }),
    pale: std({ map: paint(256, planks('#c39763', '#6e4a26'), 1), roughness: 0.75 }),
    water,
    glass: std({ color: '#22304a', roughness: 0.08, metalness: 0.5, envMapIntensity: 1.5 }),
    window: std({ color: '#9cc8e6', roughness: 0.05, metalness: 0.35, envMapIntensity: 1.7 }),
    lit: std({ color: '#ffcf86', emissive: '#ffa53c', emissiveIntensity: 1.1 }),
    flame: std({ color: '#ffd28a', emissive: '#ff8a2a', emissiveIntensity: 2.6 }),
    screen: std({ map: paint(256, screen, 0.55), alphaTest: 0.5, side: THREE.DoubleSide }),
    brass: std({ color: '#d2a044', roughness: 0.28, metalness: 0.9 }),
    iron: std({ color: '#23252d', roughness: 0.45, metalness: 0.7 }),
    chrome: std({ color: '#dfe4ee', roughness: 0.16, metalness: 0.95 }),
    rubber: std({ color: '#17181c', roughness: 0.9 }),
    white: std({ color: '#f5f2ea', roughness: 0.75 }),
    china: std({ color: '#fbfaf6', roughness: 0.2, envMapIntensity: 1.1 }),
    bark: std({ map: paint(128, (ctx, size) => {
      ctx.fillStyle = '#8d6a48'
      ctx.fillRect(0, 0, size, size)
      for (let y = 0; y < size; y += size / 8) {
        ctx.fillStyle = '#5c4028'
        ctx.fillRect(0, y, size, size / 30)
        ctx.fillStyle = '#a9855d'
        ctx.fillRect(0, y + size / 30, size, size / 40)
      }
    }, 1) }),
    palm: std({ map: paint(512, branch), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.6 }),
    leaf: std({ color: '#4d7a3a', roughness: 0.8, flatShading: true }),
    leaf2: std({ color: '#7d9450', roughness: 0.8, flatShading: true }),
    cactus: std({ color: '#3f7d55', roughness: 0.65 }),
    bloom: std({ color: '#d32f7c', roughness: 0.7, flatShading: true }),
    clay: std({ color: '#b9552f', roughness: 0.55 }),
    clay2: std({ color: '#7f3a22', roughness: 0.5 }),
    teal: std({ color: '#1b7c86', roughness: 0.3 }),
    ink: std({ color: '#2546d0', roughness: 0.5 }),
    saffron: std({ color: '#e0a021', roughness: 0.95 }),
    paprika: std({ color: '#b8331d', roughness: 0.95 }),
    awning: std({ map: paint(256, stripes('#b92f22', '#f6ecd9', 1), 0.9), side: THREE.DoubleSide }),
    shade: std({ map: paint(256, stripes('#2546d0', '#f6f1e6', 1), 0.9), side: THREE.DoubleSide }),
    canvas: std({ map: paint(512, (ctx, size) => {
      earthen('#f0e4cc', 'rgba(150,120,80,0.1)', 'rgba(255,255,246,0.2)')(ctx, size)
      ctx.fillStyle = '#1d1a20'
      for (let i = 0; i < 26; i++) for (const y of [0.14, 0.86]) {
        ctx.beginPath()
        ctx.moveTo((i + 0.5) * (size / 26), (y - 0.055) * size)
        ctx.lineTo((i + 0.85) * (size / 26), y * size)
        ctx.lineTo((i + 0.5) * (size / 26), (y + 0.055) * size)
        ctx.lineTo((i + 0.15) * (size / 26), y * size)
        ctx.fill()
      }
    }), side: THREE.DoubleSide }),
    rugRed: std({ map: paint(512, rug('#a62a25', '#1d4b52', '#f0d9a8')), roughness: 1 }),
    rugBlue: std({ map: paint(512, rug('#23407f', '#8f2a2a', '#f2dcb0')), roughness: 1 }),
    camel: std({ color: '#c89a63', roughness: 0.95 }),
  }
}
