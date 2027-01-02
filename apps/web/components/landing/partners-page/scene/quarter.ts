import * as THREE from 'three'
import { between, Kit, random, type Look } from './kit'

/** The quarter in metres, its middle at 0: x to the right, z towards the viewer. */

const TAU = Math.PI * 2

/** An opening with a horseshoe head. */
function arch(w: number, h: number, shape: THREE.Path = new THREE.Shape()) {
  const r = w * 0.56
  const drop = Math.sqrt(r * r - (w * w) / 4)
  const lean = Math.asin(drop / r)
  const c = h - r
  shape.moveTo(-w / 2, 0)
  shape.lineTo(-w / 2, c - drop)
  shape.absarc(0, c, r, Math.PI + lean, -lean, true)
  shape.lineTo(w / 2, 0)
  shape.lineTo(-w / 2, 0)
  return shape
}

function frame(w: number, h: number, band: number, depth: number) {
  const shape = arch(w + band * 2, h + band) as THREE.Shape
  shape.holes.push(arch(w, h, new THREE.Path()) as THREE.Path)
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14 })
}

export function buildQuarter(m: Look) {
  const window = (k: Kit, x: number, y: number, z: number, ry: number, { w = 0.85, h = 1.55, lit = false } = {}) =>
    k.at(x, y, z, ry, () => {
      k.put(new THREE.ShapeGeometry(arch(w, h) as THREE.Shape, 14), lit ? m.lit : m.glass, 0, 0, 0.02)
      k.put(new THREE.ShapeGeometry(arch(w, h) as THREE.Shape, 14), m.screen, 0, 0, 0.07)
      k.put(frame(w, h, 0.13, 0.13), m.stone)
      k.box(m.stone, w + 0.5, 0.11, 0.3, 0, -0.11, 0.1)
    })

  const lantern = (k: Kit, x: number, y: number, z: number, s = 1) =>
    k.at(x, y, z, 0, () => {
      k.put(new THREE.ConeGeometry(0.2, 0.2, 6), m.brass, 0, 0.3, 0)
      k.pole(m.flame, 0.12, 0.28, 0, -0.08, 0, 0.14, 6)
      for (let i = 0; i < 6; i++) k.pole(m.brass, 0.014, 0.3, Math.cos((i * TAU) / 6) * 0.15, -0.09, Math.sin((i * TAU) / 6) * 0.15, 0.014, 4)
      k.pole(m.brass, 0.1, 0.05, 0, -0.13, 0, 0.17, 6)
    }, s)

  const palm = (k: Kit, x: number, z: number, h: number, lean = 0.5, y = 0) => {
    const turn = random() * TAU
    k.at(x, y, z, turn, () => {
      k.tube(m.bark, [[0, 0, 0], [lean * 0.15, h * 0.35, 0], [lean * 0.5, h * 0.7, 0], [lean, h, 0]], 0.17, 9)
      k.ball(m.bark, 0.3, lean, h, 0, 1, 0.9, 1)
      for (let i = 0; i < 17; i++) {
        const blade = new THREE.PlaneGeometry(2.9, 1.15, 10, 2)
        const at = blade.attributes.position!
        const rise = i < 6 ? between(0.75, 1.05) : between(0.1, 0.55)
        for (let v = 0; v < at.count; v++) {
          const along = at.getX(v) + 1.45
          const t = along / 2.9
          at.setXYZ(v, along * (1 - t * 0.12), rise * along - 0.36 * along * along - Math.abs(at.getY(v)) * 0.4, at.getY(v))
        }
        blade.computeVertexNormals()
        k.put(blade, m.palm, lean, h + 0.12, 0, 0, i * 2.4 + between(-0.2, 0.2), 0, between(0.62, 0.8))
      }
      for (let i = 0; i < 9; i++) k.ball(m.clay, 0.07, lean + Math.cos(i) * 0.3, h - 0.25 - (i % 3) * 0.12, Math.sin(i) * 0.3)
    })
  }

  const bush = (k: Kit, x: number, y: number, z: number, r: number, leaf: THREE.Material = m.leaf, flowers = false) => {
    for (let i = 0; i < 6; i++) {
      const clump = new THREE.IcosahedronGeometry(r * between(0.45, 0.72), 1)
      k.put(clump, leaf, x + between(-0.5, 0.5) * r, y + r * between(0.35, 0.95), z + between(-0.5, 0.5) * r, random() * 3, random() * 3)
    }
    if (flowers) for (let i = 0; i < 20; i++) {
      const a = random() * TAU
      const up = between(0.25, 1.25)
      k.put(new THREE.IcosahedronGeometry(r * between(0.09, 0.17), 0), m.bloom, x + Math.cos(a) * r * 0.85, y + r * up, z + Math.sin(a) * r * 0.85)
    }
  }

  const pot = (k: Kit, x: number, y: number, z: number, s = 1, glaze: THREE.Material = m.clay, plant: 'bush' | 'cactus' | 'none' = 'bush') => {
    k.turned(glaze, [[0, 0], [0.2, 0], [0.34, 0.24], [0.36, 0.42], [0.27, 0.58], [0.32, 0.64], [0.27, 0.64], [0.22, 0.54], [0, 0.54]], x, y, z, s, 18)
    if (plant === 'bush') bush(k, x, y + 0.5 * s, z, 0.42 * s, random() > 0.5 ? m.leaf : m.leaf2)
    if (plant === 'cactus') for (const [dx, dz, h] of [[0, 0, 0.95], [0.14, 0.05, 0.55], [-0.13, 0.04, 0.7]] as const) k.put(new THREE.CapsuleGeometry(0.08 * s, h * s, 5, 9), m.cactus, x + dx * s, y + (0.5 + h / 2) * s, z + dz * s)
  }

  const rock = (k: Kit, x: number, z: number, r: number) => k.put(new THREE.DodecahedronGeometry(r, 0), m.soil, x, r * 0.3, z, random() * 3, random() * 3, 0, 1, 0.7, 1)

  const lamp = (k: Kit, x: number, z: number, ry: number) =>
    k.at(x, 0, z, ry, () => {
      k.pole(m.iron, 0.14, 0.3)
      k.pole(m.iron, 0.055, 3.5, 0, 0.3)
      k.tube(m.iron, [[0, 3.7, 0], [0.3, 4.05, 0], [0.75, 4.0, 0], [0.85, 3.78, 0]], 0.035, 6)
      lantern(k, 0.85, 3.4, 0, 1.25)
    })

  const cushion = (k: Kit, material: THREE.Material, x: number, y: number, z: number, r = 0.34) => k.turned(material, [[0, 0], [r * 0.9, 0.02], [r * 1.05, 0.16], [r * 0.9, 0.31], [0, 0.35]], x, y, z, 1, 20)

  /** A car, its nose towards +x. */
  const car = (k: Kit, body: THREE.Material, van = false) => {
    const long = van ? 4.9 : 4.2
    const roof = van ? 1.95 : 1.5
    const half = long / 2
    const wheels = [-half + 0.85, half - 0.85] as const
    const hull = new THREE.Shape()
    hull.moveTo(-half, 0.34)
    for (const x of wheels) {
      hull.lineTo(x - 0.43, 0.34)
      hull.absarc(x, 0.34, 0.43, Math.PI, 0, true)
    }
    hull.lineTo(half, 0.34)
    hull.quadraticCurveTo(half + 0.06, 0.68, half - 0.08, 0.8)
    hull.quadraticCurveTo(half - 0.5, 0.95, half - (van ? 0.8 : 1.15), 0.98)
    hull.lineTo(-half + 0.1, 0.98)
    hull.quadraticCurveTo(-half - 0.06, 0.7, -half, 0.34)
    k.put(new THREE.ExtrudeGeometry(hull, { depth: 1.58, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.08, bevelSegments: 3, curveSegments: 14 }), body, 0, 0, -0.79)
    const cabin = (inset: number) => {
      const shape = new THREE.Shape()
      const front = half - (van ? 0.85 : 1.25) - inset
      const back = -half + 0.22 + inset
      shape.moveTo(back, 0.95)
      shape.lineTo(back + (van ? 0.08 : 0.3), roof - 0.1)
      shape.quadraticCurveTo(back + 0.35, roof, back + 0.6, roof)
      shape.lineTo(front - 0.95, roof)
      shape.quadraticCurveTo(front - 0.7, roof, front - 0.55, roof - 0.14)
      shape.lineTo(front, 0.95)
      return shape
    }
    k.put(new THREE.ExtrudeGeometry(cabin(0), { depth: 1.34, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.06, bevelSegments: 2 }), m.glass, 0, 0, -0.67)
    k.box(body, long - (van ? 2.35 : 2.75), 0.07, 1.42, van ? -0.42 : -0.5, roof - 0.005)
    for (const z of [-0.735, 0.735]) for (const x of van ? [-1.9, -0.75, 0.55] : [-1.3, -0.25]) k.box(body, 0.09, roof - 0.96, 0.03, x, 0.96, z)
    for (const x of wheels) for (const z of [-0.77, 0.77]) {
      k.put(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 22), m.rubber, x, 0.35, z, Math.PI / 2)
      k.put(new THREE.CylinderGeometry(0.22, 0.22, 0.26, 10), m.chrome, x, 0.35, z, Math.PI / 2)
      k.put(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 8), m.iron, x, 0.35, z, Math.PI / 2)
    }
    for (const z of [-0.6, 0.6]) {
      k.ball(m.lit, 0.13, half - 0.03, 0.72, z, 0.6, 0.8, 1.3)
      k.box(m.paprika, 0.05, 0.16, 0.26, -half - 0.05, 0.7, z)
      k.box(body, 0.14, 0.11, 0.17, half - (van ? 1.15 : 1.5), 1.02, z * 1.52)
    }
    k.box(m.iron, 0.05, 0.2, 0.75, half + 0.04, 0.45)
    k.box(m.white, 0.03, 0.12, 0.5, half + 0.075, 0.5)
    for (const z of [-0.88, 0.88]) k.box(m.chrome, 0.17, 0.03, 0.02, -0.35, 0.84, z)
  }

  const ground = () => {
    const k = new Kit()
    k.box(m.sand, 32, 0.5, 32, 0, -0.5)
    k.box(m.soil, 31.8, 0.9, 31.8, 0, -1.4)
    k.box(m.soil2, 31.5, 0.9, 31.5, 0, -2.3)
    for (let i = 0; i < 90; i++) {
      // Stones showing in the cut of the earth.
      const side = i % 4
      const along = between(-15.4, 15.4)
      const out = 15.86
      const [x, z] = side === 0 ? [along, out] : side === 1 ? [out, along] : side === 2 ? [along, -out] : [-out, along]
      k.put(new THREE.DodecahedronGeometry(between(0.08, 0.28), 0), random() > 0.5 ? m.stone : m.soil2, x!, between(-2, -0.7), z!, random() * 3)
    }
    // The road and its two kerbs
    k.box(m.road, 22.6, 0.06, 4, -4.7, 0, 4.6)
    k.box(m.road, 4, 0.06, 18.6, 4.6, 0, -6.7)
    for (let i = 0; i < 9; i++) k.box(m.white, 1.1, 0.015, 0.13, -15 + i * 2.1, 0.06, 4.6)
    for (let i = 0; i < 8; i++) k.box(m.white, 0.13, 0.015, 1.1, 4.6, 0.06, -15 + i * 2.1)
    for (let i = 0; i < 6; i++) k.box(m.white, 0.36, 0.015, 2.2, -7.6 + i * 0.66 + 0.1, 0.061, 4.6 - 0.9 + 0.9)
    const kerb = (x0: number, x1: number, z0: number, z1: number) => k.box(m.stone, x1 - x0, 0.17, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2)
    kerb(-16, 2.6, 2.38, 2.6)
    kerb(2.38, 2.6, -16, 2.4)
    kerb(-16, 6.82, 6.6, 6.82)
    kerb(6.6, 6.82, -16, 6.6)
    k.box(m.paving, 18.4, 0.14, 2.3, -6.8, 0, 1.2)
    k.box(m.paving, 1.9, 0.14, 16, 1.44, 0, -8)
    lamp(k, -13.6, 1.9, -Math.PI / 2)
    lamp(k, -1.4, 1.9, -Math.PI / 2)
    lamp(k, 7.3, -1.2, Math.PI)
    lamp(k, 7.3, 6.2, Math.PI)
    palm(k, -10.9, 1.3, 5.2, 0.4)
    palm(k, 15, 5.4, 5.6, 0.3)
    // A little square with its fountain
    k.pole(m.paving, 2.7, 0.1, 11.6, 0, 2.6, 2.7, 40)
    k.turned(m.zellige, [[1.5, 0], [1.5, 0.62], [1.62, 0.66], [1.62, 0.76], [1.28, 0.76], [1.28, 0.2], [0, 0.2]], 11.6, 0.08, 2.6, 1, 8)
    k.pole(m.water, 1.3, 0.04, 11.6, 0.58, 2.6, 1.3, 8)
    k.turned(m.stone, [[0.3, 0], [0.16, 0.3], [0.13, 1.1], [0.75, 1.42], [0.8, 1.52], [0.1, 1.45], [0.08, 1.8], [0, 1.86]], 11.6, 0.2, 2.6)
    for (const [x, z] of [[8.5, 1.2], [14.9, 2.9], [9.4, 5.8], [12.9, 6]] as const) bush(k, x, 0, z, between(0.5, 0.75), random() > 0.5 ? m.leaf : m.leaf2, random() > 0.4)
    for (let i = 0; i < 26; i++) {
      const x = between(-15.4, 15.4)
      const z = between(7.2, 15.4)
      if (x < -1 || x > 6.4) continue
      if (random() > 0.45) rock(k, x, z, between(0.1, 0.34))
      else bush(k, x, 0, z, between(0.2, 0.4), m.leaf2)
    }
    palm(k, 4.6, 14.2, 5, 0.5)
    return k.build()
  }

  const riad = () => {
    const k = new Kit()
    const wing = (x0: number, x1: number, z0: number, z1: number, h: number, material: THREE.Material) => {
      const w = x1 - x0
      const d = z1 - z0
      const x = (x0 + x1) / 2
      const z = (z0 + z1) / 2
      k.box(material, w, h, d, x, 0, z)
      k.box(m.roof, w - 0.3, 0.04, d - 0.3, x, h, z)
      for (const [pw, pd, px, pz] of [[w, 0.24, x, z0 + 0.12], [w, 0.24, x, z1 - 0.12], [0.24, d, x0 + 0.12, z], [0.24, d, x1 - 0.12, z]] as const) {
        k.box(material, pw, 0.62, pd, px, h, pz)
        k.box(m.stone, pw + 0.1, 0.09, pd + 0.1, px, h + 0.62, pz)
      }
      // A damp line of darker earth at its foot
      k.box(m.soil, w + 0.06, 0.45, d + 0.06, x, 0, z)
    }
    wing(-13.5, 0.5, -13.5, -10.4, 6.8, m.wall)
    wing(-13.5, -10.4, -10.4, 0, 5.9, m.wall2)
    wing(-2.5, 0.5, -10.4, 0, 4.6, m.wall2)
    wing(-10.4, -2.5, -2.9, 0, 3.7, m.wall)
    // Stepped merlons on the front and the tall back wing
    const merlon = (x: number, y: number, z: number, ry = 0) => k.at(x, y, z, ry, () => {
      k.box(m.wall, 0.56, 0.22, 0.24)
      k.box(m.wall, 0.34, 0.2, 0.24, 0, 0.22)
      k.box(m.wall, 0.15, 0.18, 0.24, 0, 0.42)
    })
    for (let i = 0; i < 9; i++) merlon(-9.9 + i * 0.87, 4.4, -0.12)
    for (let i = 0; i < 12; i++) merlon(-13.1 + i * 0.92, 7.5, -13.38)
    for (let i = 0; i < 3; i++) merlon(-13.1 + i * 1.15, 6.6, -0.12)

    // Windows on every outer face, so that it can be walked round
    for (let i = 0; i < 6; i++) window(k, -12.3 + i * 2.05, 4.2, -13.5, Math.PI, { lit: i % 3 === 1 })
    for (let i = 0; i < 6; i++) window(k, -12.3 + i * 2.05, 1.5, -13.5, Math.PI, { lit: i % 4 === 0 })
    for (let i = 0; i < 5; i++) {
      window(k, -13.5, 3.5, -11.8 + i * 2.5, -Math.PI / 2, { lit: i === 1 })
      window(k, -13.5, 1, -11.8 + i * 2.5, -Math.PI / 2, { h: 1.35, lit: i === 3 })
    }
    for (let i = 0; i < 4; i++) window(k, 0.5, 2.1, -9.2 + i * 2.5, Math.PI / 2, { lit: i % 2 === 0 })
    window(k, 0.5, 4.4, -12, Math.PI / 2, { lit: true })
    window(k, 0.5, 1.7, -12, Math.PI / 2)
    window(k, -12, 3.4, 0, 0, { lit: true })
    window(k, -12, 1, 0, 0, { h: 1.35 })
    window(k, -1, 1.7, 0, 0, { lit: true })
    window(k, -9.2, 1.5, 0, 0, { h: 1.35 })
    window(k, -3.7, 1.5, 0, 0, { h: 1.35, lit: true })

    // The door: carved surround, band of tiles, two studded leaves
    k.at(-6.45, 0, 0, 0, () => {
      k.box(m.carved, 3.3, 3.65, 0.16, 0, 0, 0.06)
      k.put(frame(1.75, 2.55, 0.3, 0.12), m.zellige, 0, 0.14, 0.14)
      k.put(frame(1.75, 2.55, 0.07, 0.18), m.stone, 0, 0.14, 0.14)
      k.put(new THREE.ShapeGeometry(arch(1.75, 2.55) as THREE.Shape, 16), m.wood, 0, 0.14, 0.16)
      k.box(m.iron, 0.03, 2.4, 0.02, 0, 0.14, 0.17)
      for (const x of [-0.62, -0.36, -0.14, 0.14, 0.36, 0.62]) for (let y = 0; y < 5; y++) k.ball(m.brass, 0.045, x, 0.5 + y * 0.36, 0.18)
      for (const x of [-0.2, 0.2]) k.put(new THREE.TorusGeometry(0.1, 0.022, 6, 16), m.brass, x, 1.2, 0.22)
      k.box(m.stone, 2.7, 0.14, 0.8, 0, 0.1, 0.5)
      for (const x of [-1.95, 1.95]) {
        lantern(k, x, 2.45, 0.34, 1.35)
        pot(k, x, 0.14, 0.62, 1.15, m.teal)
      }
      k.box(m.wood, 3.7, 0.12, 0.75, 0, 3.55, 0.36)
      for (let i = 0; i < 9; i++) k.put(new THREE.CylinderGeometry(0.1, 0.1, 0.82, 8, 1, false, 0, Math.PI), m.cactus, -1.64 + i * 0.41, 3.68, 0.38, Math.PI / 2 - 0.12, 0, Math.PI / 2)
    })
    // Bougainvillea over the corner
    for (let i = 0; i < 6; i++) bush(k, -10 + i * 0.28, 1.2 + i * 0.52, 0.16, 0.42, m.leaf, true)

    // The patio: tiles, pool, arcade and gallery
    k.box(m.zellige, 7.9, 0.1, 7.5, -6.45, 0, -6.65)
    k.box(m.stone, 4.4, 0.3, 3.3, -6.45, 0.05, -6.2)
    k.box(m.teal, 3.9, 0.02, 2.8, -6.45, 0.34, -6.2)
    k.box(m.water, 3.86, 0.03, 2.76, -6.45, 0.36, -6.2)
    const arcade = new THREE.Shape()
    arcade.moveTo(-3.95, 0)
    arcade.lineTo(3.95, 0)
    arcade.lineTo(3.95, 3.5)
    arcade.lineTo(-3.95, 3.5)
    arcade.lineTo(-3.95, 0)
    for (const x of [-2.6, 0, 2.6]) {
      const hole = new THREE.Path(arch(2, 2.95, new THREE.Path()).getPoints(18).map((p) => new THREE.Vector2(p.x + x, Math.max(0.001, p.y))))
      arcade.holes.push(hole)
    }
    k.at(-6.45, 0.1, -9.5, 0, () => {
      k.put(new THREE.ExtrudeGeometry(arcade, { depth: 0.3, bevelEnabled: false }), m.stone)
      k.box(m.carved, 7.9, 0.45, 0.06, 0, 3.05, 0.31)
      k.box(m.pale, 7.9, 0.16, 1.15, 0, 3.5, -0.35)
      k.box(m.wood, 7.9, 0.08, 0.1, 0, 4.45, 0.15)
      for (let i = 0; i < 27; i++) k.pole(m.wood, 0.03, 0.8, -3.85 + i * 0.296, 3.66, 0.15, 0.03, 6)
      for (const x of [-2.6, 0, 2.6]) {
        lantern(k, x, 2.1, 0.1, 1.1)
        k.at(x, 0, -0.88, 0, () => k.put(new THREE.ShapeGeometry(arch(1.1, 2.1) as THREE.Shape, 14), m.wood, 0, 0, 0.02))
      }
    })
    for (const z of [-8.2, -5.6]) {
      window(k, -10.4, 3.5, z, Math.PI / 2, { lit: z < -7 })
      window(k, -2.5, 2, z, -Math.PI / 2, { lit: true })
      window(k, -10.4, 1, z, Math.PI / 2, { h: 1.4, lit: z > -7 })
    }
    for (const [x, z] of [[-9.8, -3.6], [-3.1, -3.6], [-9.8, -8.9], [-3.1, -8.9]] as const) pot(k, x, 0.1, z, 1.1, m.clay)
    palm(k, -9.1, -4.1, 4.4, 0.35)
    palm(k, -3.7, -8.2, 4.9, -0.3)
    for (const x of [-8.1, -6.4]) k.at(x, 0.1, -3.75, 0, () => {
      k.box(m.pale, 0.72, 0.28, 1.6)
      k.box(m.white, 0.66, 0.13, 1.5, 0, 0.28)
      k.box(m.ink, 0.5, 0.12, 0.3, 0, 0.41, 0.55)
    })

    // Roof terrace: pergola, sofas, rug and a parasol
    k.at(-10.6, 6.84, -12, 0, () => {
      k.put(new THREE.BoxGeometry(3.4, 0.03, 2), m.rugBlue)
      for (const x of [-1.9, 1.9]) for (const z of [-1.05, 1.05]) k.pole(m.wood, 0.07, 2.3, x, 0, z)
      for (let i = 0; i < 11; i++) k.box(m.wood, 0.08, 0.09, 2.6, -1.95 + i * 0.39, 2.3)
      k.box(m.white, 3.2, 0.36, 0.6, 0, 0, -0.85)
      for (let i = 0; i < 4; i++) k.box(i % 2 ? m.paprika : m.ink, 0.6, 0.36, 0.16, -1.15 + i * 0.76, 0.36, -1)
      k.pole(m.brass, 0.4, 0.3, 0, 0, 0.1, 0.45, 20)
    })
    k.at(-5.4, 6.84, -12, 0, () => {
      k.pole(m.wood, 0.04, 2.2)
      k.put(new THREE.ConeGeometry(1.35, 0.5, 8), m.white, 0, 2.3)
      for (const x of [-0.75, 0.75]) cushion(k, x < 0 ? m.saffron : m.teal, x, 0, 0.1)
      k.pole(m.wood, 0.34, 0.34, 0, 0, 0)
    })
    for (const [x, y, z] of [[-12.9, 5.95, -0.8], [-11.2, 5.95, -0.8], [-0.1, 4.65, -0.7], [-1.9, 4.65, -5]] as const) pot(k, x, y, z, 0.9, m.clay, random() > 0.5 ? 'cactus' : 'bush')
    for (const z of [-2.6, -7.2]) k.at(-12, 5.94, z, 0, () => {
      k.box(m.zellige, 1.1, 0.4, 1.1)
      k.turned(m.white, [[0.5, 0], [0.48, 0.25], [0.3, 0.45], [0, 0.52]], 0, 0.4, 0)
    })

    // The tower
    k.at(-1.15, 6.8, -11.95, 0, () => {
      k.box(m.wall2, 2.7, 4.6, 2.7)
      for (let i = 0; i < 4; i++) k.at(0, 0, 0, (i * Math.PI) / 2, () => {
        k.box(m.carved, 1.9, 1.7, 0.07, 0, 2.3, 1.36)
        k.box(m.zellige, 2.72, 0.42, 0.07, 0, 4.15, 1.36)
        window(k, 0, 0.5, 1.35, 0, { w: 0.6, h: 1.3, lit: i % 2 === 0 })
        for (let j = 0; j < 4; j++) k.box(m.wall2, 0.36, 0.34, 0.2, -1.05 + j * 0.7, 4.6, 1.24)
      })
      k.box(m.wall2, 1.25, 1.5, 1.25, 0, 4.6)
      k.box(m.stone, 1.42, 0.1, 1.42, 0, 6.1)
      k.turned(m.zellige, [[0.56, 0], [0.6, 0.2], [0.45, 0.55], [0.15, 0.78], [0, 0.82]], 0, 6.2, 0)
      for (const [y, r] of [[7.15, 0.17], [7.45, 0.12], [7.68, 0.08]] as const) k.ball(m.brass, r, 0, y, 0)
      k.pole(m.brass, 0.02, 1, 0, 6.95)
    })
    return k.build()
  }

  const driver = () => {
    const k = new Kit()
    k.at(-1.6, 0.06, 5.6, 0, () => car(k, m.iron, true), 0.84)
    // Where he waits: shelter, bench, luggage
    k.at(-6.1, 0, 7.5, 0, () => {
      k.box(m.paving, 5.4, 0.12, 1.5)
      for (const x of [-2, 2]) k.pole(m.iron, 0.05, 2.5, x, 0.1, 0.45)
      k.box(m.wood, 4.7, 0.1, 1.5, 0, 2.6, 0.1)
      k.box(m.zellige, 4, 1.1, 0.07, 0, 0.5, 0.5)
      k.box(m.pale, 2.6, 0.09, 0.42, -0.3, 0.55, 0.2)
      for (const x of [-1.4, 0.8]) k.box(m.iron, 0.08, 0.45, 0.36, x, 0.12, 0.2)
      for (const [x, h, c] of [[1.75, 0.72, m.paprika], [1.38, 0.52, m.teal]] as const) {
        k.box(c, 0.32, h, 0.24, x, 0.18, -0.3)
        k.box(m.iron, 0.14, 0.22, 0.03, x, 0.18 + h, -0.3)
      }
      k.pole(m.iron, 0.04, 2.7, -2.5, 0.1, -0.5)
      k.put(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 28), m.ink, -2.5, 2.75, -0.5, Math.PI / 2)
      k.box(m.white, 0.42, 0.13, 0.03, -2.5, 2.64, -0.46)
      k.box(m.white, 0.26, 0.11, 0.03, -2.5, 2.77, -0.46)
    })
    return k.build()
  }

  const rental = () => {
    const k = new Kit()
    k.box(m.paving, 8.4, 0.1, 12, 11.4, 0, -8.6)
    k.at(11.4, 0.1, -12.9, 0, () => {
      k.box(m.white, 7.2, 3.3, 3, 0, 0, 0)
      k.box(m.zellige, 7.24, 0.5, 3.04, 0, 0, 0)
      k.box(m.ink, 7.7, 0.3, 3.5, 0, 3.3, 0)
      k.box(m.white, 7.3, 0.12, 3.1, 0, 3.6, 0)
      k.box(m.window, 4.6, 2.2, 0.06, 0.9, 0.5, 1.5)
      for (let i = 0; i < 5; i++) k.box(m.iron, 0.07, 2.3, 0.1, -1.4 + i * 1.15, 0.45, 1.52)
      for (const y of [0.45, 2.7]) k.box(m.iron, 4.7, 0.07, 0.1, 0.9, y, 1.52)
      k.box(m.wood, 1.05, 2.3, 0.08, -2.5, 0.1, 1.5)
      k.ball(m.brass, 0.05, -2.12, 1.2, 1.58)
      k.put(new THREE.BoxGeometry(7.2, 0.05, 1.5), m.shade, 0, 2.95, 2.1, 0.32)
      // A key, for those who cannot read the sign from here
      k.at(0, 4, 1.2, 0, () => {
        k.put(new THREE.TorusGeometry(0.42, 0.12, 10, 26), m.brass, -0.8, 0.5, 0)
        k.box(m.brass, 1.7, 0.2, 0.16, 0.45, 0.4)
        k.box(m.brass, 0.18, 0.34, 0.16, 1.2, 0.1)
        k.box(m.brass, 0.18, 0.28, 0.16, 0.85, 0.16)
        for (const x of [-0.8, 1]) k.pole(m.iron, 0.04, 0.5, x, -0.3)
      })
      for (const x of [3.6]) for (const [y, z] of [[1.2, 0.5]] as const) window(k, x, y, z, Math.PI / 2, { lit: true })
      k.box(m.iron, 1.1, 0.7, 0.8, 2, 3.72, -0.7)
      for (const x of [-3.3, -1.7]) pot(k, x, 0, 2, 1, m.ink)
    })
    for (let i = 0; i < 5; i++) k.box(m.white, 0.09, 0.015, 3.9, 8.1 + i * 2.05, 0.1, -6.4)
    const coat = (c: string) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.28, metalness: 0.45, envMapIntensity: 1.3 })
    const cars = [['#f2f3f6', false], ['#b3261e', false], ['#2546d0', true], ['#c9a46a', false]] as const
    cars.forEach(([c, van], i) => k.at(9.12 + i * 2.05, 0.1, -6.4, -Math.PI / 2, () => car(k, coat(c), van), 0.86))
    for (const [x, z] of [[15.3, -3.1], [7.6, -3.1]] as const) pot(k, x, 0.1, z, 1.2, m.teal)
    bush(k, 15.2, 0, -10.6, 0.7, m.leaf, true)
    palm(k, 15, -14.9, 5.2, -0.4)
    return k.build()
  }

  const activity = () => {
    const k = new Kit()
    // The potter's stall
    k.at(-12.3, 0, 9.5, 0, () => {
      k.put(new THREE.BoxGeometry(6, 0.03, 4.2), m.rugBlue, 0, 0.02, 0.3)
      for (const x of [-2.5, 2.5]) for (const z of [-1.4, 1.4]) k.pole(m.wood, 0.075, z < 0 ? 3.1 : 2.6, x, 0, z)
      const cloth = new THREE.PlaneGeometry(5.8, 3.7, 20, 8)
      const p = cloth.attributes.position!
      const uv = cloth.attributes.uv!
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i)
        const z = -p.getY(i)
        uv.setXY(i, x, z)
        p.setXYZ(i, x, 2.86 - z * 0.15 - Math.cos((x / 5.8) * Math.PI) * Math.cos((z / 3.7) * Math.PI) * 0.24, z)
      }
      cloth.computeVertexNormals()
      k.put(cloth, m.awning)
      for (let i = 0; i < 13; i++) k.put(new THREE.CircleGeometry(0.22, 12, Math.PI, Math.PI), i % 2 ? m.white : m.paprika, -2.68 + i * 0.446, 2.6, 1.86)
      k.box(m.pale, 5, 0.1, 1, 0, 0.85, 1)
      k.box(m.wood, 4.9, 0.8, 0.08, 0, 0.05, 1.4)
      for (const x of [-2.3, 2.3]) k.box(m.wood, 0.1, 0.85, 0.8, x, 0, 1)
      for (let s = 0; s < 3; s++) k.box(m.pale, 5, 0.07, 0.42, 0, 0.6 + s * 0.72, -1.2)
      const glazes = [m.teal, m.ink, m.clay, m.saffron, m.china]
      const shapes: [number, number][][] = [
        [[0, 0], [0.12, 0], [0.19, 0.16], [0.15, 0.34], [0.07, 0.42], [0.1, 0.5], [0.08, 0.5]],
        [[0, 0], [0.09, 0], [0.22, 0.12], [0.24, 0.18], [0.21, 0.18], [0.08, 0.05]],
        [[0, 0], [0.14, 0.01], [0.17, 0.2], [0.12, 0.3], [0.13, 0.34], [0.1, 0.34]],
      ]
      for (let s = 0; s < 3; s++) for (let i = 0; i < 11; i++) k.turned(glazes[Math.floor(random() * 5)]!, shapes[Math.floor(random() * 3)]!, -2.2 + i * 0.44, 0.67 + s * 0.72, -1.2, between(0.85, 1.1), 16)
      for (let i = 0; i < 6; i++) k.turned(glazes[i % 5]!, shapes[1]!, -2.1 + i * 0.44, 0.95, 1, 1.05, 18)
      // Spices in cones
      ;[m.saffron, m.paprika, m.cactus, m.clay].forEach((spice, i) => {
        k.pole(m.pale, 0.22, 0.16, 0.75 + i * 0.46, 0.95, 1, 0.24, 16)
        k.put(new THREE.ConeGeometry(0.21, 0.36, 18), spice, 0.75 + i * 0.46, 1.28, 1)
      })
      for (const x of [-1.6, 0, 1.6]) lantern(k, x, 2.1, 0.9, 1.1)
      pot(k, 3.1, 0, 1.5, 1.5, m.clay, 'none')
      pot(k, 3.5, 0, 0.7, 1.1, m.teal, 'none')
      pot(k, -3.1, 0, 1.6, 1.3, m.ink, 'cactus')
      for (const [x, r] of [[-2.9, m.rugRed], [2.9, m.rugBlue]] as const) k.put(new THREE.BoxGeometry(0.06, 1.9, 1.3), r, x, 1.35, -0.3, 0, 0, 0)
    })
    // The camp: a tent, a fire, and the one who carries everything
    k.at(-4.9, 0, 12, 0.35, () => {
      k.put(new THREE.CylinderGeometry(0.06, 2.5, 2, 12, 1, true), m.canvas, 0, 2.4)
      k.put(new THREE.CylinderGeometry(2.5, 2.35, 1.4, 12, 1, true, Math.PI * 0.1, Math.PI * 1.8), m.canvas, 0, 0.7)
      k.pole(m.wood, 0.05, 3.8)
      k.ball(m.brass, 0.13, 0, 3.8, 0)
      k.put(new THREE.CircleGeometry(2.3, 24), m.rugRed, 0, 0.03, 0, -Math.PI / 2)
      for (const a of [-0.5, 0.1, 0.9, 2, 3, 4]) cushion(k, [m.saffron, m.teal, m.paprika][Math.floor(a + 1) % 3]!, Math.sin(a + Math.PI) * 1.6, 0.03, Math.cos(a + Math.PI) * 1.6, 0.36)
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + 0.2
        k.tube(m.white, [[Math.sin(a) * 2.45, 1.4, Math.cos(a) * 2.45], [Math.sin(a) * 3, 0.7, Math.cos(a) * 3], [Math.sin(a) * 3.5, 0.02, Math.cos(a) * 3.5]], 0.014, 4)
      }
    })
    k.at(-7.6, 0, 13.9, 0, () => {
      for (let i = 0; i < 9; i++) k.put(new THREE.DodecahedronGeometry(0.15, 0), m.soil2, Math.cos(i * 0.7) * 0.5, 0.08, Math.sin(i * 0.7) * 0.5)
      for (let i = 0; i < 5; i++) k.put(new THREE.CylinderGeometry(0.05, 0.06, 0.85, 7), m.bark, 0, 0.2, 0, 1.15, i * 1.25)
      for (let i = 0; i < 4; i++) k.put(new THREE.ConeGeometry(0.13 - i * 0.02, 0.45 + i * 0.1, 7), m.flame, Math.cos(i * 1.7) * 0.1, 0.42, Math.sin(i * 1.7) * 0.1)
    })
    k.at(-11.6, 0, 14, 0.35, () => {
      const hide = m.camel
      k.ball(hide, 0.62, 0, 1.75, 0, 1.55, 0.92, 0.8)
      k.ball(hide, 0.42, -0.05, 2.3, 0, 1, 0.95, 0.75)
      k.tube(hide, [[0.8, 1.75, 0], [1.25, 1.65, 0], [1.5, 2.05, 0], [1.6, 2.6, 0]], 0.17, 10)
      k.ball(hide, 0.2, 1.72, 2.7, 0, 1.25, 0.9, 0.85)
      k.ball(hide, 0.14, 1.98, 2.63, 0, 1.15, 0.85, 0.85)
      for (const z of [-0.12, 0.12]) k.put(new THREE.ConeGeometry(0.05, 0.16, 6), hide, 1.56, 2.9, z)
      for (const [x, z] of [[0.62, 0.28], [0.62, -0.28], [-0.62, 0.28], [-0.62, -0.28]] as const) {
        k.pole(hide, 0.085, 0.85, x, 0.75, z, 0.17, 9)
        k.pole(hide, 0.075, 0.78, x, 0.05, z, 0.085, 9)
        k.ball(hide, 0.12, x + 0.04, 0.07, z, 1.2, 0.6, 1)
      }
      k.tube(hide, [[-0.92, 1.85, 0], [-1.08, 1.5, 0], [-1.05, 1.1, 0]], 0.035, 6)
      k.put(new THREE.CylinderGeometry(0.66, 0.66, 0.85, 20, 1, true, -1.25, 2.5), m.rugRed, -0.05, 1.78, 0, 0, 0, Math.PI / 2, 1, 1, 0.92)
      k.box(m.wood, 0.5, 0.1, 0.34, -0.05, 2.62)
    })
    palm(k, -14.9, 12.6, 5.4, 0.5)
    palm(k, -8.6, 8.3, 4.5, 0.6)
    for (let i = 0; i < 12; i++) rock(k, between(-15, -2), between(14.6, 15.5), between(0.1, 0.28))
    return k.build()
  }

  const chef = () => {
    const k = new Kit()
    k.box(m.paving, 8.6, 0.08, 8.4, 11.4, 0, 11.6)
    k.put(new THREE.BoxGeometry(6.4, 0.04, 5.2), m.rugRed, 11.2, 0.1, 12)
    // The table, laid for six
    k.at(11.2, 0.12, 12, 0, () => {
      k.box(m.wood, 3.5, 0.09, 1.5, 0, 0.74)
      for (const x of [-1.5, 1.5]) for (const z of [-0.58, 0.58]) k.box(m.wood, 0.11, 0.74, 0.11, x, 0, z)
      k.box(m.china, 3.56, 0.012, 0.62, 0, 0.835)
      for (const x of [-1.15, 0, 1.15]) for (const z of [-0.5, 0.5]) {
        k.turned(m.china, [[0, 0], [0.13, 0.005], [0.2, 0.03], [0.2, 0.04], [0.12, 0.02], [0, 0.02]], x, 0.84, z, 1, 26)
        k.turned(m.teal, [[0, 0], [0.09, 0.005], [0.13, 0.03], [0, 0.015]], x, 0.865, z, 1, 22)
        k.turned(m.window, [[0, 0], [0.035, 0], [0.045, 0.12], [0.038, 0.12]], x + 0.28, 0.84, z * 0.82, 1, 12)
        k.box(m.chrome, 0.016, 0.006, 0.2, x - 0.25, 0.84, z)
        cushion(k, [m.ink, m.saffron, m.paprika][Math.round(x + 1.15) % 3]!, x, 0, z * 2.1, 0.33)
      }
      const tagine = (x: number, z: number, s: number, glaze: THREE.Material) => {
        k.turned(m.clay2, [[0, 0], [0.24, 0], [0.33, 0.07], [0.34, 0.11], [0.3, 0.11]], x, 0.85, z, s)
        k.turned(glaze, [[0.3, 0.1], [0.27, 0.17], [0.15, 0.34], [0.07, 0.5], [0.05, 0.55], [0.08, 0.6], [0.07, 0.66], [0, 0.69]], x, 0.85, z, s)
      }
      tagine(-0.1, 0, 1.15, m.clay)
      tagine(-1.05, 0.02, 0.78, m.teal)
      k.turned(m.pale, [[0, 0], [0.2, 0.01], [0.27, 0.1], [0.25, 0.1]], 0.75, 0.85, 0)
      for (let i = 0; i < 5; i++) k.ball(i % 2 ? m.saffron : m.paprika, 0.075, 0.75 + Math.cos(i * 1.26) * 0.11, 0.95, Math.sin(i * 1.26) * 0.11)
      k.turned(m.chrome, [[0, 0], [0.1, 0.01], [0.13, 0.1], [0.08, 0.2], [0.03, 0.25], [0.04, 0.28], [0, 0.32]], 1.38, 0.85, 0.08)
      k.tube(m.chrome, [[1.49, 0.94, 0.08], [1.6, 1, 0.08], [1.64, 1.1, 0.08]], 0.014, 6)
      for (const x of [-0.58, 0.4]) {
        k.pole(m.white, 0.028, 0.2, x, 0.85, 0)
        k.ball(m.flame, 0.025, x, 1.08, 0, 0.7, 1.5, 0.7)
      }
    })
    // String lights from four posts
    const posts = [[8.1, 9.3], [14.4, 9.3], [14.4, 14.8], [8.1, 14.8]] as const
    posts.forEach(([x, z], i) => {
      k.pole(m.wood, 0.085, 3.5, x, 0.05, z)
      pot(k, x + (x < 11 ? -0.1 : 0.1), 0.08, z + (z < 12 ? -0.55 : 0.4), 0.8, m.teal)
      const [nx, nz] = posts[(i + 1) % 4]!
      const line: [number, number, number][] = Array.from({ length: 9 }, (_, j) => {
        const t = j / 8
        return [x + (nx - x) * t, 3.5 - Math.sin(t * Math.PI) * 0.55, z + (nz - z) * t]
      })
      k.tube(m.iron, line, 0.012, 4)
      line.slice(1, 8).forEach(([bx, by, bz]) => k.ball(m.flame, 0.065, bx, by - 0.08, bz, 1, 1.25, 1))
    })
    // The outdoor kitchen: counter, clay oven, pans and a grill
    k.at(11.2, 0.08, 8.2, 0, () => {
      k.box(m.zellige, 5.2, 0.95, 0.85)
      k.box(m.stone, 5.4, 0.09, 1, 0, 0.95)
      k.turned(m.clay, [[0.72, 0], [0.74, 0.3], [0.55, 0.68], [0.22, 0.86], [0, 0.88]], -1.7, 1.04, 0)
      k.put(new THREE.ShapeGeometry(arch(0.5, 0.48) as THREE.Shape, 14), m.flame, -1.7, 1.05, 0.735, -0.12)
      k.pole(m.clay2, 0.11, 0.5, -1.7, 1.85, -0.1)
      k.box(m.iron, 1.1, 0.12, 0.66, 0.2, 1.04)
      for (let i = 0; i < 9; i++) k.box(m.chrome, 0.02, 0.02, 0.6, -0.24 + i * 0.11, 1.17)
      for (let i = 0; i < 6; i++) k.ball(i % 2 ? m.paprika : m.clay2, 0.065, -0.1 + (i % 3) * 0.28, 1.22, i < 3 ? -0.14 : 0.14, 1.5, 0.7, 1)
      k.turned(m.brass, [[0, 0], [0.24, 0], [0.26, 0.24], [0.24, 0.24], [0.22, 0.05]], 1.45, 1.04, 0)
      k.box(m.pale, 0.55, 0.05, 0.38, 2.2, 1.04, 0.1)
      for (let i = 0; i < 4; i++) k.ball([m.paprika, m.cactus, m.saffron][i % 3]!, 0.07, 2.02 + i * 0.12, 1.14, 0.1 + (i % 2) * 0.08)
    })
    bush(k, 15.2, 0, 8, 0.6, m.leaf, true)
    palm(k, 15.1, 9.6, 4.9, -0.3)
    return k.build()
  }

  const moving = () => {
    const k = new Kit()
    car(k, new THREE.MeshStandardMaterial({ color: '#e9dfc8', roughness: 0.3, metalness: 0.35, envMapIntensity: 1.3 }))
    return k.build()
  }

  return { ground: ground(), stay: riad(), driver: driver(), rental: rental(), activity: activity(), chef: chef(), moving: moving() }
}
