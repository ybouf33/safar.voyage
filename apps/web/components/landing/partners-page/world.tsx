import type { CSSProperties } from 'react'
import { BedDouble, CarFront, ChefHat, Compass, Route, type LucideIcon } from 'lucide-react'
import type { TradeId } from './copy'
import { Box, Facing, Pin } from './solid'

export const TRADES: { id: TradeId; Icon: LucideIcon }[] = [
  { id: 'stay', Icon: BedDouble },
  { id: 'driver', Icon: Route },
  { id: 'rental', Icon: CarFront },
  { id: 'activity', Icon: Compass },
  { id: 'chef', Icon: ChefHat },
]

/** Where the camera looks: the whole quarter first, then each business in it. */
const VIEW: Record<TradeId | 'all', { x: number; y: number; k: number; spin: number; tilt: number }> = {
  all: { x: 300, y: 340, k: 0.78, spin: 45, tilt: 58 },
  stay: { x: 190, y: 190, k: 1.55, spin: 36, tilt: 54 },
  driver: { x: 300, y: 410, k: 1.75, spin: 56, tilt: 60 },
  rental: { x: 540, y: 150, k: 1.95, spin: 62, tilt: 56 },
  activity: { x: 150, y: 540, k: 1.95, spin: 30, tilt: 60 },
  chef: { x: 545, y: 540, k: 2.05, spin: 50, tilt: 52 },
}

const WALL = '#cf8560'
const WALL_2 = '#dd9a74'
const STONE = '#efe2cf'
const ROAD = '#3a4163'

const Windows = ({ n }: { n: number }) => (
  <span className="pt-wins">
    {Array.from({ length: n }, (_, i) => (
      <b key={i} />
    ))}
  </span>
)

const Palm = ({ x, y, s = 1 }: { x: number; y: number; s?: number }) => (
  <Facing x={x} y={y}>
    <svg className="pt-palm" viewBox="0 0 80 120" style={{ width: 80 * s }}>
      <path d="M41 120C37 92 38 68 42 44" fill="none" stroke="#8a5a3c" strokeWidth="6" strokeLinecap="round" />
      <path d="M42 44C30 24 14 24 4 36c14-4 26 0 38 8C36 20 22 8 10 10c16 4 26 16 32 34C44 20 54 6 68 8 56 14 48 26 42 44c10-12 24-16 36-8-10-14-26-12-36 8 12-2 24 4 28 18-4-14-16-20-28-18-12-2-24 4-28 18 4-14 16-20 28-18Z" fill="#3f9a66" />
    </svg>
  </Facing>
)

export function Car({ c, turns }: { c: string; turns?: boolean }) {
  return (
    <>
      <Box x={4} y={2} w={54} d={28} h={12} z={5} c={c} all={turns} />
      <Box x={16} y={4} w={28} d={24} h={11} z={17} c="#dfe7ff" all={turns} />
    </>
  )
}

/** A small Moroccan quarter with a place for every kind of partner. It grows out of the ground once. */
export function World({ at }: { at: TradeId | null }) {
  const view = VIEW[at ?? 'all']
  return (
    <div className="pt-world" aria-hidden="true" dir="ltr">
      <div className="pt-solid" style={{ '--fx': `${view.x}px`, '--fy': `${view.y}px`, '--k': view.k, '--spin': `${view.spin}deg`, '--tilt': `${view.tilt}deg` } as CSSProperties}>
        <span className="pt-under" />
        <Box x={0} y={0} z={-26} w={640} d={640} h={26} c="#e6cfae" />
        <span className="pt-flat" style={{ left: 0, top: 384, width: 440, height: 56, background: ROAD }} />
        <span className="pt-flat" style={{ left: 384, top: 0, width: 56, height: 440, background: ROAD }} />
        <span className="pt-flat pt-dash" style={{ left: 12, top: 411, width: 390 }} />
        <span className="pt-flat pt-dash pt-dash--up" style={{ left: 411, top: 12, height: 390 }} />

        {/* The riad: four wings round a patio, and the tower behind it. */}
        <div className="pt-group" style={{ '--i': 0 } as CSSProperties}>
          <Box x={50} y={50} w={280} d={62} h={128} c={WALL} south={<Windows n={5} />} east={<Windows n={1} />} />
          <Box x={50} y={112} w={62} d={208} h={112} c={WALL_2} south={<Windows n={1} />} east={<Windows n={3} />} />
          <span className="pt-flat pt-zellige" style={{ left: 112, top: 112, width: 158, height: 150 }} />
          <Box x={150} y={148} w={84} d={72} h={5} c={STONE} top={<span className="pt-pool" />} />
          <Box x={270} y={112} w={60} d={208} h={78} c={WALL_2} south={<Windows n={1} />} east={<Windows n={4} />} />
          <Box x={112} y={262} w={158} d={58} h={60} c={WALL} south={<span className="pt-arch" />} />
          <Box x={64} y={64} z={128} w={250} d={10} h={12} c={STONE} />
          <Box x={286} y={56} z={128} w={34} d={34} h={54} c={WALL_2} south={<Windows n={1} />} />
          <Box x={294} y={64} z={182} w={18} d={18} h={16} c={STONE} />
          <Palm x={134} y={246} s={0.8} />
          <Palm x={252} y={150} s={0.9} />
        </div>

        {/* The driver */}
        <div className="pt-drive">
          <Car c="#2546d0" turns />
        </div>

        {/* The rental yard */}
        <div className="pt-group" style={{ '--i': 2 } as CSSProperties}>
          <span className="pt-flat pt-yard" style={{ left: 462, top: 40, width: 160, height: 230 }} />
          {['#f5f6fb', '#c8402f', '#1e2139'].map((c, i) => (
            <div key={c} className="pt-at" style={{ left: 486, top: 120 + i * 48 }}>
              <Car c={c} />
            </div>
          ))}
          <Box x={476} y={48} w={126} d={46} h={54} c="#f4f5fa" south={<span className="pt-shop" />} east={<Windows n={1} />} />
          <Box x={470} y={44} z={54} w={138} d={56} h={8} c="#2546d0" />
        </div>

        {/* The activity: a craft stall and a camp */}
        <div className="pt-group" style={{ '--i': 3 } as CSSProperties}>
          <Box x={44} y={480} w={120} d={56} h={34} c="#b98255" top={<span className="pt-pots" />} />
          <Box x={46} y={482} z={34} w={5} d={5} h={38} c="#8a5a3c" />
          <Box x={157} y={482} z={34} w={5} d={5} h={38} c="#8a5a3c" />
          <Box x={157} y={530} z={34} w={5} d={5} h={38} c="#8a5a3c" />
          <Box x={46} y={530} z={34} w={5} d={5} h={38} c="#8a5a3c" />
          <Box x={36} y={472} z={72} w={136} d={74} h={7} c="#f6efe4" top={<span className="pt-awning" />} />
          <Facing x={250} y={570}>
            <svg className="pt-tent" viewBox="0 0 120 80">
              <path d="M60 4 116 78H4Z" fill="#f6efe4" />
              <path d="M60 4 116 78H74Z" fill="#dcc8a8" />
              <path d="M60 30 76 78H44Z" fill="#7a3f2a" />
            </svg>
          </Facing>
          <Palm x={200} y={496} />
          <Palm x={318} y={500} s={0.75} />
        </div>

        {/* The chef's table */}
        <div className="pt-group" style={{ '--i': 4 } as CSSProperties}>
          <span className="pt-flat pt-rug" style={{ left: 462, top: 462, width: 164, height: 160 }} />
          <Box x={500} y={500} w={92} d={74} h={30} c="#fbfaf7" top={<span className="pt-plates" />} />
          {[[514, 478], [558, 478], [514, 586], [558, 586]].map(([x, y]) => (
            <Box key={`${x}${y}`} x={x} y={y} w={22} d={15} h={17} c="#2546d0" />
          ))}
          <Facing x={546} y={538} z={30}>
            <svg className="pt-tagine" viewBox="0 0 60 48">
              <path d="M30 2c4 0 5 4 4 7 4 12 12 18 18 25H8c6-7 14-13 18-25-1-3 0-7 4-7Z" fill="#c05a34" />
              <path d="M4 34h52c0 8-8 12-26 12S4 42 4 34Z" fill="#8f3d22" />
            </svg>
          </Facing>
          <Palm x={612} y={480} s={0.85} />
        </div>

        <Pin x={190} y={200} z={196} on={at === 'stay'} Icon={BedDouble} />
        <Pin x={300} y={412} z={74} on={at === 'driver'} Icon={Route} />
        <Pin x={540} y={72} z={120} on={at === 'rental'} Icon={CarFront} />
        <Pin x={104} y={508} z={116} on={at === 'activity'} Icon={Compass} />
        <Pin x={546} y={538} z={104} on={at === 'chef'} Icon={ChefHat} />
      </div>
    </div>
  )
}
