'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Building2,
  CalendarDays,
  Check,
  Calculator,
  CheckCircle2,
  Crown,
  Gem,
  Clock,
  Leaf,
  Wallet,
  Heart,
  Home,
  Loader2,
  Mail,
  MapPin,
  Minus,
  Pencil,
  Plane,
  Plus,
  Send,
  Star,
  Users,
  Sparkles,
  Search,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import {
  type GeoPlaceDto,
  arrivalTimeOf,
  INTERESTS,
  LEVELS,
  PACES,
  addDaysIso,
  cleanServiceTitle,
  createPlanSchema,
  type BudgetMode,
  type Level,
  type PlanEstimateDto,
  type Interest,
  type Pace,
  type ServiceDto,
  type StayKind,
  type StayMode,
  type UserDto,
} from '@safar/shared'
import { apiFetch, apiPath } from '@/lib/api'
import { rememberTrip } from '@/lib/prefs'
import { cn } from '@/lib/utils'
import { AIRPORTS } from './airports'
import { INTEREST_INFO } from './interests'
import { useLanguage } from './language'
import { PhoneField } from './phone-field'
import { useSt } from './start-i18n'
import { ArrivalTimeField, TripCalendar } from './trip-date-time'
import { CityPicker } from './city-picker'
import { useVisualViewport } from './use-visual-viewport'
import {
  FIELD_INPUT,
  FIELD_LABEL,
  PRIMARY_BUTTON,
  PinGlyph,
  buildCategoryPills,
  categoryLabelFor,
  type Destination,
} from './start-trip-page'
import type { CategoryRow } from './types'

const CityMap = dynamic(() => import('./city-map').then((m) => m.CityMap), {
  ssr: false,
  loading: () => <div className="cm-loading absolute inset-0" aria-hidden="true" />,
})

export type TripPrefill = { city?: string; start?: string; nights?: number; people?: number; budget?: number; interests?: string[] }

type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7
/** The part of a geocoded place this screen uses: what the pin needs and what the row says. */
type StayPick = Pick<GeoPlaceDto, 'id' | 'name' | 'lat' | 'lon'>
const LAST_STEP: Step = 7
// How far a downward drag inside the sheet has to travel before it means "put the sheet
// down" rather than a tap or a shaky thumb. The handle calls anything past 6px a move; 12 is
// past that, and it is about where both phone platforms claim a pan of their own, so a drag
// that is going to be a scroll has already been given to the scroll view before we act.
const SHEET_SWIPE_PX = 12
/** A field a step needs before it can move on. */
type FieldId = 'airport' | 'city' | 'date' | 'budget' | 'stay' | 'interests' | 'name' | 'whatsapp' | 'email'
type FieldProblem = { field: FieldId; message: string }
/** Where a message goes when its control is not a plain input with an id. */
const FIELD_FOCUS: Partial<Record<FieldId, string>> = {
  date: 'tw-date',
  budget: 'tw-budget',
  stay: 'tw-stay',
  name: 'tw-name',
  whatsapp: 'tw-wa',
  email: 'tw-email',
}
const STEPS: Array<{ title: string; tab?: string; Icon: LucideIcon }> = [
  { title: 'Arrival', Icon: Plane },
  { title: 'Cities', Icon: MapPin },
  // The tab row carries seven labels in one line, so this step keeps its short name there
  // while the sheet heading, the pill and the review row carry the full one.
  { title: 'Dates & budget', tab: 'Dates', Icon: CalendarDays },
  { title: 'Your stay', Icon: BedDouble },
  { title: 'Interests', Icon: Heart },
  { title: 'Your details', Icon: UserRound },
  { title: 'Review', Icon: CheckCircle2 },
]
const BUDGETS = [500, 900, 1500, 3000]
const PACE_INFO: Record<Pace, { label: string; hint: string }> = {
  relaxed: { label: 'Relaxed', hint: '1 activity a day' },
  balanced: { label: 'Balanced', hint: 'Up to 2 a day' },
  full: { label: 'Full', hint: 'Up to 3 a day' },
}
const LEVEL_INFO: Record<Level, { label: string; hint: string; Icon: LucideIcon }> = {
  essential: { label: 'Essential', hint: 'Simple and clean, best prices', Icon: Leaf },
  comfort: { label: 'Comfort', hint: 'Good hotels and riads, easy transfers', Icon: Gem },
  vip: { label: 'VIP', hint: 'Luxury stays, private guides and driver', Icon: Crown },
}
const STAY_CHOICES: Array<{ kind: StayKind | null; label: string; Icon: LucideIcon }> = [
  { kind: null, label: 'Best match', Icon: Sparkles },
  { kind: 'riad', label: 'Riad', Icon: Home },
  { kind: 'hotel', label: 'Hotel', Icon: Building2 },
  { kind: 'villa', label: 'Villa', Icon: BedDouble },
]

/** "DEMO DATA - …only." is a label for the team, not text for the traveller. */
export function cleanDescription(text: string | null | undefined): string {
  return (text ?? '').replace(/^DEMO DATA\s*-\s*not a real partner\.\s*For local development only\.\s*/i, '').trim()
}

/** An international number, with + or 00 or just the country code. */
function isWhatsappNumber(value: string | null | undefined): boolean {
  const phone = (value ?? '').trim()
  const digits = phone.replace(/\D/g, '')
  return /^(\+|00)?[1-9][0-9\s().-]+$/.test(phone) && digits.length >= 9 && digits.length <= 17
}

export function TripWizard({
  destinations,
  categories,
  prefill,
  embedded = false,
}: {
  destinations: Destination[]
  categories: CategoryRow[]
  prefill: TripPrefill
  /** Inside the traveller dashboard: fits under its bars and opens the new plan there. */
  embedded?: boolean
}) {
  const st = useSt()
  const { locale } = useLanguage()
  const router = useRouter()

  // Phone: keep the sheet above the on-screen keyboard.
  useVisualViewport()

  const [step, setStep] = useState<Step>(1)
  // Answers live in sessionStorage: a reload, a Back or a phone that drops the tab must not
  // dump the traveller at step 1 with nothing filled in.
  const WIZARD_KEY = 'safar.wizard.v1'
  const restoredRef = useRef(false)
  /** The values this page was opened with, kept with the draft. */
  const asked = JSON.stringify(prefill)
  // How much of the screen the sheet covers on a phone, so the map can keep the picked
  // city in the strip above it instead of centring it behind the sheet.
  const [sheetInset, setSheetInset] = useState(0)
  // The tallest this step's sheet gets, which is what the map reserves for it.
  const [restingInset, setRestingInset] = useState(0)
  // A phone draws the keyboard over the page, so the sheet has to step aside while it is
  // up: the search and its results take the visible area, and the sheet comes back after.
  const [keyboardOpen, setKeyboardOpen] = useState(false)
  // The sheet lands from below on every step change: the map is visible for a beat first.
  const [sheetIn, setSheetIn] = useState(true)
  // Whether this device wants the entrance at all, and whether we are on a phone.
  const [sheetMotion, setSheetMotion] = useState(false)
  // Whether the phone's step indicators are in, so the cities step can bring them in late.
  const [railIn, setRailIn] = useState(true)
  // Phone: the map draws first, then the indicators drop in, then the sheet rises.
  const [mapReady, setMapReady] = useState(false)
  // Which way the step content slides: forward comes in from the end edge, back from the start.
  const lastStepRef = useRef<Step>(step)
  const stepDirRef = useRef<1 | -1>(1)
  if (lastStepRef.current !== step) {
    stepDirRef.current = step > lastStepRef.current ? 1 : -1
    lastStepRef.current = step
  }
  const formRef = useRef<HTMLFormElement>(null)
  const cityRowRef = useRef<HTMLDivElement>(null)
  const [cityKey, setCityKey] = useState(() => {
    const live = destinations.filter((dest) => !dest.comingSoon)
    const wanted = prefill.city?.toLowerCase()
    return (
      live.find((dest) => dest.name.toLowerCase() === wanted)?.key ??
      live.find((dest) => dest.key === 'marrakech')?.key ??
      live[0]?.key ??
      destinations[0].key
    )
  })
  // The cities step starts empty: the default city above only seeds the arrival step, so
  // the traveller's landing city is never shown as a city they chose to visit. A city
  // handed over from the landing form counts as chosen.
  const [cityChosen, setCityChosen] = useState(() =>
    destinations.some((dest) => !dest.comingSoon && dest.name.toLowerCase() === prefill.city?.toLowerCase()),
  )
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [startDate, setStartDate] = useState(prefill.start ?? '')
  const [minDate, setMinDate] = useState('')
  const [nights, setNights] = useState(prefill.nights ?? 3)
  const [people, setPeople] = useState(prefill.people ?? 2)
  const [level, setLevel] = useState<Level>('comfort')
  const [budgetMode, setBudgetMode] = useState<BudgetMode>(prefill.budget ? 'set' : 'auto')
  const [estimates, setEstimates] = useState<PlanEstimateDto | null>(null)
  const [budget, setBudget] = useState(String(prefill.budget ?? 900))
  const [services, setServices] = useState<ServiceDto[] | null>(null)
  const [arrivalClock, setArrivalClock] = useState('14:00')
  const arrivalTime = arrivalTimeOf(arrivalClock)
  const [stayMode, setStayMode] = useState<StayMode>('recommend')
  const [stayKind, setStayKind] = useState<StayKind | null>(null)
  const [stayName, setStayName] = useState('')
  // What he types is not what he chose: the query can be cleared with the X while the choice
  // stays, which is what "the previous choice intact" means.
  const [stayQuery, setStayQuery] = useState('')
  // Search mode: the sheet is down, the field floats over the map and the results are on it.
  const [searchOpen, setSearchOpen] = useState(false)
  const [staySubmitted, setStaySubmitted] = useState(false)
  const stayInputRef = useRef<HTMLInputElement>(null)
  // Read by the Back handler, which is bound once.
  const searchOpenRef = useRef(false)
  searchOpenRef.current = searchOpen
  // Free-text geocoding from the API: the browser never calls the provider itself.
  const [geoPlaces, setGeoPlaces] = useState<GeoPlaceDto[]>([])
  // What the wizard keeps from a geocoded place: the four fields it reads. The DTO carries an
  // address and a price level too, and nothing here ever asks for either, so the state says
  // what it uses rather than promising a whole DTO it never fills.
  const [geoPick, setGeoPick] = useState<StayPick | null>(null)
  // Third-party rates for geocoded places, only where the server actually got one.
  const [geoRates, setGeoRates] = useState<Record<string, { provider: string; amount: number; currency: string }>>({})
  // A stay pin opens its own detail instead of hovering, which a phone cannot do.
  const [stayDetail, setStayDetail] = useState<{ id: string; title: string; price: string; lat: number; lon: number } | null>(null)
  // Phone: the map only sits behind the sheet on the steps where it earns the space,
  // and on the stay step when he has already booked and is placing his riad on the map.
  const mapOnPhone = step === 1 || step === 2 || step === 3 || step === 4
  const [interests, setInterests] = useState<string[]>(prefill.interests ?? [])
  const [pace, setPace] = useState<Pace>('balanced')
  const [name, setName] = useState('')
  const [whatsapp, setWhatsapp] = useState('')
  const [email, setEmail] = useState('')
  // Signed-in traveller: saved details are used as they are, and only missing ones are asked for.
  const [account, setAccount] = useState<UserDto | null>(null)
  const [editContact, setEditContact] = useState(false)
  const askPhone = !account || editContact || !isWhatsappNumber(account.phone)
  const askRest = !account || editContact
  // A signed-in traveller with a name and WhatsApp number on file never sees the details step.
  const skipDetails = account !== null && !editContact
  const shownSteps = STEPS.map((item, index) => ({ ...item, number: (index + 1) as Step })).filter(
    (item) => !(skipDetails && item.number === 6),
  )
  const railPos = (n: number) => Math.max(0, shownSteps.findIndex((item) => item.number === n))
  const nextStep = (n: Step): Step => (skipDetails && n === 5 ? 7 : ((n + 1) as Step))
  const prevStep = (n: Step): Step => (skipDetails && n === 7 ? 5 : ((n - 1) as Step))
  // A step-level notice (a city that is not open, a failed submit). Field problems are not
  // kept here: they are recomputed from the answers on every render, so a message can never
  // outlive the mistake it describes.
  const [error, setError] = useState<string | null>(null)
  // Fields whose message is showing: the traveller asked to leave a step and this one was not ready.
  const [tried, setTried] = useState<FieldId[]>([])
  const [busy, setBusy] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  // The phone sheet collapses by giving up its content, not by sliding off the screen. The
  // handle and the action row are the first and last things in it, so with the content at
  // zero height they are what is left, still anchored to the bottom edge, still the same size
  // and in the same place. Nothing is ever translated off the bottom, so there is no position
  // with map under the sheet.
  const [collapsed, setCollapsed] = useState(false)
  const [contentHeight, setContentHeight] = useState(0)
  const [dragHeight, setDragHeight] = useState<number | null>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const handleRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  // The height the sheet has when it is down: the handle, the action row, and the sheet's own
  // vertical padding. Measured from the real layout, so a wrapped label or a safe-area inset
  // changes it and nothing else has to know.
  const [collapsedHeight, setCollapsedHeight] = useState(0)
  const sheetDragRef = useRef<{ startY: number; startHeight: number } | null>(null)
  // A drag that starts in the content, not on the handle. It carries the scroll position the
  // gesture began at, because that is what decides whether this drag is a scroll or a dismissal.
  const sheetSwipeRef = useRef<{ startY: number; startX: number; startTop: number; claimed: boolean } | null>(null)
  // A drag ends with a click on some phones, and that click must not undo the drag. Recording
  // when it moved, rather than a flag, means the suppression expires and can never eat the
  // next deliberate tap.
  const sheetMovedAtRef = useRef(0)
  const sheetCollapsed = collapsed
  // One tap, Enter or Space moves between the two positions, whichever one it is in.
  function toggleSheet() {
    setCollapsed((current) => !current)
  }
  /** Step 4's search: the sheet goes down, the map comes up, and every exit is the same one. */
  function openStaySearch() {
    if (!phone || searchOpen) return
    setSearchOpen(true)
    setStaySubmitted(false)
    setCollapsed(true)
    // Back is one of the ways out of search, so it gets its own history entry to pop.
    if (typeof window !== 'undefined') window.history.pushState({ safarSearch: true }, '')
    // A deliberate view change: one fit, with the collapsed sheet as the padding.
    setFocusNonce((current) => current + 1)
  }

  function closeStaySearch(clearQuery: boolean) {
    setSearchOpen(false)
    setStaySubmitted(false)
    if (clearQuery) setStayQuery('')
    if (phone) {
      setCollapsed(false)
      setFocusNonce((current) => current + 1)
    }
    stayInputRef.current?.blur()
  }

  /** One tap on a result or a pin is the choice: no second confirm. */
  function chooseStay(name: string, place: StayPick | null) {
    setStayName(name)
    setGeoPick(place)
    setStayQuery(name)
    setError(null)
    closeStaySearch(false)
  }

  /** Continue from the collapsed sheet has to open it first: the answer it needs is inside. */
  function expandSheet() {
    setCollapsed(false)
  }
  // Step 3 is one long sheet on a phone: split into three panes that each fit a 390 screen.
  const STEP3_PANES = 3
  const [step3Pane, setStep3Pane] = useState(0)
  // The budget lives on the third pane; every other check on this step belongs to the first.
  const PANE_OF_FIELD: Record<string, number> = { budget: 2 }

  useEffect(() => setMinDate(new Date().toISOString().slice(0, 10)), [])

  // The content's full height, so the collapse has a number to animate from and to. It is
  // read from scrollHeight, which is the content itself and not the capped box it sits in.
  useEffect(() => {
    const element = contentRef.current
    if (!element) return
    const measure = () => setContentHeight(element.scrollHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [step, step3Pane, budgetMode])

  useEffect(() => {
    const form = formRef.current
    const handle = handleRef.current
    const row = rowRef.current
    if (!form || !handle || !row) return
    const measure = () => {
      const style = window.getComputedStyle(form)
      const pad = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0)
      // A flex column does not collapse the handle's margins, so they are part of the space the
      // sheet takes: without them the map would keep clear 8px less than the sheet needs.
      const handleStyle = window.getComputedStyle(handle)
      const margins = (parseFloat(handleStyle.marginTop) || 0) + (parseFloat(handleStyle.marginBottom) || 0)
      const height =
        handle.getBoundingClientRect().height + margins + row.getBoundingClientRect().height + pad
      setCollapsedHeight(Math.ceil(height))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(handle)
    observer.observe(row)
    return () => observer.disconnect()
  }, [step])

  // Every step opens with its sheet up, and reserves its own sheet height, not the last one's.
  useEffect(() => {
    setCollapsed(false)
    setDragHeight(null)
    setRestingInset(0)
    // The new step's content is measured before its height is capped again.
    setContentHeight(0)
  }, [step])

  // The sheet is a phone thing: a desktop column shows all three panes at once.
  const [phone, setPhone] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(max-width: 639px)')
    const sync = () => {
      setPhone(query.matches)
      // A wider screen has no sheet to collapse: a rotation mid-search must not leave the
      // desktop column capped to the height of the phone's action row.
      if (!query.matches) setCollapsed(false)
    }
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    let cancelled = false
    apiFetch<UserDto>(apiPath('/auth/me?role=traveller'))
      .then((me) => {
        if (cancelled || me.role !== 'traveller') return
        setAccount(me)
        setName((current) => current || me.name)
        setEmail((current) => current || me.email)
        setWhatsapp((current) => current || (me.phone ?? ''))
      })
      .catch(() => undefined) // Not signed in: the traveller fills the fields in.
    return () => {
      cancelled = true
    }
  }, [])

  const city = destinations.find((dest) => dest.key === cityKey) ?? destinations[0]
  // Arrival cities: every city with an airport. Open ones are the live destinations, since transfers start there.
  const arrivals = useMemo(() => {
    const live = new Set(destinations.filter((dest) => !dest.comingSoon).map((dest) => dest.name))
    return [...new Set(AIRPORTS.map((a) => a.city))]
      .map((name) => ({ name, open: live.has(name), airports: AIRPORTS.filter((a) => a.city === name) }))
      .sort((a, b) => Number(b.open) - Number(a.open))
  }, [destinations])
  // Cities the traveller can actually land in today: one of them makes the arrival a fact
  // rather than a choice, which is what the step shows.
  const openArrivals = arrivals.filter((row) => row.open)
  // Airport codes a traveller can land at today: the map dims the rest and explains a tap.
  const openAirports = useMemo(() => arrivals.filter((row) => row.open).flatMap((row) => row.airports.map((a) => a.code)), [arrivals])
  // Seeded once from the starting city, then independent: picking cities to visit never
  // moves the airport the traveller lands at.
  const [arrivalCity, setArrivalCity] = useState<string | null>(() => city.name)
  // A city the catalogue cannot plan yet: tapping it still flies the map there.
  const [previewCity, setPreviewCity] = useState<string | null>(null)
  // Picking the city that is already selected changes no state, so React bails out and the
  // map never hears about it. This counter makes every pick a fresh camera instruction.
  const [focusNonce, setFocusNonce] = useState(0)
  const refocus = () => setFocusNonce((n) => n + 1)
  const [airportCode, setAirportCode] = useState<string | null>(null)
  // Any city in Morocco with an airport can be the arrival, not only the live destinations.
  const arrival = arrivals.find((row) => row.name === (arrivalCity ?? city.name)) ?? arrivals.find((row) => row.open)
  // The arrival step is one city: where the traveller lands. Several cities belong to the
  // "which cities do you want to visit" step, which is a separate control.
  const arrivalName = arrival?.name ?? city.name
  // The map and the card under it show the city the traveller is working with. On the
  // arrival step that is where they land, so picking Agadir does not leave a Marrakech card
  // next to an Agadir airport. From the Cities step on, it is the destination.
  // An arrival city the catalogue has no row for (Casablanca, Zagora, Ouarzazate...) still
  // has its airport, so the map goes to that city instead of silently keeping another one.
  const arrivalSpot = arrival
    ? destinations.find((dest) => dest.name === arrival.name) ?? {
        ...city,
        key: `airport-${arrival.name}`,
        name: arrival.name,
        lat: arrival.airports[0]?.lat ?? city.lat,
        lon: arrival.airports[0]?.lon ?? city.lon,
        image: '',
      }
    : undefined
  const previewSpot = useMemo(() => {
    if (!previewCity) return null
    const dest = destinations.find((d) => d.name === previewCity)
    if (dest) return { lat: dest.lat, lon: dest.lon }
    const spot = AIRPORTS.find((a) => a.city === previewCity)
    return spot ? { lat: spot.lat, lon: spot.lon } : null
  }, [previewCity, destinations])
  const focusSpot = previewSpot ?? (step === 1 && arrivalSpot ? { lat: arrivalSpot.lat, lon: arrivalSpot.lon } : null)
  const mapCity = step === 1 && arrivalSpot ? arrivalSpot : city
  const airport = arrival?.airports.find((a) => a.code === airportCode) ?? arrival?.airports[0]

  useEffect(() => {
    let cancelled = false
    let timer: number | undefined
    setServices(null)
    // A failed load is retried: an empty list would wrongly say the city has nothing.
    const load = (attempt: number) => {
      apiFetch<ServiceDto[]>(apiPath(`/catalog/services?city=${encodeURIComponent(city.name)}`))
        .then((rows) => !cancelled && setServices(rows))
        .catch(() => {
          if (!cancelled && attempt < 5) timer = window.setTimeout(() => load(attempt + 1), 2000 * attempt)
        })
    }
    load(1)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [city.name])

  useEffect(() => {
    if (!detailsOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDetailsOpen(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [detailsOpen])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const inCategory = destinations.filter((dest) => category === 'all' || dest.category === category)
    const matches = inCategory
      .filter((dest) => `${dest.name} ${dest.tagline}`.toLowerCase().includes(needle))
      .sort((a, b) => Number(Boolean(a.comingSoon)) - Number(Boolean(b.comingSoon)))
    // A search narrows the whole row, coming-soon cities included: leaving them unfiltered
    // made every query return the same cards, which read as a search that does not work.
    const pickable = matches.filter((dest) => !dest.comingSoon)
    const soon = matches.filter((dest) => dest.comingSoon)
    return [...pickable, ...soon]
  }, [destinations, category, query])

  const fitting = useMemo(() => (services ?? []).filter((s) => s.capacity >= people), [services, people])
  const activities = useMemo(() => fitting.filter((s) => s.type === 'activity'), [fitting])
  const matching = useMemo(
    () => (interests.length === 0 ? activities : activities.filter((s) => s.interests.some((i) => interests.includes(i)))),
    [activities, interests],
  )
  // What this city can actually plan, so an interest with no coverage is known before the commit.
  const coveredInterests = useMemo(() => new Set(activities.flatMap((activity) => activity.interests)), [activities])
  // Nothing real to tap means nothing to require. While the catalogue is still loading the
  // step behaves as it always did, so a slow answer can never open the gate early.
  const interestsOptional = services !== null && coveredInterests.size === 0
  const stays = useMemo(
    () =>
      fitting
        .filter((s) => s.type === 'stay' && (stayKind === null || s.stayKind === stayKind))
        .sort((a, b) => Number(b.level === level) - Number(a.level === level)),
    [fitting, stayKind, level],
  )
  // "Search this area": the map reports the viewport it is showing and the stays are narrowed
  // to it, so the sheet lists what is on the map instead of the whole city.
  const [stayArea, setStayArea] = useState<{ north: number; south: number; east: number; west: number } | null>(null)
  const areaStays = useMemo(() => {
    if (!stayArea) return stays
    return stays.filter(
      (s) =>
        s.lat !== null &&
        s.lon !== null &&
        s.lat <= stayArea.north &&
        s.lat >= stayArea.south &&
        s.lon <= stayArea.east &&
        s.lon >= stayArea.west,
    )
  }, [stays, stayArea])
  // "I already booked": match what he typed against the stays the app already knows,
  // which carry real coordinates. No geocoder is involved.
  const stayNeedle = stayQuery.trim().toLowerCase()
  const stayMatches =
    stayNeedle.length > 1
      ? stays.filter((s) => s.lat !== null && s.lon !== null && cleanServiceTitle(s.title).toLowerCase().includes(stayNeedle)).slice(0, 3)
      : []
  // Only ask the geocoder once typing pauses, and never block on it.
  useEffect(() => {
    const query = stayQuery.trim()
    if (stayMode !== 'booked' || !searchOpen || query.length < 3) {
      setGeoPlaces([])
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      apiFetch<{ places: GeoPlaceDto[] }>(
        apiPath(`/geo/search?q=${encodeURIComponent(query)}&lat=${city.lat}&lon=${city.lon}&near=${encodeURIComponent(city.name)}`),
      )
        .then((next) => !cancelled && setGeoPlaces(next.places))
        .catch(() => !cancelled && setGeoPlaces([]))
    }, 450)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [stayQuery, stayMode, searchOpen, city.lat, city.lon, city.name])
  const geoResultKey = geoPlaces.map((place) => place.id).join(',')
  useEffect(() => {
    const places = geoPlaces.slice(0, 3)
    if (places.length === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return
    let cancelled = false
    const checkOut = addDaysIso(startDate, nights)
    Promise.all(
      places.map(async (place) => {
        const query = new URLSearchParams({
          city: city.name,
          name: place.name,
          checkIn: startDate,
          checkOut,
          adults: String(people),
          rooms: '1',
        })
        try {
          const answer = await apiFetch<{ rate: { provider: string; amount: number; currency: string } | null }>(
            apiPath(`/geo/rate?${query.toString()}`),
          )
          return [place.id, answer.rate] as const
        } catch {
          return [place.id, null] as const
        }
      }),
    ).then((rows) => {
      if (cancelled) return
      const next: Record<string, { provider: string; amount: number; currency: string }> = {}
      for (const [id, rate] of rows) if (rate) next[id] = rate
      setGeoRates(next)
    })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoResultKey, city.name, startDate, nights, people])

  const catalogueNames = new Set(stayMatches.map((match) => cleanServiceTitle(match.title).toLowerCase()))
  const geoResults = geoPlaces.filter((place) => !catalogueNames.has(place.name.toLowerCase()))
  const money = (cents: number) =>
    new Intl.NumberFormat(locale === 'ar' ? 'ar-MA' : locale, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(cents / 100)
  const longDate = (iso: string) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale === 'ar' ? 'ar-MA' : locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  const validDate = /^\d{4}-\d{2}-\d{2}$/.test(startDate)
  const budgetValue = Number(budget)

  // Real price of this trip at each level, from the same planner that builds it.
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      apiFetch<PlanEstimateDto>(apiPath('/plans/estimate'), {
        method: 'POST',
        body: JSON.stringify({ city: city.name, startDate, nights, people, interests, pace, arrivalTime, stayMode, stayKind: stayKind ?? undefined }),
      })
        .then((next) => !cancelled && setEstimates(next))
        .catch(() => !cancelled && setEstimates(null))
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [city.name, startDate, nights, people, interests, pace, arrivalTime, stayMode, stayKind])
  // Memoised: this array is a map prop, and a fresh identity on every render re-fitted the
  // camera and rebuilt the price pins on every keystroke.
  const stayPins = useMemo(() => stays.filter((s) => s.lat !== null && s.lon !== null).slice(0, 3), [stays])
  const mapPoints = useMemo(() => {
    if (step === 4 && stayMode === 'booked') {
      // On the map side of search the results appear when he searches, not while he types:
      // otherwise every keystroke would move the camera onto a new set of pins.
      const showResults = !searchOpen || staySubmitted
      if (!showResults) {
        return geoPick ? [{ id: geoPick.id, title: geoPick.name, price: geoPick.name, kind: 'place', lat: geoPick.lat, lon: geoPick.lon }] : []
      }
      if (geoPick && !staySubmitted) return [{ id: geoPick.id, title: geoPick.name, price: geoPick.name, kind: 'place', lat: geoPick.lat, lon: geoPick.lon }]
      // The catalogue match keeps its price pin; every geocoded result becomes a place
      // pin, so the search answers on the map instead of only in the list.
      const catalogue = stayMatches
        .slice(0, 1)
        .filter((s) => s.lat !== null && s.lon !== null)
        .map((s) => ({ id: s.id, title: cleanServiceTitle(s.title), price: money(s.priceCents), kind: 'stay', lat: s.lat!, lon: s.lon! }))
      const places = geoResults.slice(0, 4).map((place) => ({
        id: place.id,
        title: place.name,
        price: place.name,
        kind: 'place',
        lat: place.lat,
        lon: place.lon,
      }))
      return [...catalogue, ...places]
    }
    const list = step === 3 ? stayPins : step === 4 && stayMode === 'recommend' ? areaStays : step === 5 ? matching : []
    return list
      .filter((s) => s.lat !== null && s.lon !== null)
      .map((s) => ({ id: s.id, title: cleanServiceTitle(s.title), price: money(s.priceCents), lat: s.lat!, lon: s.lon! }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, stayMode, stayKind, level, interests, services, people, locale, stayMatches, geoPick, areaStays, stayPins, searchOpen, staySubmitted])
  const estimate = estimates?.[level] ?? 0
  // A city with no stays and no activities has nothing to price a level against. This note
  // is driven by the catalogue itself, not by the estimate call, so it still appears when
  // that call fails or answers zero.
  const priceable = (services ?? []).some((service) => service.type === 'stay' || service.type === 'activity')
  const noPriceYet = services !== null && !priceable
  const overBudget = budgetMode === 'set' && estimate > budgetValue * 100

  /** Every field this step still needs, in the order the traveller meets them. */
  function problemsIn(target: Step): FieldProblem[] {
    const problems: FieldProblem[] = []
    if (target === 1 && !airport) problems.push({ field: 'airport', message: st('Choose your arrival airport.') })
    if (target === 2 && (!cityChosen || city.comingSoon)) problems.push({ field: 'city', message: st('Choose a city to visit.') })
    if (target === 3) {
      if (!validDate || (minDate && startDate < minDate)) problems.push({ field: 'date', message: st('Choose a start date for your trip.') })
      if (budgetMode === 'set' && (!Number.isFinite(budgetValue) || budgetValue < 10)) problems.push({ field: 'budget', message: st('Budget must be at least 10 EUR.') })
    }
    if (target === 4 && stayMode === 'booked' && stayName.trim().length < 2) problems.push({ field: 'stay', message: st('Enter the name or address of your riad or hotel.') })
    if (target === 5 && !interestsOptional && interests.length === 0) problems.push({ field: 'interests', message: st('Choose at least one interest.') })
    if (target === 6 || target === 7) {
      if (name.trim().length < 2) problems.push({ field: 'name', message: st('Enter your full name.') })
      // Signed in, the account is the contact: a WhatsApp number is only checked when one is typed.
      if (account ? whatsapp.trim() !== '' && !isWhatsappNumber(whatsapp) : !isWhatsappNumber(whatsapp))
        problems.push({ field: 'whatsapp', message: st('Enter your WhatsApp number with the country code, for example +212.') })
      if (email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim())) problems.push({ field: 'email', message: st('Enter a valid email or leave it empty.') })
    }
    return problems
  }
  // Recomputed on every render: fixing a field clears its message on the next keystroke.
  const problems = problemsIn(step)
  const shownProblems = problems.filter((problem) => tried.includes(problem.field))
  const problemFor = (field: FieldId) => shownProblems.find((problem) => problem.field === field)?.message ?? null
  const stepReady = problems.length === 0
  // On the phone's three-pane step Continue only answers for the pane in front of him.
  const continueReady =
    phone && step === 3 && step3Pane < STEP3_PANES - 1
      ? problems.filter((problem) => (PANE_OF_FIELD[problem.field] ?? 0) <= step3Pane).length === 0
      : stepReady

  function focusField(field: FieldId) {
    // The step may be about to paint, so wait for the control to exist.
    window.setTimeout(() => {
      const id = FIELD_FOCUS[field]
      // The stay field has a phone input and a desktop input; take whichever is on screen.
      const control = (id ? document.getElementById(id) ?? document.getElementById(`${id}-desktop`) : null)
      if (control) {
        control.focus({ preventScroll: true })
        control.scrollIntoView({ block: 'center', behavior: 'smooth' })
        return
      }
      if (field === 'city') cityRowRef.current?.querySelector<HTMLElement>('button')?.focus()
      if (field === 'interests') formRef.current?.querySelector<HTMLElement>('[data-interest]')?.focus()
    }, 80)
  }

  /** A field's message, under the control it belongs to, only while the field is still wrong. */
  function fieldMessage(field: FieldId) {
    const message = problemFor(field)
    if (!message) return null
    return (
      <p role="alert" className="mt-1.5 rounded-[10px] bg-red-50 px-2.5 py-1.5 text-[12px] font-semibold leading-snug text-red-700">
        {message}
      </p>
    )
  }

  /** Moves to a step, stopping at the first one that still needs something. */
  function goTo(target: Step) {
    for (let current = step; current < target; current += 1) {
      const blocking = problemsIn(current as Step)
      if (blocking.length > 0) {
        setStep(current as Step)
        // A field that is wrong is never behind a collapsed sheet.
        expandSheet()
        if (current === 3) setStep3Pane(PANE_OF_FIELD[blocking[0].field] ?? 0)
        setTried((previous) => [...new Set([...previous, ...blocking.map((problem) => problem.field)])])
        // Every field now carries its own message, the arrival included.
        setError(null)
        focusField(blocking[0].field)
        return
      }
    }
    setError(null)
    setTried([])
    setStep(target)
    setStep3Pane(0)
    setCollapsed(false)
    if (window.innerWidth < 1024) cardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Restore once on mount, then keep the snapshot current on every change.
  useEffect(() => {
    if (restoredRef.current) return
    restoredRef.current = true
    try {
      const raw = window.sessionStorage.getItem(WIZARD_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as Record<string, unknown>
      const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback)
      if (typeof saved.step === 'number') setStep(Math.min(LAST_STEP, Math.max(1, saved.step)) as Step)
      if (typeof saved.step3Pane === 'number') setStep3Pane(Math.min(STEP3_PANES - 1, Math.max(0, saved.step3Pane)))
      if (typeof saved.cityKey === 'string') setCityKey(saved.cityKey)
      if (typeof saved.cityChosen === 'boolean') setCityChosen(saved.cityChosen)
      if (typeof saved.arrivalCity === 'string' || saved.arrivalCity === null) setArrivalCity(saved.arrivalCity as string | null)
      if (typeof saved.airportCode === 'string' || saved.airportCode === null) setAirportCode(saved.airportCode as string | null)
      if (typeof saved.startDate === 'string') setStartDate(saved.startDate)
      if (typeof saved.nights === 'number') setNights(num(saved.nights, nights))
      if (typeof saved.people === 'number') setPeople(num(saved.people, people))
      if (typeof saved.budget === 'string') setBudget(saved.budget)
      if (typeof saved.budgetMode === 'string') setBudgetMode(saved.budgetMode as typeof budgetMode)
      if (typeof saved.level === 'string') setLevel(saved.level as typeof level)
      if (typeof saved.pace === 'string') setPace(saved.pace as typeof pace)
      if (Array.isArray(saved.interests)) setInterests(saved.interests as typeof interests)
      if (typeof saved.stayMode === 'string') setStayMode(saved.stayMode as typeof stayMode)
      if (saved.stayKind === null || typeof saved.stayKind === 'string') setStayKind(saved.stayKind as typeof stayKind)
      if (typeof saved.stayName === 'string') setStayName(saved.stayName)
      if (typeof saved.name === 'string') setName(saved.name)
      if (typeof saved.email === 'string') setEmail(saved.email)
      if (typeof saved.whatsapp === 'string') setWhatsapp(saved.whatsapp)
      // The link asks for something the draft was not started from (another city, other nights):
      // what the traveller has just chosen wins, and the rest of the draft stays.
      if (asked !== '{}' && saved.asked !== asked) {
        const wanted = destinations.find((dest) => !dest.comingSoon && dest.name.toLowerCase() === prefill.city?.toLowerCase())
        if (wanted) {
          setCityKey(wanted.key)
          setCityChosen(true)
        }
        if (prefill.start) setStartDate(prefill.start)
        if (prefill.nights) setNights(prefill.nights)
        if (prefill.people) setPeople(prefill.people)
        if (prefill.budget) {
          setBudgetMode('set')
          setBudget(String(prefill.budget))
        }
        if (prefill.interests) setInterests(prefill.interests)
        setStep(1)
        setStep3Pane(0)
      }
    } catch {
      // A corrupt snapshot is not worth a broken wizard: start clean.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!restoredRef.current) return
    const snapshot = { asked, step, step3Pane, cityKey, cityChosen, arrivalCity, airportCode, startDate, nights, people, budget, budgetMode, level, pace, interests, stayMode, stayKind, stayName, name, email, whatsapp }
    try {
      window.sessionStorage.setItem(WIZARD_KEY, JSON.stringify(snapshot))
    } catch {
      // Storage can be full or blocked; the wizard keeps working without it.
    }
  }, [asked, step, step3Pane, cityKey, cityChosen, arrivalCity, airportCode, startDate, nights, people, budget, budgetMode, level, pace, interests, stayMode, stayKind, stayName, name, email, whatsapp])

  // Back moves one step back inside the wizard instead of leaving the page.
  useEffect(() => {
    if (!restoredRef.current) return
    window.history.pushState({ safarStep: step }, '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  useEffect(() => {
    const onPop = () => {
      // Back leaves search mode before it leaves the step.
      if (searchOpenRef.current) {
        closeStaySearch(true)
        return
      }
      setStep((current) => (current > 1 ? ((current - 1) as Step) : current))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  function chooseCity(key: string) {
    if (destinations.find((dest) => dest.key === key)?.comingSoon) return
    setCityKey(key)
    setCityChosen(true)
    refocus()
    setError(null)
  }

  /** A pin on the map means the same thing as the control on the step in front of it. */
  function selectOnMap(key: string) {
    if (step !== 1) return chooseCity(key)
    const destination = destinations.find((dest) => dest.key === key)
    const landed = destination && arrivals.find((row) => row.open && row.name === destination.name)
    if (!landed) return
    setArrivalCity(landed.name)
    refocus()
    setAirportCode(null)
    setError(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    // A Continue from the collapsed sheet opens it first, so the answer it asks for is on
    // screen. The checks below are the same ones the expanded sheet runs.
    if (sheetCollapsed) expandSheet()
    if (step < LAST_STEP) {
      // On a phone step 3 is three panes: Continue walks them before it leaves the step.
      if (phone && step === 3 && step3Pane < STEP3_PANES - 1) {
        const blocking = problemsIn(3).filter((problem) => (PANE_OF_FIELD[problem.field] ?? 0) === step3Pane)
        if (blocking.length > 0) {
          setTried((previous) => [...new Set([...previous, ...blocking.map((problem) => problem.field)])])
          setError(null)
          focusField(blocking[0].field)
          return
        }
        setError(null)
        setStep3Pane(step3Pane + 1)
        return
      }
      return goTo(nextStep(step))
    }
    const blocking = problemsIn(LAST_STEP)
    if (blocking.length > 0) {
      setTried((previous) => [...new Set([...previous, ...blocking.map((problem) => problem.field)])])
      // The review step has no inputs of its own: say it there rather than nowhere.
      setError(blocking[0].message)
      focusField(blocking[0].field)
      return
    }
    setError(null)
    setTried([])
    setBusy(true)
    try {
      const phone = whatsapp.trim() ? whatsapp.trim().replace(/^00/, '+').replace(/^(?!\+)/, '+') : ''
      const input = createPlanSchema.parse({
        travellerName: name,
        travellerContact: email.trim() || phone,
        whatsapp: phone || undefined,
        city: arrivalName,
        cities: [arrivalName],
        startDate,
        nights,
        people,
        interests,
        pace,
        arrivalTime,
        arrivalClock,
        stayMode,
        stayKind: stayMode === 'recommend' ? (stayKind ?? undefined) : undefined,
        stayName: stayMode === 'booked' ? stayName : undefined,
        level,
        budgetMode,
        budgetCents: budgetMode === 'set' ? Math.round(budgetValue * 100) : undefined,
        arrivalAirport: airport?.code,
        locale,
      })
      const created = await apiFetch<{ plan: { id: string; publicToken: string } }>(apiPath('/plans'), { method: 'POST', body: JSON.stringify(input) })
      // First number given by a signed-in traveller: keep it for the next trip.
      if (account && !isWhatsappNumber(account.phone)) {
        await apiFetch(apiPath('/me/profile?role=traveller'), { method: 'PATCH', body: JSON.stringify({ phone }) }).catch(() => undefined)
      }
      rememberTrip(created.plan.id, created.plan.publicToken)
      router.push(embedded && account ? `/me/plans/${created.plan.id}` : `/plan/${created.plan.publicToken}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : st('Could not build the plan.'))
      setBusy(false)
    }
  }

  // The phone's step rail: a thin warm hairline threaded through the circles. A step you
  // have passed is soft orange with a check, the step you are on is the solid orange disc
  // carrying that step's own icon, and the ones still ahead are quiet.
  // The lens keeps its element between steps so it glides; each move replays the squish.
  const lensRef = useRef<HTMLSpanElement>(null)
  const lensStepRef = useRef(step)
  useEffect(() => {
    const prev = lensStepRef.current
    if (prev === step) return
    lensStepRef.current = step
    const lens = lensRef.current
    const track = lens?.parentElement
    if (!lens || !track || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // A drop of water: it stretches out from the old step until it touches the new one,
    // then its tail is pulled in and it wobbles as it settles.
    const size = lens.offsetWidth
    const unit = (track.clientWidth - size) / (shownSteps.length - 1)
    const from = railPos(prev) * unit
    const to = railPos(step) * unit
    const lo = Math.min(from, to)
    const span = Math.abs(to - from) + size
    lens.animate(
      [
        { left: `${from}px`, width: `${size}px`, transform: 'translateY(-50%) scale(1, 1)', easing: 'cubic-bezier(0.5, 0, 0.3, 1)' },
        { left: `${lo}px`, width: `${span}px`, transform: 'translateY(-50%) scale(1, 0.72)', offset: 0.45, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' },
        { left: `${to}px`, width: `${size}px`, transform: 'translateY(-50%) scale(1.12, 0.9)', offset: 0.78, easing: 'ease-out' },
        { left: `${to}px`, width: `${size}px`, transform: 'translateY(-50%) scale(1, 1)' },
      ],
      { duration: 760 },
    )
  }, [step])

  const stepRail = () => (
    <div className="relative">
      {/* Phone: a dark-to-clear shade at the top of the screen so the glass reads over any map. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-8 -z-10 h-[calc(100%+5rem)] bg-gradient-to-b from-[#0f1424]/60 via-[#0f1424]/25 to-transparent sm:hidden"
      />
      {/* Liquid-glass rail: no panel behind it. Each step is its own floating glass
          bubble, and a warm glass lens slides between them, stretching as it travels. */}
      <ol className="relative flex items-center justify-between">
        <span
          ref={lensRef}
          aria-hidden="true"
          className="tw-lens pointer-events-none absolute top-1/2 h-10 w-10 -translate-y-1/2 rounded-full"
          style={{ left: `calc((100% - 2.75rem) * ${railPos(step) / (shownSteps.length - 1)})` }}
        />
        {/* Ripple where the drop lands. */}
        <span
          key={`ripple-${step}`}
          aria-hidden="true"
          className="tw-ripple pointer-events-none absolute top-1/2 z-[4] h-10 w-10 rounded-full"
          style={{ left: `calc((100% - 2.75rem) * ${railPos(step) / (shownSteps.length - 1)})` }}
        />
        {shownSteps.map(({ title, Icon, number }, index) => {
          const active = step === number
          const done = step > number
          return (
            <li
              key={title}
              className={cn('tw-rail-dot relative z-10 flex h-11 w-11 shrink-0 items-center justify-center', railIn && 'tw-rail-dot--in')}
              style={{ '--dot-i': index } as CSSProperties}
            >
              {/* The target is 44 square and the glass bubble inside stays 36, so the rail
                  looks exactly as it did and every step is a real thumb target. The press
                  squish moved onto the bubble, so the target cannot shrink under a press. */}
              <button
                type="button"
                onClick={() => goTo(number)}
                aria-current={active ? 'step' : undefined}
                aria-label={st(title)}
                className="group flex h-11 w-11 items-center justify-center rounded-full"
              >
                <span
                  className={cn(
                    'tw-glass flex h-9 w-9 items-center justify-center rounded-full transition-[transform,color,background] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-active:scale-90',
                    active ? 'tw-glass--active text-white' : done ? 'text-safar-orangeInk' : 'text-[#7c6a5e]',
                  )}
                >
                  {done && !active ? (
                    <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                  ) : (
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
      {/* Where you are, in words: a small glass pill that rolls in with each step. */}
      <div className="mt-1.5 flex justify-center">
        <p key={step} className="tw-rail-label tw-glass flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold">
          <span className="text-safar-orangeInk">
            {railPos(step) + 1}/{shownSteps.length}
          </span>
          <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#e7a57a]" />
          <span className="text-[#1e2139]">{st(STEPS[step - 1].title)}</span>
        </p>
      </div>
    </div>
  )

  // The step tabs: above the card on a desktop, the top row of the sheet on a phone.
  const stepTabs = (className?: string) => (
    <ol className={cn('flex gap-1 rounded-[22px]', className)}>
          {shownSteps.map(({ title, tab, Icon, number }) => {
            const active = step === number
            const done = step > number
            return (
              <li key={title} className={'min-w-0 flex-1'}>
                <button
                  type="button"
                  onClick={() => goTo(number)}
                  aria-current={active ? 'step' : undefined}
                  aria-label={st(title)}
                  className={cn(
                    'flex w-full items-center justify-center gap-2.5 rounded-[18px] px-1.5 py-2.5 transition-all max-sm:gap-1 max-sm:py-1 sm:px-3',
                    active ? 'bg-white shadow-[0_12px_24px_-16px_rgba(180,85,45,0.8)]' : 'hover:bg-white/50',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors max-sm:h-6 max-sm:w-6',
                      active
                        ? 'text-white shadow-[0_6px_14px_-6px_rgba(168,67,26,0.85)] bg-safar-orange'
                        : done
                          ? 'bg-[#fdba74] text-[#7c2d12]'
                          : 'bg-white text-[#5f6673]',
                    )}
                  >
                    {done ? <Check className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" strokeWidth={3} aria-hidden="true" /> : <Icon className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5" aria-hidden="true" />}
                  </span>
                  <span className={cn('hidden tw-body font-bold leading-tight', active ? 'sm:block' : 'lg:block', active || done ? 'text-[#1e2139]' : 'text-[#6b7280]')}>
                    {st(tab ?? title)}
                  </span>
                </button>
              </li>
            )
          })}
    </ol>
  )

  // On a phone the cards are one row that scrolls: open the step with the chosen city in view.
  useEffect(() => {
    if (step !== 2) return
    const row = cityRowRef.current
    if (!row || !window.matchMedia('(max-width: 639px)').matches) return
    const card = row.querySelector<HTMLElement>('[data-city-selected="true"]')
    // Centre the chosen card: parking it 10px from the edge clipped it on a narrow phone.
    if (card) row.scrollLeft = Math.max(0, card.offsetLeft - (row.clientWidth - card.clientWidth) / 2)
  }, [step, cityKey])

  // Phone entrance, played once: the map loads and is seen on its own, then the step
  // indicators drop in one after another, then the sheet rises over the map. Steps
  // after that keep the sheet in place and only slide their content.
  const introDoneRef = useRef(false)
  useLayoutEffect(() => {
    const phone = window.matchMedia('(max-width: 639px)').matches
    const wantsMotion = window.matchMedia('(prefers-reduced-motion: no-preference)').matches
    setSheetMotion(phone && wantsMotion)
    if (!phone || !wantsMotion) {
      introDoneRef.current = true
      return
    }
    setSheetIn(false)
    setRailIn(false)
  }, [])

  useEffect(() => {
    if (introDoneRef.current || !sheetMotion) return
    // No map on this step, or the map takes too long: don't keep the traveller waiting.
    const waitForMap = mapOnPhone && !mapReady
    // Once the entrance starts it always finishes: a later change must not cancel it.
    const play = () => {
      if (introDoneRef.current) return
      introDoneRef.current = true
      window.setTimeout(() => setRailIn(true), 220)
      window.setTimeout(() => setSheetIn(true), 620)
    }
    if (!waitForMap) {
      play()
      return
    }
    const wait = window.setTimeout(play, 3000)
    return () => window.clearTimeout(wait)
  }, [sheetMotion, mapReady, mapOnPhone])



  useEffect(() => {
    const viewport = window.visualViewport
    const read = () => {
      const visible = viewport ? viewport.height : window.innerHeight
      // A phone keyboard takes at least this much; smaller changes are browser chrome.
      setKeyboardOpen(window.matchMedia('(max-width: 639px)').matches && visible < window.innerHeight - 140)
    }
    read()
    viewport?.addEventListener('resize', read)
    viewport?.addEventListener('scroll', read)
    window.addEventListener('resize', read)
    return () => {
      viewport?.removeEventListener('resize', read)
      viewport?.removeEventListener('scroll', read)
      window.removeEventListener('resize', read)
    }
  }, [])

  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const measure = () => {
      const phone = window.matchMedia('(max-width: 639px)').matches
      const height = Math.round(form.getBoundingClientRect().height)
      // While the sheet is hidden its height is 0; keep the last real one so it returns
      // to the same place instead of jumping.
      if (phone && height > 0) {
        setSheetInset(height)
        // The map reserves the tallest the sheet gets on this step: the collapsed sheet is
        // shorter, so a fit that runs while it is collapsed still leaves room for it open.
        setRestingInset((previous) => Math.max(previous, height))
      } else if (!phone) setRestingInset(0)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(form)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  /** Phone: when the keyboard opens over a field, bring that field back into the sheet. */
  function keepFocusInView(event: FocusEvent<HTMLFormElement>) {
    const field = event.target
    if (!(field instanceof HTMLElement) || !field.matches('input, textarea, select')) return
    window.setTimeout(() => field.scrollIntoView({ block: 'center', behavior: 'smooth' }), 260)
  }

  return (
    <section id="start-planner" className={cn('vv-panel relative z-10 scroll-mt-28 max-sm:mt-0 max-sm:p-0', embedded ? 'tw-embedded' : '-mt-4 px-3 max-sm:h-[100dvh] sm:px-6 lg:mt-0 lg:h-[100dvh] lg:p-3')}>
      {/* Phone: the step indicators ride at the top of the screen over the map, small,
          leaving the sheet to hold nothing but the step. */}
      <div className={cn('pointer-events-none absolute inset-x-3 top-2 z-30 sm:hidden', embedded && 'hidden')}>
        <div className={cn('pointer-events-auto py-1 transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]', !railIn && '-translate-y-3 opacity-0')}>
          {stepRail()}
        </div>
      </div>

      {/* Phone: the steps with no map carry the warm scene above the sheet instead of flat
          cream. It sits under the rail and behind the sheet, and needs no asset to load. */}
      {!mapOnPhone && (
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden sm:hidden">
          {/* A real photo of the chosen city, washed toward the page colour so the
              headline stays readable: cream in light mode, night navy in dark mode. */}
          <div className="tw-scene-photo absolute inset-x-0 top-0 h-[64%]">
            <Image src={city.image} alt="" fill sizes="100vw" priority className="object-cover" style={{ objectPosition: city.focus }} />
          </div>
          <div className="tw-scene-veil absolute inset-0" />
        </div>
      )}

      {/* Phone: the search lives over the map, in its own panel under the indicators,
          so the sheet keeps only what the step needs. */}
      {(step === 2 || (step === 4 && stayMode === 'booked')) && (
        <div className="pointer-events-none absolute inset-x-2 z-30 sm:hidden" style={{ bottom: keyboardOpen ? 8 : sheetInset + 8 }}>
          <div
            className={cn(
              // The cities step has nothing to scroll; clipping would cut the glass shadow flat.
              step === 2 ? 'pointer-events-auto overflow-visible' : 'pointer-events-auto overflow-y-auto',
              // The cities step has no list under the field, so the pill floats on the map
              // with nothing around it. The stay step keeps its panel for the result list.
              step === 2
                ? 'rounded-none bg-transparent p-0 shadow-none'
                : 'rounded-[20px] bg-white/95 p-2 shadow-[0_18px_34px_-22px_rgba(30,33,57,0.65)] backdrop-blur',
              keyboardOpen ? 'max-h-[calc(100dvh-6rem)]' : 'max-h-[calc(100dvh-12rem)]',
            )}
          >
            {step === 2 ? (
              <div className="tw-search-glass flex h-[52px] items-center gap-3 rounded-full px-5">
                <Search className="h-5 w-5 shrink-0 text-[#1e2139]/80" strokeWidth={2.4} aria-hidden="true" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                  placeholder={st('Search for a destination...')}
                  aria-label={st('Search destinations')}
                  className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#1e2139] outline-none placeholder:text-[#1e2139]/55"
                />
              </div>
            ) : (
              <>
                {/* The same pill as the cities step, in the same place: the field is the step's
                    search, not a form field that happens to sit above the map. */}
                <div className="tw-search-glass flex h-[52px] items-center gap-2 rounded-full ps-5 pe-1.5">
                  <Search className="h-5 w-5 shrink-0 text-[#1e2139]/80" strokeWidth={2.4} aria-hidden="true" />
                  <input
                    ref={stayInputRef}
                    id="tw-stay"
                    type="search"
                    maxLength={200}
                    value={stayQuery}
                    onChange={(event) => {
                      setStayQuery(event.target.value)
                      setStaySubmitted(false)
                      openStaySearch()
                    }}
                    onFocus={openStaySearch}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        // Enter searches here; it must not submit the step.
                        event.preventDefault()
                        setStaySubmitted(true)
                        openStaySearch()
                      }
                      if (event.key === 'Escape') {
                        event.preventDefault()
                        closeStaySearch(true)
                      }
                    }}
                    placeholder={st('Riad, hotel or address')}
                    aria-label={st('Name or address of your riad or hotel')}
                    className="h-full min-w-0 flex-1 bg-transparent text-[15px] font-medium text-[#1e2139] outline-none placeholder:text-[#1e2139]/55 focus-visible:outline-none"
                  />
                  {stayQuery.trim() !== '' && (
                    <button
                      type="button"
                      onClick={() => closeStaySearch(true)}
                      aria-label={st('Clear search')}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#1e2139]/70 transition-colors hover:bg-[#1e2139]/10"
                    >
                      <X className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* The answer lives on the map side, where the map is: the count, or why
                    there is nothing to count. */}
                {staySubmitted && (
                  <p role="status" className="mt-1.5 rounded-[16px] bg-white/95 px-3.5 py-2 text-[12.5px] font-semibold leading-snug text-[#1e2139] shadow-[0_10px_24px_-18px_rgba(30,33,57,0.5)]">
                    {stayMatches.length + geoResults.length > 0
                      ? st('{n} places on the map. Tap one to choose it.', { n: stayMatches.length + geoResults.length })
                      : st('No place matches “{query}”. Try a name, a street or a neighbourhood.', { query: stayQuery.trim() })}
                  </p>
                )}
                {(stayMatches.length > 0 || geoResults.length > 0) && (
                  <ul className="mt-1.5 max-h-[9.5rem] space-y-1.5 overflow-y-auto pe-0.5">
                    {stayMatches.map((match) => (
                      <li key={match.id}>
                        <button
                          type="button"
                          onClick={() => chooseStay(cleanServiceTitle(match.title), null)}
                          className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#f0e4da] bg-white px-3.5 py-2 text-start"
                        >
                          <span className="min-w-0">
                            <span className="block truncate tw-body font-bold text-[#1e2139]">{cleanServiceTitle(match.title)}</span>
                            <span className="block text-[12px] text-[#6b7280]">{money(match.priceCents)} / night</span>
                          </span>
                          <MapPin className="h-4 w-4 shrink-0 text-safar-orangeInk" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                    {geoResults.map((place) => (
                      <li key={place.id}>
                        <button
                          type="button"
                          onClick={() => chooseStay(place.name, place)}
                          className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#f0e4da] bg-white px-3.5 py-2 text-start"
                        >
                          <span className="min-w-0">
                            <span className="block truncate tw-body font-bold text-[#1e2139]">{place.name}</span>
                            <span className="block truncate text-[12px] text-[#6b7280]">{place.address}</span>
                            {geoRates[place.id] && (
                              <span className="mt-0.5 block text-[12px] text-[#6b7280]">
                                {st('Third-party rate')}: {geoRates[place.id].provider}{' '}
                                <span className="font-bold text-[#1e2139]">
                                  {new Intl.NumberFormat('en-GB', { style: 'currency', currency: geoRates[place.id].currency, maximumFractionDigits: 0 }).format(geoRates[place.id].amount)}
                                </span>
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 rounded-full bg-[#fdf6f1] px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-safar-orangeInk">{st('address')}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}
      <div ref={cardRef} className="mx-auto max-w-[1380px] scroll-mt-24 rounded-[30px] bg-white p-3 shadow-[0_36px_80px_-44px_rgba(143,63,31,0.45)] max-sm:contents sm:p-4 lg:flex lg:h-full lg:flex-col lg:rounded-[24px]">
        {/* Progress tabs (desktop; on a phone they are pinned over the map) */}
        {!embedded && stepTabs('bg-[#fdf1e8] p-1.5 max-sm:hidden')}

        <div className="mt-3 grid gap-3 max-sm:contents lg:mt-3 lg:grid-cols-[minmax(0,480px)_minmax(0,1fr)] lg:flex-1 lg:min-h-0 lg:gap-4">
          <form
              ref={formRef}
              style={
                // The entrance is the only time the sheet moves as a whole; after that it
                // collapses by giving up its content, so its bottom edge never leaves the
                // bottom of the screen. There is no cap to get wrong here: the content gives up
                // all of its height, so the sheet is exactly the handle, the action row and its
                // own padding, and nothing has to be added up to know that.
                sheetMotion && !sheetIn ? { transform: 'translateY(100%)', transition: 'none' } : undefined
              }
              onSubmit={submit}
              onFocus={keepFocusInView}
              noValidate
              className={cn(
                'flex min-w-0 flex-col max-sm:absolute max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-20 max-sm:overflow-hidden max-sm:rounded-t-[28px] max-sm:tw-sheet-glass max-sm:px-2.5 max-sm:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-sm:pt-1.5 max-sm:shadow-[0_-30px_60px_-30px_rgba(30,33,57,0.45)]',
                // Desktop: the column fills the screen, the step scrolls inside it and the
                // action row stays at the bottom, so Continue is never below the fold.
                'lg:h-full lg:min-h-0 lg:px-4 lg:pb-1 lg:pt-0',
                // The sheet rises into place on a step change; reduced motion gets it flat.
                'max-sm:will-change-transform',
                // Dragging must never select the sheet's text.
                sheetDragRef.current ? 'max-sm:select-none' : '',
                // One sheet geometry for all seven steps: the review used to drop the sheet's
                // surface, so its heading printed over the map photo while every other step's
                // heading sat on white.
                // The cities row is full-bleed, so the sheet and the step give up their
                // side padding here; the step's own blocks carry the inset instead.
                step === 2 && 'max-sm:px-0',
                // Keyboard up on a search step: the sheet steps aside completely.
                keyboardOpen && (step === 2 || (step === 4 && stayMode === 'booked')) && 'max-sm:hidden',
                // With the map behind it the sheet stops short of the top; on the steps
                // that do not need the map it takes the whole screen.
                // The indicators are pinned above the sheet on a phone, so the sheet
                // starts under them and never covers them.
                'max-sm:mt-14',
                step === 4 && stayMode === 'booked'
                  ? // Placing a booked stay needs a real map above the sheet, not a sliver.
                    'max-sm:max-h-[62%]'
                  : mapOnPhone
                    ? 'max-sm:max-h-[calc(100%-7rem)]'
                    : 'max-sm:max-h-[calc(100%-6.25rem)]',
              )}
            >
            {/* Phone sheet: the grab handle, then the step itself. */}
            <div
              ref={handleRef}
              role="button"
              tabIndex={0}
              aria-label={sheetCollapsed ? st('Show the form') : st('Drag to resize')}
              aria-expanded={!sheetCollapsed}
              onPointerDown={(event) => {
                sheetDragRef.current = {
                  startY: event.clientY,
                  // Collapsed, the content has no height to give back: the drag measures
                  // against the height it will have again when it opens.
                  startHeight: contentRef.current?.offsetHeight || contentHeight || 0,
                }
                if (collapsed) setDragHeight(0)
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={(event) => {
                const drag = sheetDragRef.current
                if (!drag) return
                const dy = event.clientY - drag.startY
                if (Math.abs(dy) > 6) sheetMovedAtRef.current = Date.now()
                // Down gives up content, up takes it back. Clamped, so the sheet only ever
                // moves between fully open and fully collapsed.
                setDragHeight(Math.max(0, Math.min(drag.startHeight, drag.startHeight - dy)))
              }}
              onPointerUp={() => {
                const drag = sheetDragRef.current
                if (!drag) return
                sheetDragRef.current = null
                // A tap is the click's business: only a real drag settles the position here,
                // otherwise a tap would settle it and then toggle it back.
                if (Date.now() - sheetMovedAtRef.current < 400) {
                  const gone = dragHeight ?? (collapsed ? 0 : drag.startHeight)
                  setCollapsed(gone < drag.startHeight * 0.66)
                }
                setDragHeight(null)
              }}
              onPointerCancel={() => {
                sheetDragRef.current = null
                setDragHeight(null)
              }}
              onLostPointerCapture={() => {
                // If the pointer goes away mid-drag, the sheet still lands in one of its two
                // positions rather than sitting half open.
                if (!sheetDragRef.current) return
                sheetDragRef.current = null
                setDragHeight(null)
              }}
              onClick={() => {
                // The click a drag ends with is the only one ignored, and only just after it.
                if (Date.now() - sheetMovedAtRef.current < 400) return
                toggleSheet()
              }}
              onKeyDown={(event) => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setCollapsed(true)
                }
                if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setCollapsed(false)
                }
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  toggleSheet()
                }
              }}
              className={cn(
                'mx-auto mb-1.5 mt-0.5 flex h-5 w-16 shrink-0 touch-none select-none items-center justify-center rounded-full sm:hidden',
                step === 7 && 'max-sm:hidden',
              )}
            >
              <span className="h-1 w-10 rounded-full bg-[#e7dcd3]" aria-hidden="true" />
            </div>
            <div
              key={step}
              data-dir={stepDirRef.current === 1 ? 'fwd' : 'back'}
              ref={contentRef}
              aria-hidden={sheetCollapsed ? true : undefined}
              onTouchStart={(event) => {
                if (!phone || event.touches.length !== 1) {
                  sheetSwipeRef.current = null
                  return
                }
                const box = contentRef.current
                if (!box) return
                sheetSwipeRef.current = {
                  startY: event.touches[0].clientY,
                  startX: event.touches[0].clientX,
                  startTop: box.scrollTop,
                  claimed: false,
                }
              }}
              onTouchMove={(event) => {
                const swipe = sheetSwipeRef.current
                if (!swipe || swipe.claimed || event.touches.length !== 1) return
                const box = contentRef.current
                if (!box) return
                // Scrolled down when the finger landed, or scrolled down since: the drag belongs
                // to the list. Pulling the sheet out from under a list that is moving is the one
                // thing this gesture must never do.
                if (swipe.startTop > 0 || box.scrollTop > 0) return
                const dy = event.touches[0].clientY - swipe.startY
                const dx = event.touches[0].clientX - swipe.startX
                if (dy < SHEET_SWIPE_PX) return
                // A sideways drag belongs to a row that scrolls sideways, not to the sheet.
                if (dy <= Math.abs(dx) * 1.2) return
                swipe.claimed = true
                // The same guard the handle uses: the click a drag ends with is the drag's echo.
                sheetMovedAtRef.current = Date.now()
                setCollapsed(true)
              }}
              onTouchEnd={() => {
                sheetSwipeRef.current = null
              }}
              onTouchCancel={() => {
                sheetSwipeRef.current = null
              }}
              onClickCapture={(event) => {
                // A finger that put the sheet down may lift over a tile. That click is the
                // gesture's echo, not a choice, so it stops here instead of picking something.
                if (Date.now() - sheetMovedAtRef.current < 400) {
                  event.preventDefault()
                  event.stopPropagation()
                }
              }}
              style={{
                // The content is what collapses: it gives up its height, the handle above it
                // and the action row below it stay exactly where they were.
                maxHeight: dragHeight !== null ? dragHeight : collapsed ? 0 : contentHeight || undefined,
                // max-height cannot take the padding with it: a box keeps its padding even at
                // zero height, which is the 30px that used to be left in the sheet. The padding
                // goes with the height, so the content is gone rather than thin.
                paddingTop: phone && collapsed ? 0 : undefined,
                paddingBottom: phone && collapsed ? 0 : undefined,
                // It fades out over the first part of the collapse, so the map is what is left.
                opacity: dragHeight !== null ? Math.max(0, Math.min(1, dragHeight / 240)) : collapsed ? 0 : 1,
                pointerEvents: sheetCollapsed ? 'none' : undefined,
                // Clipped is not the same as gone: a field nobody can see must not take focus.
                visibility: sheetCollapsed ? 'hidden' : 'visible',
                transition:
                  dragHeight !== null || !sheetMotion
                    ? 'none'
                    : `max-height 420ms cubic-bezier(0.22, 1, 0.36, 1), padding 420ms cubic-bezier(0.22, 1, 0.36, 1), opacity 260ms ease-out${sheetCollapsed ? ', visibility 0s linear 420ms' : ', visibility 0s'}`,
              }}
              className={cn('tw-step flex-1 px-1.5 pb-4 pt-2 max-sm:min-h-0 max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:px-1 max-sm:pb-[calc(1.5rem+env(safe-area-inset-bottom))] max-sm:pt-1.5 sm:px-3 lg:min-h-0 lg:overflow-y-auto', step === 2 && 'max-sm:px-0 max-sm:pb-[calc(0.5rem+env(safe-area-inset-bottom))] max-sm:pt-1', step === 3 && 'max-sm:pb-0')}>
              {step === 1 && (
                <>
                  <StepTitle>{st('Where do you land?')}</StepTitle>
                  {/* One city open means the answer is a fact, not a choice: a picker with one
                      option above a radio group repeating it asked the same question three
                      times. The picker only appears when there is more than one city to land
                      in, and the airport list only when the city has more than one airport. */}
                  {openArrivals.length > 1 ? (
                    <div className="mt-4 max-sm:mt-2.5">
                      <CityPicker
                        label={st('Arrival city')}
                        options={arrivals.map((row) => ({ key: row.name, name: row.name, comingSoon: false }))}
                        value={arrival ? [arrival.name] : []}
                        onChange={(names) => {
                          setArrivalCity(names[0] ?? null)
                          setPreviewCity(null)
                          refocus()
                          setAirportCode(null)
                          setError(null)
                        }}
                        onPreview={(key) => {
                          setPreviewCity(key)
                          refocus()
                        }}
                      />
                    </div>
                  ) : (
                    <div className="mt-4 flex items-center gap-3 rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] px-3.5 py-3 max-sm:mt-2.5">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-safar-orange text-white">
                        <Plane className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold text-[#1e2139]">{arrival?.name ?? city.name}</span>
                        {airport ? (
                          <span className="block truncate text-[12px] text-[#6b7280]">
                            {airport.name} · {airport.code}
                          </span>
                        ) : null}
                      </span>
                    </div>
                  )}
                  {arrival && arrival.airports.length > 1 && (
                    <div role="radiogroup" aria-label={st('Arrival airport')} className="mt-5 max-sm:mt-3">
                      <p className={FIELD_LABEL}>{st('Arrival airport')}</p>
                      <div className="grid gap-2 max-sm:gap-1.5">
                        {arrival.airports.map((a) => (
                          <Choice key={a.code} on={a.code === airport?.code} onClick={() => setAirportCode(a.code)} className="flex items-center gap-3 px-3 py-2.5 text-start max-sm:gap-2.5 max-sm:px-2.5 max-sm:py-1.5">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-safar-orange text-white max-sm:h-8 max-sm:w-8">
                              <Plane className="h-5 w-5 max-sm:h-4 max-sm:w-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 flex-1 truncate tw-body font-bold">{a.name}</span>
                            <span className="rounded-lg bg-white px-2 py-1 text-[12px] font-extrabold tracking-wide text-safar-orangeInk">{a.code}</span>
                          </Choice>
                        ))}
                      </div>
                    </div>
                  )}
                  {fieldMessage('airport')}
                </>
              )}

              {step === 2 && (
                <>
                  <div className="flex items-start gap-2.5 max-sm:gap-2 max-sm:px-3.5 max-sm:pt-0.5">
                    <span className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#fff1e6] text-safar-orangeInk max-sm:flex">
                      <PinGlyph className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-serif text-[23px] font-bold leading-tight max-sm:text-[18px] max-sm:leading-[1.15] sm:text-[26px]">{st('Which cities do you want to visit?')}</h2>
                      <p className="hidden text-[13.5px] text-[#6b7280] max-sm:mt-0.5 max-sm:block max-sm:text-[12px]">{st('Choose from popular destinations')}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex h-11 items-center gap-2 rounded-full border border-[#f3e7de] bg-[#fffdfb] px-4 transition-colors focus-within:border-safar-orange max-sm:hidden">
                    <Search className="h-4 w-4 shrink-0 text-[#9ca3af]" aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                      placeholder={st('Search for a destination...')}
                      aria-label={st('Search destinations')}
                      className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a1a5b3]"
                    />
                  </div>
                  {/* Phone: one row that slides off the edge instead of wrapping, with a
                      fade so the row reads as scrollable. Desktop keeps wrapping. */}
                  <div className="relative mt-3 max-sm:pointer-events-auto max-sm:mt-2 max-sm:px-3">
                    {/* A fade at each end, so the row reads as continuing instead of as a
                        chip cut in half at the edge of the screen. */}
                    <span className="pointer-events-none absolute inset-y-0 start-3 z-10 w-5 bg-gradient-to-r from-white to-transparent sm:hidden" aria-hidden="true" />
                    <span className="pointer-events-none absolute inset-y-0 end-3 z-10 w-6 bg-gradient-to-l from-white to-transparent sm:hidden" aria-hidden="true" />
                    <div className="flex flex-wrap gap-2 max-sm:-mx-1 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-1 max-sm:pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {buildCategoryPills(categories).map(({ key, label, Icon, iconClass }) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCategory(key)}
                        aria-pressed={category === key}
                        className="inline-flex min-h-[2.75rem] shrink-0 items-center"
                      >
                        {/* The target is 44 tall; the pill inside keeps its own height, so the row
                            looks exactly as it did and every tab is a real thumb target. */}
                        <span
                          className={cn(
                            'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12px] font-semibold transition-all max-sm:h-9 max-sm:gap-1.5 max-sm:px-3 max-sm:text-[12px]',
                            category === key
                              ? 'bg-safar-orange text-white max-sm:shadow-[0_10px_22px_-12px_rgba(168,67,26,0.9)]'
                              : 'border border-[#f0e8e2] bg-white hover:border-[#f7c7a4] max-sm:border-white/80 max-sm:bg-white/92 max-sm:shadow-[0_10px_22px_-16px_rgba(30,33,57,0.6)] max-sm:backdrop-blur',
                          )}
                        >
                          {Icon && <Icon className={cn('h-3.5 w-3.5', category === key ? 'text-white' : iconClass)} aria-hidden="true" />}
                          {st(label)}
                        </span>
                      </button>
                    ))}
                    </div>
                    
                  </div>

                  <div className="relative">
                    <div ref={cityRowRef} className="mt-4 max-sm:pointer-events-auto grid grid-cols-2 gap-3 max-sm:mt-2 max-sm:flex max-sm:flex-nowrap max-sm:gap-2 max-sm:overflow-x-auto max-sm:px-3.5 max-sm:py-2 max-sm:scroll-px-3.5 max-sm:snap-x max-sm:snap-mandatory max-sm:[scrollbar-width:none] sm:grid-cols-3 max-sm:[&::-webkit-scrollbar]:hidden">
                    {visible.map((dest) => {
                      const on = cityChosen && dest.key === cityKey
                      const soon = Boolean(dest.comingSoon)
                      return (
                        <button
                          key={dest.key}
                          type="button"
                          onClick={() => {
                            if (soon) {
                              setError(st('{city} is not open yet. We plan trips to Marrakech today and open each city as soon as we can deliver it there.', { city: dest.name }))
                              return
                            }
                            setError(null)
                            chooseCity(dest.key)
                          }}
                          aria-disabled={soon}
                          aria-pressed={on}
                          data-city-selected={on ? 'true' : undefined}
                          aria-label={soon ? st('{city} — coming soon', { city: dest.name }) : st('Choose {city}', { city: dest.name })}
                          className={cn(
                            'group relative h-[132px] overflow-hidden rounded-[18px] text-start transition-all duration-300 max-sm:h-[112px] max-sm:w-[138px] max-sm:shrink-0 max-sm:snap-start',
                            soon && 'cursor-help',
                            on ? 'ring-2 ring-safar-orange ring-offset-2 max-sm:-translate-y-1 max-sm:ring-offset-transparent max-sm:ring-[3px]' : !soon && 'hover:-translate-y-0.5',
                          )}
                        >
                          <Image
                            src={dest.image}
                            alt=""
                            fill
                            sizes="(min-width: 1024px) 220px, 45vw"
                            className={cn('object-cover transition-transform duration-500', soon ? 'opacity-60' : 'group-hover:scale-105')}
                            style={{ objectPosition: dest.focus }}
                          />
                          <span className="absolute inset-0 bg-gradient-to-t from-[#0f1424]/90 via-[#0f1424]/15 to-transparent" aria-hidden="true" />
                          {/* One treatment for a city we cannot plan yet: a muted photo, a
                              sand bar, and the words first, so the card cannot read as live. */}
                          {soon && (
                            <span className="absolute inset-x-0 top-0 bg-[#f6e3d4] px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider text-safar-orangeInk">
                              {st('Coming soon')}
                            </span>
                          )}
                          {on && (
                            <span className="absolute end-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-safar-orange text-white">
                              <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                            </span>
                          )}
                          <span className="absolute inset-x-3 bottom-2.5 text-white">
                            <span className="flex items-center gap-1.5 tw-body font-bold">
                              <PinGlyph className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{dest.name}</span>
                            </span>
                            <span className="block truncate text-[12px] text-white/80">{dest.tagline}</span>
                            {/* The tick is not the only thing that says it: the card says it. */}
                            {on && <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-[#fdba74]">{st('Selected')}</span>}
                          </span>
                        </button>
                      )
                    })}
                    {visible.length === 0 && (
                      <div className="col-span-full rounded-[18px] border border-dashed border-[#f3e2d6] bg-[#fffaf6] px-4 py-10 text-center">
                        <p className="text-sm font-bold">{st('No destinations found')}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setQuery('')
                            setCategory('all')
                          }}
                          className="mt-1 text-xs font-bold text-safar-orangeInk hover:underline"
                        >
                          {st('Clear filters')}
                        </button>
                      </div>
                    )}
                  </div>
                  {/* The row scrolls on a phone: fade its trailing edge so the card cut at the
                      edge reads as "there is more", not as a layout mistake. */}
                  <span className="pointer-events-none absolute inset-y-0 end-0 z-10 w-6 bg-gradient-to-l from-white to-transparent sm:hidden" aria-hidden="true" />
                  </div>
                  {fieldMessage('city')}
                </>
              )}

              {step === 3 && (
                <>
                  <div className="max-sm:mt-1">
                    <div className="flex items-center gap-2.5">
                      <Plane className="h-6 w-6 shrink-0 text-safar-orange" aria-hidden="true" />
                      <StepTitle>{st('When, how many, how much?')}</StepTitle>
                    </div>
                    <span className="mt-1.5 block h-[3px] w-11 rounded-full bg-safar-orange" aria-hidden="true" />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-4 max-sm:mt-3 max-sm:gap-2 sm:grid-cols-2">
                    {/* Pane one on a phone: when he lands and how many are coming. A desktop
                        column shows all three panes together, as it always did. */}
                    <div className={cn('col-span-2 grid grid-cols-2 gap-4 max-sm:gap-2', step3Pane !== 0 && 'max-sm:hidden')}>
                    {/* Arrival: the day and the landing time belong together. */}
                    <div className="col-span-2 rounded-[18px] border border-[#f0e4da] bg-white p-3">
                      <p className="mb-2 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1e2139]">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        {st('Your arrival')}
                      </p>
                      <label className={FIELD_LABEL} htmlFor="tw-date">{st('Arrival day')}</label>
                      <TripCalendar
                        id="tw-date"
                        value={startDate}
                        nights={nights}
                        min={minDate}
                        locale={locale}
                        onChange={(day) => {
                          setStartDate(day)
                          setError(null)
                        }}
                      />
                      {fieldMessage('date')}
                      <p className="mb-2 mt-4 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1e2139]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {st('When do you land?')}
                      </p>
                      <ArrivalTimeField value={arrivalClock} onChange={setArrivalClock} />
                    </div>
                    </div>
                    <div className={cn('col-span-2 grid gap-4 max-sm:gap-2', step3Pane !== 1 && 'max-sm:hidden')}>
                      {/* Nights, travellers and the level of service are the three answers
                          that decide what the trip costs, so they share a pane. */}
                      <div className="grid grid-cols-2 gap-4 max-sm:gap-2">
                        <Stepper label={st('Nights')} value={nights} min={1} max={60} onChange={setNights} />
                        <Stepper label={st('Travellers')} value={people} min={1} max={20} onChange={setPeople} />
                      </div>
                      <div>
                      <p className="mb-2 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1e2139]">
                        {st('Level of service')}
                      </p>
                      <div role="radiogroup" aria-label={st('Level of service')} className="grid grid-cols-3 gap-2">
                        {LEVELS.map((value) => {
                          const { label, hint, Icon } = LEVEL_INFO[value]
                          return (
                            <Choice key={value} on={level === value} onClick={() => setLevel(value)} className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2.5 text-start sm:gap-x-2.5 sm:p-3">
                              <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl max-sm:h-7 max-sm:w-7', level === value ? 'bg-safar-orange text-white' : 'bg-[#fdf1e8] text-safar-orangeInk')}>
                                <Icon className="h-5 w-5 max-sm:h-3.5 max-sm:w-3.5" aria-hidden="true" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-[14px] font-bold max-sm:text-[12px] max-sm:leading-tight">{st(label)}</span>
                                <span className="mt-0.5 block text-[12px] leading-snug text-[#6b7280] max-sm:hidden">{st(hint)}</span>
                                {level === value && (
                                  <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wide text-safar-orangeInk max-sm:text-[9px]">{st('Selected')}</span>
                                )}
                              </span>
                              {estimates && estimates[value] > 0 && <span className="w-full shrink-0 text-[14px] font-extrabold text-safar-orangeInk max-sm:text-[12px]">≈ {money(estimates[value])}</span>}
                            </Choice>
                          )
                        })}
                      </div>
                      {/* The three levels used to differ by name only on a phone, where their
                          descriptions are hidden inside the cards. This line says what the
                          chosen level adds, at every width. */}
                      <p className="mt-2 text-[12px] leading-snug text-[#6b7280]" aria-live="polite">
                        <strong className="font-bold text-[#1e2139]">{st(LEVEL_INFO[level].label)}</strong>
                        {' — '}
                        {st(LEVEL_INFO[level].hint)}
                      </p>
                      {noPriceYet && (
                        <p className="mt-2 text-[12px] leading-snug text-[#6b7280]">
                          {st('We cannot price a level in {city} yet: there are no stays or activities here to price against. The estimate appears once there are.', { city: city.name })}
                        </p>
                      )}
                    </div>
                    </div>
                    <div className={cn('col-span-2', step3Pane !== 2 && 'max-sm:hidden')}>
                      <p className="mb-2 flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-[0.12em] text-[#1e2139]">
                        {st('Budget')}
                      </p>
                      <div role="radiogroup" aria-label={st('Budget')} className="grid grid-cols-2 items-stretch gap-2">
                        {(['auto', 'set'] as const).map((mode) => {
                          const Icon = mode === 'auto' ? Calculator : Wallet
                          return (
                            <Choice key={mode} on={budgetMode === mode} onClick={() => { setBudgetMode(mode); setError(null) }} className="flex items-center gap-2.5 self-stretch px-3 py-3 text-start tw-body font-bold">
                              <Icon className="h-5 w-5 shrink-0 text-safar-orangeInk" aria-hidden="true" />
                              <span className="min-w-0 flex-1 leading-snug">{st(mode === 'auto' ? 'Calculate it for me' : 'I have a budget')}</span>
                            </Choice>
                          )
                        })}
                      </div>
                      <p className="mt-2 text-[12px] leading-snug text-[#6b7280]">
                        {st('Nothing is added on top of the prices you see, and nothing is charged unless you approve the plan.')}
                      </p>
                    </div>
                    {budgetMode === 'set' && (
                    <div className={cn('tw-step col-span-2', step3Pane !== 2 && 'max-sm:hidden')}>
                      <label className={FIELD_LABEL} htmlFor="tw-budget">{st('Total budget (EUR)')}</label>
                      <input
                        id="tw-budget"
                        type="number"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        min={10}
                        step={50}
                        value={budget}
                        onChange={(event) => setBudget(event.target.value)}
                        // On a phone this field appears because he tapped "I have a budget",
                        // so it takes the focus and the number pad with it.
                        ref={(el) => {
                          if (el && window.matchMedia('(max-width: 639px)').matches) el.focus({ preventScroll: true })
                        }}
                        className={cn(FIELD_INPUT, 'text-lg font-bold')}
                      />
                      {fieldMessage('budget')}
                      <input
                        type="range"
                        aria-label={st('Total budget (EUR)')}
                        min={200}
                        max={5000}
                        step={50}
                        value={Math.min(5000, Math.max(200, budgetValue || 200))}
                        onChange={(event) => setBudget(event.target.value)}
                        className="mt-4 w-full cursor-pointer accent-[#ea580c] max-sm:hidden"
                      />
                      <div className="mt-3 flex flex-wrap gap-2 max-sm:hidden">
                        {BUDGETS.map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setBudget(String(value))}
                            aria-pressed={budgetValue === value}
                            className={cn(
                              'h-9 rounded-full px-4 text-[12px] font-bold transition-all',
                              budgetValue === value ? 'bg-safar-orange text-white' : 'border border-[#f0e8e2] bg-white hover:border-[#f7c7a4]',
                            )}
                          >
                            {money(value * 100)}
                          </button>
                        ))}
                      </div>
                    </div>
                    )}
                    {/* Which of the three panes he is on, and a way to any of them. */}
                    {phone && (
                      <div className="col-span-2 flex items-center justify-between gap-2 max-sm:mb-5 max-sm:mt-[3px] max-sm:h-5">
                        <span className="text-[12px] font-bold text-[#6b7280]">
                          {st('Part {n} of {total}', { n: step3Pane + 1, total: STEP3_PANES })}
                        </span>
                        <div className="flex items-center">
                          {[0, 1, 2].map((pane) => (
                            <button
                              key={pane}
                              type="button"
                              onClick={() => setStep3Pane(pane)}
                              aria-label={st('Part {n} of {total}', { n: pane + 1, total: STEP3_PANES })}
                              aria-current={step3Pane === pane ? 'step' : undefined}
                              className="flex h-11 w-11 items-center justify-center"
                            >
                              <span
                                className={cn('h-2.5 rounded-full transition-all', step3Pane === pane ? 'w-5 bg-safar-orange' : 'w-2.5 bg-[#e7dcd3]')}
                                aria-hidden="true"
                              />
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}

              {step === 4 && (
                <>
                  <StepTitle>{st('Where will you sleep?')}</StepTitle>
                  <div role="radiogroup" aria-label={st('Your stay')} className="mt-4 grid gap-3 max-sm:mt-2.5 max-sm:gap-2.5 sm:grid-cols-2">
                    {(['recommend', 'booked'] as const).map((mode) => {
                      const Icon = mode === 'recommend' ? Sparkles : CheckCircle2
                      return (
                        <Choice
                          key={mode}
                          on={stayMode === mode}
                          onClick={() => { setStayMode(mode); setError(null) }}
                          className="flex items-center gap-3 p-2.5 text-start max-sm:gap-2 max-sm:p-2 sm:flex-col sm:items-start sm:p-4"
                        >
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-safar-orange text-white max-sm:h-9 max-sm:w-9 max-sm:rounded-[10px]">
                            <Icon className="h-5 w-5 max-sm:h-4 max-sm:w-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[15px] font-bold max-sm:text-[13.5px]">{st(mode === 'recommend' ? 'Find one for me' : 'I already booked')}</span>
                            <span className={cn('mt-1 block text-[12.5px] leading-snug text-[#6b7280] max-sm:mt-0.5 max-sm:text-[12px] max-sm:leading-tight', stayMode !== mode && 'max-sm:hidden')}>
                              {st(mode === 'recommend' ? 'We choose a riad or hotel that fits your budget and group.' : 'We plan around it and take you there from the airport.')}
                            </span>
                          </span>
                        </Choice>
                      )
                    })}
                  </div>

                  {stayMode === 'booked' ? (
                    <div className="mt-4 max-sm:mt-2.5">
                      <div className="max-sm:hidden">
                        <Field id="tw-stay-desktop" label={st('Name or address of your riad or hotel')} Icon={MapPin}>
                          <input id="tw-stay-desktop" maxLength={200} value={stayName} onChange={(e) => { setStayName(e.target.value); setStayQuery(e.target.value); setGeoPick(null); setError(null) }} className={cn(FIELD_INPUT, 'ps-11')} />
                          {fieldMessage('stay')}
                        </Field>
                      </div>
                      {stayName.trim() && (
                        <p className="hidden items-center gap-1.5 tw-body font-bold text-[#1e2139] max-sm:flex">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-safar-orangeInk" aria-hidden="true" />
                          <span className="truncate">{stayName}</span>
                        </p>
                      )}
                      <div className="max-sm:hidden">
                      {stayMatches.length > 0 && (
                        // The matches scroll in their own box on a phone, so the step
                        // above the bar never slides under it.
                        <ul className="mt-2 space-y-1.5 max-sm:max-h-[8.75rem] max-sm:overflow-y-auto max-sm:pe-0.5">
                          {stayMatches.map((match) => (
                            <li key={match.id}>
                              <button
                                type="button"
                                onClick={() => { setStayName(cleanServiceTitle(match.title)); setGeoPick(null); setError(null) }}
                                className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#f0e4da] bg-white px-3.5 py-2.5 text-start transition-colors hover:border-[#fdba74] max-sm:py-2"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-[13.5px] font-bold text-[#1e2139]">{cleanServiceTitle(match.title)}</span>
                                  <span className="block text-[12px] text-[#6b7280]">{money(match.priceCents)} / night</span>
                                </span>
                                <MapPin className="h-4 w-4 shrink-0 text-safar-orangeInk" aria-hidden="true" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      {geoResults.length > 0 && (
                        <ul className="mt-1.5 space-y-1.5 max-sm:max-h-[7.5rem] max-sm:overflow-y-auto max-sm:pe-0.5">
                          {geoResults.map((place) => (
                            <li key={place.id}>
                              <button
                                type="button"
                                onClick={() => { setStayName(place.name); setGeoPick(place); setError(null) }}
                                className="flex w-full items-center justify-between gap-3 rounded-[18px] border border-[#f0e4da] bg-white px-3.5 py-2.5 text-start transition-colors hover:border-[#fdba74] max-sm:py-2"
                              >
                                <span className="min-w-0">
                                  <span className="block truncate text-[13.5px] font-bold text-[#1e2139]">{place.name}</span>
                                  <span className="block truncate text-[12px] text-[#6b7280]">{place.address}</span>
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5">
                                  {place.priceLevel && (
                                    <span className="rounded-full bg-[#fff4ec] px-2 py-0.5 text-[12px] font-bold text-safar-orangeInk">{place.priceLevel}</span>
                                  )}
                                  <span className="rounded-full bg-[#fdf6f1] px-2 py-0.5 text-[12px] font-bold uppercase tracking-wide text-safar-orangeInk">{st('address')}</span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* A phone gets one scrolling line of small chips; a desktop keeps the grid. */}
                      <div
                        role="radiogroup"
                        aria-label={st('What do you prefer?')}
                        className="mt-1 flex flex-nowrap gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden"
                      >
                        {STAY_CHOICES.map(({ kind, label, Icon }) => (
                          <Choice
                            key={label}
                            on={stayKind === kind}
                            onClick={() => setStayKind(kind)}
                            className="flex w-auto shrink-0 flex-row items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold"
                          >
                            <Icon className="h-4 w-4 text-safar-orangeInk" aria-hidden="true" />
                            {st(label)}
                          </Choice>
                        ))}
                      </div>
                      <div
                        role="radiogroup"
                        aria-label={st('What do you prefer?')}
                        className="grid grid-cols-2 gap-2 max-sm:hidden sm:grid-cols-4"
                      >
                        {STAY_CHOICES.map(({ kind, label, Icon }) => (
                          <Choice
                            key={label}
                            on={stayKind === kind}
                            onClick={() => setStayKind(kind)}
                            className="flex flex-col items-center gap-1.5 px-2 py-3 tw-body font-bold"
                          >
                            <Icon className="h-5 w-5 text-safar-orangeInk" aria-hidden="true" />
                            {st(label)}
                          </Choice>
                        ))}
                      </div>
                      {services !== null && areaStays.length === 0 && (
                        <div className="mt-4 rounded-[18px] border border-[#f3ece6] bg-[#fdf6f1] px-4 py-3.5">
                          <p className="text-[13.5px] font-bold text-[#1e2139]">{st('We are still adding stays in {city}', { city: city.name })}</p>
                          <p className="mt-1 text-[12.5px] leading-snug text-[#6b7280]">
                            {st('Tell us how you like to sleep and we will confirm a riad or hotel with our local partner before you pay anything.')}
                          </p>
                        </div>
                      )}
                      {services !== null && (
                        <ul className="mt-4 grid gap-2 max-sm:hidden">
                          {areaStays.slice(0, 3).map((s) => (
                            <li key={s.id} className="flex items-center justify-between gap-3 rounded-[18px] bg-[#fdf6f1] px-4 py-3">
                              <span className="min-w-0">
                                <span className="block truncate tw-body font-bold">{cleanServiceTitle(s.title)}</span>
                                {s.location && <span className="flex items-center gap-1 text-[12px] text-[#6b7280]"><MapPin className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{s.location}</span></span>}
                              </span>
                              <span className="shrink-0 tw-body font-bold text-safar-orangeInk">{money(s.priceCents)} <span className="font-medium text-[#6b7280]">{st('per night')}</span></span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </>
                  )}
                </>
              )}

              {step === 5 && (
                <>
                  <StepTitle>{st('What do you love?')}</StepTitle>
                  <p className="mt-1.5 tw-body text-[#6b7280]">
                    {interestsOptional
                      ? st('Nothing we can plan in {city} is live yet, so this step is optional: nothing chosen here could be planned today. Continue and we will build the rest of your trip without it.', { city: city.name })
                      : st('Choose what you love. We show the interests we can plan in {city} today and mark the rest as coming soon.', { city: city.name })}
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-2.5 max-sm:mt-2.5 max-sm:gap-2">
                    {INTERESTS.map((interest) => {
                      const { label, hint, Icon } = INTEREST_INFO[interest]
                      const on = interests.includes(interest)
                      // Only an interest this city can plan is offered, so the traveller learns
                      // what is missing here instead of after committing.
                      const covered = coveredInterests.has(interest)
                      return (
                        <button
                          key={interest}
                          type="button"
                          data-interest={interest}
                          aria-pressed={on}
                          // A city with nothing live cannot ask for a choice: the cards say so and
                          // the step passes without them. Where something is live, coverage stays a
                          // label and never a lock.
                          disabled={interestsOptional}
                          onClick={() => {
                            setError(null)
                            setInterests((list) => (on ? list.filter((i) => i !== interest) : [...list, interest]))
                          }}
                          className={cn(
                            'relative flex items-center gap-3 rounded-[18px] border p-3 text-start transition-all active:scale-[0.98]',
                            interestsOptional
                              ? 'cursor-default border-dashed border-[#e7dcd3] bg-[#fbf8f5]'
                              : on
                                ? 'border-safar-orange bg-[#fff4ec]'
                                : 'border-[#f3ece6] hover:border-[#f7c7a4]',
                          )}
                        >
                          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors', interestsOptional ? 'bg-[#f1eae3] text-[#75665A]' : on ? 'bg-safar-orange text-white' : 'bg-[#fdf1e8] text-safar-orangeInk')}>
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </span>
                          {/* The icon stays; a small tick in the corner marks the choice. */}
                          {on && (
                            <span className="absolute end-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-safar-orange text-white">
                              <Check className="h-3 w-3" strokeWidth={3.5} aria-hidden="true" />
                            </span>
                          )}
                          <span className="min-w-0">
                            <span className="block tw-body font-bold leading-tight">{st(label)}</span>
                            <span className="mt-0.5 block text-[12px] leading-snug text-[#6b7280]">{covered ? st(hint) : st('Coming soon in {city}', { city: city.name })}</span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                  {fieldMessage('interests')}
                  <p className={cn(FIELD_LABEL, 'mt-5 max-sm:mt-4')}>{st('Pace')}</p>
                  <div role="radiogroup" aria-label={st('Pace')} className="grid grid-cols-3 gap-2">
                    {PACES.map((value) => (
                      <Choice key={value} on={pace === value} onClick={() => setPace(value)} className="px-2 py-3 text-center">
                        <span className="block tw-body font-bold">{st(PACE_INFO[value].label)}</span>
                        <span className="mt-0.5 block text-[12px] text-[#6b7280]">{st(PACE_INFO[value].hint)}</span>
                      </Choice>
                    ))}
                  </div>
                  {services !== null && interests.length > 0 && (
                    <p className="mt-4 tw-body font-semibold text-safar-orangeInk" aria-live="polite">
                      {matching.length > 0
                        ? st('{n} activities match in {city}. See them on the map.', { n: matching.length, city: city.name })
                        : st('No activities for this mix in {city} yet. You can still continue and our partner will confirm what is possible.', { city: city.name })}
                    </p>
                  )}
                </>
              )}

              {step === 6 && (
                <>
                  <StepTitle>{st('Where do we send your plan?')}</StepTitle>
                  <p className="mt-1.5 tw-body text-[#6b7280]">{st('We send your trip link on WhatsApp. After that we only message you about this trip, and you can reply STOP any time.')}</p>
                  {account && !editContact && (
                    <div className="mt-4 flex items-center gap-3 rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] p-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-safar-orange text-base font-bold text-white" aria-hidden="true">{(name.trim()[0] ?? 'S').toUpperCase()}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-bold">{name}</p>
                        <p dir="ltr" className="truncate text-[12.5px] text-[#6b7280] rtl:text-right">{[askPhone ? '' : whatsapp, email].filter(Boolean).join(' · ')}</p>
                      </div>
                      <button type="button" onClick={() => setEditContact(true)} className="h-11 shrink-0 rounded-full px-3.5 tw-body font-bold text-safar-orangeInk transition-colors hover:bg-[#fff1e6]">{st('Change')}</button>
                    </div>
                  )}
                  {account && askPhone && !editContact && <p className="mt-4 tw-body text-[#6b7280]">{st('Add your WhatsApp number once. We keep it for your next trips.')}</p>}
                  <div className={cn('mt-4 grid gap-4', !askPhone && !askRest && 'hidden')}>
                    {askRest && <Field id="tw-name" label={st('Full name')} Icon={UserRound}>
                      <input id="tw-name" autoComplete="name" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={cn(FIELD_INPUT, 'ps-11')} />
                      {fieldMessage('name')}
                    </Field>}
                    {askPhone && (
                      <div>
                        <label className={FIELD_LABEL} htmlFor="tw-wa">{st('WhatsApp number')}</label>
                        <PhoneField
                          id="tw-wa"
                          value={whatsapp}
                          onChange={(next) => { setWhatsapp(next); setError(null) }}
                          locale={locale}
                          searchLabel={st('Search a country or code')}
                          noResults={st('No country found')}
                          inputClassName={FIELD_INPUT}
                        />
                        <p className="mt-1.5 text-[12px] leading-snug text-[#6b7280]">
                          {st('We use this number only for this trip: one message now, then the updates you ask for. Nothing is shared without your consent, and you can reply STOP at any time.')}
                        </p>
                        {fieldMessage('whatsapp')}
                      </div>
                    )}
                    {askRest && <Field id="tw-email" label={st('Email (optional)')} Icon={Mail}>
                      <input id="tw-email" type="email" autoComplete="email" dir="ltr" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} className={cn(FIELD_INPUT, 'ps-11 rtl:text-right')} />
                      {fieldMessage('email')}
                    </Field>}
                  </div>
                </>
              )}

              {/* The last step is the review: what he is about to create, one line each,
                  with a quiet way back to the step that owns it. */}
              {step === 7 && (
                <>
                  {/* On a phone the headline sits on the scene above the card, so it takes the
                      mock's larger serif; the desktop card keeps its own type scale. */}
                  <div className="max-sm:max-w-[268px] max-sm:px-2 max-sm:pb-0.5 max-sm:pt-2.5">
                    <h2 className="font-serif text-[23px] font-bold leading-tight sm:text-[26px] max-sm:text-[34px] max-sm:leading-[1.06]">
                      {st('Check your trip')}
                    </h2>
                    <p className="mt-1.5 tw-body text-[#6b7280] max-sm:mt-2.5 max-sm:text-[15px] max-sm:leading-snug">
                      {st('One last look. You can change anything before we build it.')}
                    </p>
                  </div>
                  <ul className="mt-4 divide-y divide-[#f3e9e1] overflow-hidden rounded-[18px] tw-review-list border border-[#f0e4da] bg-white max-sm:mt-5 max-sm:border-0 max-sm:shadow-[0_22px_46px_-32px_rgba(30,33,57,0.6)]">
                    <ReviewRow Icon={Plane} label={st('Arrival')} value={airport ? `${airport.name} · ${airport.code}` : '–'} onEdit={() => setStep(1)} editLabel={st('Change arrival')} />
                    <ReviewRow Icon={Building2} label={st('Cities')} value={city.name} onEdit={() => setStep(2)} editLabel={st('Change cities')} />
                    <ReviewRow
                      Icon={CalendarDays}
                      label={st('Dates & budget')}
                      value={validDate ? `${longDate(startDate)}, ${arrivalClock} → ${longDate(addDaysIso(startDate, nights))}` : '–'}
                      onEdit={() => setStep(3)}
                      editLabel={st('Change dates')}
                    />
                    <ReviewRow Icon={Users} label={st('Travellers')} value={String(people)} onEdit={() => setStep(3)} editLabel={st('Change travellers')} />
                    <ReviewRow Icon={Sparkles} label={st('Pace')} value={st(PACE_INFO[pace].label)} onEdit={() => setStep(3)} editLabel={st('Change pace')} />
                    <ReviewRow
                      Icon={Wallet}
                      label={st('Budget')}
                      value={budgetMode === 'set' ? money(budgetValue * 100) : st('Calculated from your level')}
                      onEdit={() => setStep(3)}
                      editLabel={st('Change budget')}
                    />
                    <ReviewRow
                      Icon={Star}
                      label={st('Your stay')}
                      value={stayMode === 'booked' ? stayName : st(STAY_CHOICES.find((choice) => choice.kind === stayKind)?.label ?? 'Best match')}
                      onEdit={() => setStep(4)}
                      editLabel={st('Change stay')}
                    />
                    <ReviewRow
                      Icon={Heart}
                      label={st('Interests')}
                      value={interests.length > 0 ? interests.map((i) => st(INTEREST_INFO[i]?.label ?? i)).join(', ') : '–'}
                      onEdit={() => setStep(5)}
                      editLabel={st('Change interests')}
                    />
                    <ReviewRow
                      Icon={Send}
                      label={st('We send it to')}
                      value={[name, askPhone ? whatsapp : whatsapp, email].filter(Boolean).join(' · ')}
                      onEdit={() => {
                        setEditContact(true)
                        setStep(6)
                      }}
                      editLabel={st('Change contact')}
                    />
                  </ul>
                  {/* The fee belongs to the plan, not to one row, and a paragraph inside the
                      list broke the list's semantics for assistive tech. */}
                  <p className="mt-3 rounded-[14px] bg-[#fdf6f1] px-3 py-2 text-[12px] leading-snug text-[#6b7280]">
                    {st('Nothing is charged unless you approve the plan.')}
                  </p>
                  {/* The dates step's summary card used to carry this promise; it is the one
                      thing it said that nothing else on the way to payment said out loud. */}
                  <p className="mt-2 px-1 text-[12px] leading-snug text-[#6b7280]">
                    {st('We confirm your riad or hotel with our local partner before you pay.')}
                  </p>
                </>
              )}

              {error && (
                <p role="alert" className="mt-4 rounded-xl border border-red-100 bg-red-50 px-3.5 py-2.5 tw-body font-semibold text-red-700">
                  {error}
                </p>
              )}

              {/* One message per field, and a count here only when there is more than one. */}
              {shownProblems.length > 1 && (
                <p role="status" className="mt-3 rounded-[10px] bg-red-50 px-2.5 py-1.5 text-[12px] font-semibold text-red-700">
                  {st('{n} fields need your attention before you continue.', { n: shownProblems.length })}
                </p>
              )}

              {/* On a phone the city card lives in the sheet, since the map is behind it. */}
              {/* On a phone the city card is gone: the pin on the map opens the same details. */}
            </div>

            {/* On a phone the bar is Back on the left and Continue on the right, with the
                total between them; the wrapper dissolves so the two buttons are the ends of
                the bar. On a desktop it keeps its order: total on the left, buttons right. */}
            <div
              ref={rowRef}
              className={cn(
                'flex items-center justify-between gap-3 rounded-[18px] bg-[#fdf6f1] p-3 max-sm:shrink-0 max-sm:gap-2 max-sm:p-2 sm:px-4',
                step === 7 && 'max-sm:bg-transparent max-sm:px-0.5 max-sm:pb-1 max-sm:pt-3',
                step === 2 && 'max-sm:relative max-sm:z-10 max-sm:bg-transparent max-sm:p-1 max-sm:pb-1.5',
              )}
            >
              {embedded && (
                <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 max-sm:order-2 sm:order-2">
                  {/* The dots are the state, not a control. Six pixels cannot be a target in a
                      compact header, and the words beside them already say the step, so they are
                      decoration and the planner's own Back and Continue are the way through. */}
                  <ol className="flex items-center gap-1.5" aria-hidden="true">
                    {shownSteps.map(({ number }) => {
                      const active = number === step
                      const done = number < step
                      return (
                        <li key={number}>
                          <span
                            className={cn(
                              'block h-1.5 rounded-full transition-all duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]',
                              active ? 'w-6 bg-safar-orange' : done ? 'w-1.5 bg-safar-orange/70' : 'w-1.5 bg-[#d9cfc6]',
                            )}
                          />
                        </li>
                      )
                    })}
                  </ol>
                  <span className="text-[12px] font-bold uppercase tracking-[0.12em] text-[#9ca3af]">
                    {railPos(step) + 1}/{shownSteps.length} · {st(STEPS[step - 1].title)}
                  </span>
                </div>
              )}
              <p className={cn('min-w-0 text-[12px] leading-tight text-[#6b7280] max-sm:order-2 max-sm:flex-1 max-sm:px-1 max-sm:text-center', embedded && 'hidden')} aria-live="polite">
                {estimate > 0 && (
                  <>
                    {st('Estimated total')}
                    <strong className="block text-[17px] font-extrabold text-[#1e2139] max-sm:text-[15px]">{overBudget ? money(budgetValue * 100) : money(estimate)}</strong>
                    {overBudget && <span className="text-[12px]">{st('Adapted to your budget')}</span>}
                  </>
                )}
              </p>
              <div className="flex shrink-0 items-center gap-2 max-sm:contents">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setError(null)
                      // Inside the phone's three-pane step, Back walks the panes first.
                      if (phone && step === 3 && step3Pane > 0) {
                        setStep3Pane(step3Pane - 1)
                        return
                      }
                      setStep(prevStep(step))
                      setStep3Pane(0)
                      setCollapsed(false)
                    }}
                    aria-label={st('Back')}
                    className={cn(
                      'inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#f3e6dc] bg-white transition-colors hover:border-safar-orange hover:text-safar-orangeInk max-sm:order-1 max-sm:h-11 max-sm:w-11',
                      step === 7 && 'max-sm:border-[#f7e6da] max-sm:shadow-[0_10px_22px_-16px_rgba(30,33,57,0.55)]',
                    )}
                  >
                    <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
                  </button>
                ) : (
                  <span aria-hidden="true" className="inline-block h-12 w-12 max-sm:order-1 max-sm:h-11 max-sm:w-11" />
                )}
                <button type="submit" disabled={busy} aria-disabled={busy || !continueReady} className={cn(PRIMARY_BUTTON, 'max-sm:order-3 max-sm:h-11 max-sm:px-5', !continueReady && 'opacity-80')}>
                  {busy ? st('Building your plan…') : step === LAST_STEP ? st('Create my plan') : st('Continue')}
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />}
                </button>
              </div>
            </div>
          </form>

          {/* Map */}
          <div
            onClick={() => {
              // Tapping the map outside the field leaves search mode, the same way the X does.
              if (searchOpen) closeStaySearch(true)
            }}
            className={cn('tw-map-light relative min-h-[380px] overflow-hidden rounded-[24px] bg-[#e8f1f8] max-sm:absolute max-sm:inset-0 max-sm:min-h-0 max-sm:rounded-none lg:h-full lg:min-h-0', !mapOnPhone && 'max-sm:hidden')}>
            {/* The airport pin and its route belong to the arrival step; every other step keeps the map clean. */}
            <CityMap
              destinations={step === 2 && query.trim().length > 0 ? visible : destinations}
              activeKey={mapCity.key}
              focusNonce={focusNonce}
              focusLat={focusSpot ? focusSpot.lat : null}
              focusLon={focusSpot ? focusSpot.lon : null}
              onSelect={(key) => {
                selectOnMap(key)
                // A phone has no card in the sheet, so the pin opens the city's details.
                if (step === 1 && window.matchMedia('(max-width: 639px)').matches) setDetailsOpen(true)
              }}
              airport={step === 1 || step === 3 ? (airport ?? null) : null}
              airports={step === 1 ? AIRPORTS : undefined}
              openAirports={step === 1 ? openAirports : undefined}
              onBlocked={(name) =>
                setError(
                  st('{city} is not open yet. We plan trips to Marrakech today and open each city as soon as we can deliver it there.', { city: name }),
                )
              }
              hideCities={step === 1}
              onAirportSelect={(code) => {
                const picked = AIRPORTS.find((a) => a.code === code)
                if (!picked) return
                setArrivalCity(picked.city)
                setAirportCode(code)
                setError(null)
              }}
              points={mapPoints}
              bottomInset={searchOpen && phone ? collapsedHeight : restingInset}
              controlsInset={sheetInset + (step === 2 || (step === 4 && stayMode === 'booked') ? 76 : 0)}
              controlsHidden={step === 2 ? query.trim().length > 0 : step === 4 && stayMode === 'booked' ? stayName.trim().length > 0 : false}
              onPointClick={(point) => {
                // In search mode a pin is an answer, so one tap chooses it.
                if (searchOpen && step === 4 && stayMode === 'booked') {
                  chooseStay(point.title, { id: point.id, name: point.title, lat: point.lat, lon: point.lon })
                  return
                }
                setStayDetail(point)
              }}
              onSearchArea={step === 4 ? (area) => setStayArea(area) : undefined}
              onReady={() => setMapReady(true)}
              overview={step === 2}
              noSelection={step === 2 && !cityChosen}
            />
            {mapCity.image ? <MapCityCard
              city={mapCity}
              onDetails={() => setDetailsOpen(true)}
              className="absolute inset-x-3 bottom-8 z-10 max-sm:hidden sm:inset-x-auto sm:start-3 sm:w-[340px]"
            /> : null}
          </div>
        </div>
      </div>

      {stayDetail && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[#1e2139]/50 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setStayDetail(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={stayDetail.title}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-[28px] bg-white p-5 sm:rounded-[24px]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="truncate font-serif text-xl font-bold text-[#1e2139]">{stayDetail.title}</h3>
                <p className="mt-0.5 text-[12px] text-[#6b7280]">
                  {stayMode === 'booked' ? st('Your booked stay') : st(STAY_CHOICES.find((choice) => choice.kind === stayKind)?.label ?? 'Best match')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStayDetail(null)}
                aria-label={st('Close')}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f3f4f7] text-[#5f6673] transition-colors hover:bg-red-600 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {stayDetail.price && (
              <p className="mt-3 text-[15px] font-extrabold text-safar-orangeInk">
                {stayDetail.price} <span className="text-[12px] font-medium text-[#6b7280]">{st('per night')}</span>
              </p>
            )}
            {geoRates[stayDetail.id] && (
              <p className="mt-1 text-[12px] text-[#6b7280]">
                {st('Third-party rate')}: {geoRates[stayDetail.id].provider}{' '}
                <span className="font-bold text-[#1e2139]">
                  {new Intl.NumberFormat('en-GB', { style: 'currency', currency: geoRates[stayDetail.id].currency, maximumFractionDigits: 0 }).format(geoRates[stayDetail.id].amount)}
                </span>
              </p>
            )}

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStayName(stayDetail.title)
                  setGeoPick(null)
                  setError(null)
                  setStayDetail(null)
                }}
                className={cn(PRIMARY_BUTTON, 'h-11 flex-1 justify-center text-[13.5px]')}
              >
                {st('Choose this stay')}
              </button>
              <button type="button" onClick={() => setStayDetail(null)} className="h-11 shrink-0 rounded-full border border-[#f3e6dc] px-4 tw-body font-bold text-[#6b7280]">
                {st('Close')}
              </button>
            </div>
          </div>
        </div>
      )}

      {detailsOpen && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center bg-[#1e2139]/50 p-4 backdrop-blur-sm sm:items-center" onClick={() => setDetailsOpen(false)}>
          <div role="dialog" aria-modal="true" aria-label={mapCity.name} onClick={(e) => e.stopPropagation()} className="tw-step relative w-full max-w-md overflow-hidden rounded-[28px] bg-white">
            <div className="relative h-44">
              <Image src={mapCity.image} alt="" fill sizes="448px" className="object-cover" style={{ objectPosition: mapCity.focus }} />
              <button type="button" onClick={() => setDetailsOpen(false)} aria-label={st('Close city details')} className="absolute end-3 top-3 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 transition-colors hover:bg-red-600 hover:text-white">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="p-5">
              <h3 className="font-serif text-2xl font-bold">{mapCity.name}</h3>
              <p className="text-xs text-[#6b7280]">{st(categoryLabelFor(mapCity.category, categories))} · {mapCity.tagline}</p>
              <p className="mt-3 text-sm leading-relaxed text-[#4b5563]">{mapCity.description}</p>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

/** The city the map is showing, as a card: over the map on a desktop, in the sheet on a phone. */
function MapCityCard({ city, onDetails, className }: { city: Destination; onDetails: () => void; className?: string }) {
  const st = useSt()
  return (
    <div className={cn('flex items-center gap-3 rounded-[20px] bg-white/90 p-2.5 shadow-[0_20px_38px_-20px_rgba(30,33,57,0.6)] backdrop-blur max-sm:gap-2.5 max-sm:p-2', className)}>
      <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl max-sm:h-10 max-sm:w-10">
        <Image src={city.image} alt="" fill sizes="48px" className="object-cover" style={{ objectPosition: city.focus }} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-bold leading-tight max-sm:text-[13px]">{city.name}</p>
        <p className="flex items-center gap-1 truncate text-[12px] text-[#6b7280]">
          <span className="truncate">{city.tagline}</span>
        </p>
      </div>
      <button type="button" onClick={onDetails} className="h-11 shrink-0 rounded-full border border-safar-orange px-3 text-[12px] font-bold text-safar-orangeInk transition-colors hover:bg-[#fff4ec] max-sm:px-2.5 max-sm:text-[12px]">
        {st('View details')}
      </button>
    </div>
  )
}

function StepTitle({ children }: { children: ReactNode }) {
  return <h2 className="font-serif text-[23px] font-bold leading-tight max-sm:text-[19px] sm:text-[26px]">{children}</h2>
}

/** One option of a single-choice group. */
function Choice({ on, onClick, className, children }: { on: boolean; onClick: () => void; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onClick}
      className={cn('rounded-[18px] border transition-all active:scale-[0.98]', on ? 'border-safar-orange bg-[#fff4ec]' : 'border-[#f3ece6] hover:border-[#f7c7a4]', className)}
    >
      {children}
    </button>
  )
}

function ReviewRow({ Icon, label, value, onEdit, editLabel }: { Icon: LucideIcon; label: string; value: string; onEdit: () => void; editLabel: string }) {
  return (
    <li className="flex items-start gap-3 px-4 py-3 max-sm:items-center max-sm:gap-3 max-sm:px-3.5 max-sm:py-3">
      {/* The icon tile is the phone's treatment; the desktop card keeps its plain rows. */}
      <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-[15px] bg-[#fdeadd] text-safar-orangeInk max-sm:flex">
        <Icon className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] font-semibold uppercase tracking-wide text-[#9aa0ae] max-sm:font-bold max-sm:tracking-[0.06em] max-sm:text-[#a9a4a1]">{label}</span>
        <span className="mt-0.5 block truncate text-[13.5px] font-bold text-[#1e2139] max-sm:mt-1 max-sm:whitespace-normal max-sm:text-[14.5px] max-sm:font-extrabold max-sm:leading-snug">{value}</span>
      </span>
      <button
        type="button"
        onClick={onEdit}
        aria-label={editLabel}
        className="mt-0.5 shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold text-safar-orangeInk transition-colors hover:bg-[#fff1e6] max-sm:mt-0 max-sm:flex max-sm:items-center max-sm:gap-1 max-sm:px-1 max-sm:text-[13px] max-sm:text-safar-orangeInk"
      >
        <Pencil className="hidden max-sm:block" size={14} strokeWidth={2.4} aria-hidden="true" />
        Edit
      </button>
    </li>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12px] text-[#6b7280]">{label}</dt>
      <dd className="font-bold">{children}</dd>
    </div>
  )
}

function Field({ id, label, Icon, children }: { id: string; label: string; Icon: LucideIcon; children: ReactNode }) {
  return (
    <div>
      <label className={FIELD_LABEL} htmlFor={id}>{label}</label>
      <div className="relative">
        <Icon className="pointer-events-none absolute start-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9ca3af]" aria-hidden="true" />
        {children}
      </div>
    </div>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const button = 'flex h-11 w-11 items-center justify-center rounded-full bg-[#fff1e6] text-safar-orangeInk transition-all hover:bg-safar-orangeHover hover:text-white active:scale-90 disabled:pointer-events-none disabled:opacity-40'
  return (
    <div role="group" aria-label={label}>
      <p className={FIELD_LABEL}>{label}</p>
      <div className="inline-flex h-12 items-center gap-3 rounded-[18px] border border-[#f0e4da] bg-[#fffdfb] px-1.5 max-sm:h-11 max-sm:gap-3">
        {/* Compact on purpose: the two buttons hug the number instead of the row's edges. */}
        <button type="button" aria-label={`${label} −1`} disabled={value <= min} onClick={() => onChange(value - 1)} className={button}>
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <output className="min-w-[1.75rem] text-center text-lg font-extrabold tabular-nums max-sm:text-[17px]">{value}</output>
        <button type="button" aria-label={`${label} +1`} disabled={value >= max} onClick={() => onChange(value + 1)} className={button}>
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}
