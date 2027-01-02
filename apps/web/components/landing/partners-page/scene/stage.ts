import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { TradeId } from '../copy'
import { surfaces } from './kit'
import { buildQuarter } from './quarter'

type View = { x: number; y: number; z: number; /** Metres to keep in sight round the target. */ r: number; yaw: number; pitch: number }

const DEG = Math.PI / 180
const VIEWS: Record<TradeId | 'all', View> = {
  all: { x: 0, y: 1.2, z: 0, r: 22.5, yaw: 45, pitch: 31 },
  stay: { x: -6.4, y: 3.2, z: -6.2, r: 11.5, yaw: 32, pitch: 33 },
  driver: { x: -2.9, y: 1, z: 5.6, r: 5.8, yaw: 26, pitch: 20 },
  rental: { x: 11.4, y: 1.3, z: -8.6, r: 7.2, yaw: 30, pitch: 25 },
  activity: { x: -8.6, y: 1.5, z: 11, r: 8.4, yaw: 16, pitch: 20 },
  chef: { x: 11.3, y: 1, z: 11, r: 5.8, yaw: 34, pitch: 27 },
}
/** Where each marker floats, and the block that answers a click on the place itself. */
const PLACES: Record<TradeId, { pin: [number, number, number]; min: [number, number, number]; max: [number, number, number] }> = {
  stay: { pin: [-6.5, 9, -8.5], min: [-13.6, 0, -13.6], max: [0.6, 8, 0.8] },
  driver: { pin: [-1.6, 3.4, 5.6], min: [-8.9, 0, 4.6], max: [1, 2.5, 8.2] },
  rental: { pin: [11.4, 6.1, -12], min: [7.2, 0, -14.6], max: [15.6, 4.6, -2.6] },
  activity: { pin: [-12.3, 4.2, 9.5], min: [-15.8, 0, 7.2], max: [-2.2, 3.6, 15.6] },
  chef: { pin: [11.2, 3.9, 12], min: [7.2, 0, 7.4], max: [15.6, 3.2, 15.6] },
}
const IDS = Object.keys(PLACES) as TradeId[]

const ROUTE = new THREE.CatmullRomCurve3([[-14.6, 3.6], [-6, 3.6], [1.2, 3.6], [2.9, 3.1], [3.6, 1.6], [3.6, -6], [3.6, -14.6]].map(([x, z]) => new THREE.Vector3(x!, 0.06, z!)), false, 'centripetal')

export type Stage = { look: (id: TradeId | null) => void; turn: (degrees: number) => void; stop: () => void }
type Options = {
  canvas: HTMLCanvasElement
  pins: Record<TradeId, HTMLElement | null>
  still: boolean
  start: TradeId | null
  /** A place was pressed, or nothing at all: null. */
  onPick: (id: TradeId | null) => void
  onTurned: () => void
}

/** Throws when the browser has no WebGL; the page then keeps its drawn model. */
export function openStage({ canvas, pins, still, start, onPick, onTurned }: Options): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.08
  const scene = new THREE.Scene()
  const room = new THREE.PMREMGenerator(renderer)
  const light = room.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = light.texture
  scene.environmentIntensity = 0.42
  room.dispose()

  // Late afternoon: a low warm sun, and the blue of the page coming back from the sky.
  const sun = new THREE.DirectionalLight('#ffe0b0', 3.9)
  sun.position.set(-15, 27, 21)
  sun.castShadow = true
  const small = window.innerWidth < 768
  sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 5, far: 75 })
  sun.shadow.bias = -0.0004
  sun.shadow.normalBias = 0.045
  sun.shadow.radius = 3
  scene.add(sun, new THREE.HemisphereLight('#a9c1ff', '#c98f5f', 0.75))

  const look = surfaces()
  const parts = buildQuarter(look)
  scene.add(parts.ground, parts.moving)
  parts.moving.scale.setScalar(0.001)
  IDS.forEach((id) => {
    if (!still) parts[id].scale.y = 0.001
    scene.add(parts[id])
  })
  const blocks = IDS.map((id) => ({ id, box: new THREE.Box3(new THREE.Vector3(...PLACES[id].min), new THREE.Vector3(...PLACES[id].max)) }))

  const camera = new THREE.PerspectiveCamera(27, 1, 1, 260)
  let width = 1
  let height = 1
  /** The part of the stage kept for the model, in pixels: its middle and half its size. */
  const area = { x: 0, y: 0, w: 1, h: 1 }
  let id: TradeId | null = start
  const aim = { ...VIEWS[start ?? 'all'], dist: 90 }
  const by = { yaw: 0, pitch: 0, spin: 0 }

  /** One flight, from wherever the eye is to the next place. */
  let fly: { from: typeof aim; to: View; t: number; time: number; span: number } | null = null
  /** What the last picture added to the plain view: a flight that is cut short goes on from there. */
  const lift = { pitch: 0, dist: 0 }
  /** When he last touched the model: until then, and again after a rest, the whole quarter turns by itself. */
  let touched = -99

  const distanceFor = (view: View) => {
    const perMetre = Math.min(area.w / view.r, area.h / (view.r * 0.66))
    return height / 2 / (Math.tan((camera.fov * DEG) / 2) * perMetre)
  }
  const size = () => {
    const box = canvas.parentElement!.getBoundingClientRect()
    width = Math.max(1, box.width)
    height = Math.max(1, box.height)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    const rtl = getComputedStyle(canvas.parentElement!).getPropertyValue('--side').trim() === '-1'
    if (width >= 1024) {
      // The words keep the first 44% of the stage.
      const edge = 0.455
      const middle = (1 + edge) / 2
      Object.assign(area, { x: width * (rtl ? 1 - middle : middle), y: height * 0.53, w: (width * (1 - edge)) / 2 - 8, h: height * 0.4 })
    } else Object.assign(area, { x: width / 2, y: height * 0.285, w: width * 0.47, h: height * 0.2 })
    camera.setViewOffset(width, height, width / 2 - area.x, height / 2 - area.y, width, height)
    wake()
  }

  const ray = new THREE.Raycaster()
  const spot = new THREE.Vector3()
  const pickAt = (event: PointerEvent | MouseEvent): TradeId | null => {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera)
    let best: TradeId | null = null
    let near = Infinity
    for (const { id: one, box: block } of blocks) {
      const hit = ray.ray.intersectBox(block, spot)
      const far = hit ? hit.distanceTo(ray.ray.origin) : Infinity
      if (far < near) [best, near] = [one, far]
    }
    return best
  }

  // Drag to turn. On a phone a vertical move still scrolls the page (touch-action: pan-y).
  let held: { x: number; y: number; moved: number } | null = null
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    held = { x: event.clientX, y: event.clientY, moved: 0 }
    by.spin = 0
    canvas.setPointerCapture(event.pointerId)
  }
  const move = (event: PointerEvent) => {
    if (!held) {
      if (event.pointerType === 'mouse') canvas.style.cursor = pickAt(event) ? 'pointer' : 'grab'
      return
    }
    const dx = event.clientX - held.x
    const dy = event.clientY - held.y
    held = { x: event.clientX, y: event.clientY, moved: held.moved + Math.abs(dx) + Math.abs(dy) }
    if (held.moved < 6) return
    canvas.style.cursor = 'grabbing'
    by.yaw -= dx * 0.32
    by.spin = -dx * 0.32
    if (event.pointerType === 'mouse') by.pitch += dy * 0.2
    onTurned()
    wake()
  }
  const up = (event: PointerEvent) => {
    if (held && held.moved < 6) {
      const hit = pickAt(event)
      onPick(hit)
    }
    if (still) by.spin = 0
    held = null
    canvas.style.cursor = 'grab'
    wake()
  }
  const lost = () => {
    held = null
  }
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', lost)

  let frame = 0
  let before = 0
  let clock = 0
  let seen = true
  const shown = { yaw: 0, pitch: 0 }
  const tangent = new THREE.Vector3()
  const rise = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, t), 4))

  const draw = (now: number) => {
    frame = 0
    const dt = Math.min(0.05, before ? (now - before) / 1000 : 0.016)
    before = now
    clock += dt
    const view = VIEWS[id ?? 'all']
    const follow = still ? 1 : 1 - Math.exp(-dt * 3.4)
    let hop = 0
    if (fly) {
      fly.t = Math.min(1, fly.t + dt / fly.time)
      const e = fly.t < 0.5 ? 4 * fly.t ** 3 : 1 - (2 - 2 * fly.t) ** 3 / 2
      for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) aim[key] = fly.from[key] + (fly.to[key] - fly.from[key]) * e
      aim.dist = fly.from.dist + (distanceFor(fly.to) - fly.from.dist) * e
      // It lifts off, looks down on the way and comes in low again, like a drone.
      hop = Math.sin(Math.PI * e)
      if (fly.t === 1) fly = null
    } else {
      for (const key of ['x', 'y', 'z', 'yaw', 'pitch'] as const) aim[key] += (view[key] - aim[key]) * follow
      aim.dist += (distanceFor(view) - aim.dist) * follow
    }
    if (held) touched = clock
    else if (!id && !still && !fly && clock > 1.6) by.yaw += dt * 7 * Math.min(1, Math.max(0, (clock - touched - 2.5) / 2))
    if (!held && !still) {
      by.yaw += by.spin
      by.spin *= Math.exp(-dt * 4)
    }
    by.pitch = Math.max(11 - view.pitch, Math.min(74 - view.pitch, by.pitch))
    const near = still ? 1 : 1 - Math.exp(-dt * 12)
    shown.yaw += (by.yaw - shown.yaw) * near
    shown.pitch += (by.pitch - shown.pitch) * near
    const yaw = (aim.yaw + shown.yaw) * DEG
    // Behind a place stands another one: the further round, the higher the eye.
    const over = id ? Math.sin((shown.yaw * DEG) / 2) ** 2 * 22 : 0
    const span = hop && fly ? fly.span : 0
    lift.pitch = over + hop * Math.min(12, span * 0.6)
    lift.dist = hop * span * 0.9
    const pitch = Math.max(8, Math.min(78, aim.pitch + shown.pitch + lift.pitch)) * DEG
    const dist = aim.dist + lift.dist
    camera.position.set(aim.x + Math.sin(yaw) * Math.cos(pitch) * dist, aim.y + Math.sin(pitch) * dist, aim.z + Math.cos(yaw) * Math.cos(pitch) * dist)
    camera.lookAt(aim.x, aim.y, aim.z)

    if (!still) {
      IDS.forEach((one, i) => (parts[one].scale.y = Math.max(0.001, rise((clock - 0.15 - i * 0.14) / 1.1))))
      const t = (clock / 13) % 1
      ROUTE.getPointAt(t, parts.moving.position)
      ROUTE.getTangentAt(t, tangent)
      parts.moving.rotation.y = Math.atan2(-tangent.z, tangent.x)
      parts.moving.scale.setScalar(Math.max(0.001, 0.84 * Math.min(1, t * 22, (1 - t) * 22)))
      look.water.bumpMap!.offset.set(clock * 0.035, clock * 0.05)
      look.flame.emissiveIntensity = 2.5 + Math.sin(clock * 9) * 0.25 + Math.sin(clock * 23) * 0.15
    }
    renderer.render(scene, camera)
    for (const one of IDS) {
      const pin = pins[one]
      if (!pin) continue
      spot.set(...PLACES[one].pin).project(camera)
      const x = ((spot.x + 1) / 2) * width
      const y = ((1 - spot.y) / 2) * height
      pin.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      pin.style.visibility = spot.z > 1 || (!still && clock < 1 + IDS.indexOf(one) * 0.1) ? 'hidden' : 'visible'
    }
    if (!still) wake()
  }
  const wake = () => {
    if (!frame && seen) frame = requestAnimationFrame(draw)
  }

  const watch = new IntersectionObserver(([entry]) => {
    seen = entry!.isIntersecting
    before = 0
    if (seen) wake()
  })
  watch.observe(canvas)
  const sized = new ResizeObserver(size)
  sized.observe(canvas.parentElement!)
  size()
  aim.dist = distanceFor(VIEWS[start ?? 'all']) * (still ? 1 : 1.25)

  return {
    look: (next) => {
      if (next === id) return
      id = next
      // From exactly where he is looking now to the best side of the place, the short way round.
      const to = VIEWS[next ?? 'all']
      const turned = aim.yaw + shown.yaw - to.yaw
      const from = { ...aim, yaw: to.yaw + ((((turned + 180) % 360) + 360) % 360) - 180, pitch: aim.pitch + shown.pitch + lift.pitch, dist: aim.dist + lift.dist }
      Object.assign(by, { yaw: 0, pitch: 0, spin: 0 })
      Object.assign(shown, { yaw: 0, pitch: 0 })
      if (still) Object.assign(aim, to)
      else {
        const span = Math.hypot(to.x - from.x, to.z - from.z)
        Object.assign(aim, from)
        fly = { from, to, t: 0, time: Math.min(2.3, 1.5 + span / 30), span }
      }
      wake()
    },
    turn: (degrees) => {
      touched = clock
      by.yaw += degrees
      wake()
    },
    stop: () => {
      cancelAnimationFrame(frame)
      seen = false
      watch.disconnect()
      sized.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', lost)
      scene.traverse((one) => {
        if (!(one instanceof THREE.Mesh)) return
        one.geometry.dispose()
        ;(one.material as THREE.Material).dispose()
      })
      for (const material of Object.values(look)) {
        material.map?.dispose()
        material.bumpMap?.dispose()
        material.dispose()
      }
      light.dispose()
      renderer.dispose()
    },
  }
}
