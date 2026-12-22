'use client'

import Link from 'next/link'
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { ArrowLeft, ArrowRight, Clock, MapPin, Pause, Play, UserRound } from 'lucide-react'
import type { HeroCopyDto, HeroSlideDto } from '@safar/shared'
import { HERO_CROP_DEFAULT, heroCropImageStyle } from '@/lib/hero-crop'
import { cn } from '@/lib/utils'
import { useLanguage } from './language'
import { RoleLink } from './role-link'
import { useSt } from './start-i18n'

const CARD_THEMES = [
  'from-[#b4552d] via-[#8f3f1f] to-[#2a1710]',
  'from-[#c98a2e] via-[#9b5a22] to-[#2a1710]',
  'from-[#2b4f9e] via-[#1e3a76] to-[#141d33]',
  'from-[#3d6b7d] via-[#284856] to-[#141d26]',
  'from-[#c46d3b] via-[#8f4422] to-[#241610]',
  'from-[#35687a] via-[#244a5c] to-[#121f26]',
  'from-[#b8732a] via-[#874c1a] to-[#26160c]',
  'from-[#9f4f2b] via-[#6e3119] to-[#21130e]',
  'from-[#5c6b4c] via-[#3f4c33] to-[#1c1917]',
  'from-[#2d587a] via-[#1e3c57] to-[#111a26]',
  'from-[#4c5b75] via-[#313d52] to-[#151a24]',
  'from-[#1e7482] via-[#16525e] to-[#0f2329]',
] as const

/** How long each destination stays open before the slider advances on its own. */
const AUTO_ADVANCE_MS = 6000
/** Front card opening into the new full-bleed backdrop (sync with `.hero-opening-box`). */
const OPEN_MS = 900
/** Keep in sync with the counter enter/exit animations in globals.css. */
const COUNTER_ROLL_MS = 500
/** How long the outgoing copy stays mounted while the new copy reveals itself. */
const COPY_SWAP_MS = 900
/** Cap the per-character stagger so very long headlines still finish in time. */
const MAX_CHAR_STAGGER = 22
/** Rail glide duration when the next card takes the stage (transform-only FLIP). */
const RAIL_SLIDE_MS = 720
/** The rail waits for the opening card to be mostly expanded before the others glide over. */
const RAIL_DELAY_MS = 380
const RAIL_EASE = 'cubic-bezier(0.65, 0, 0.35, 1)'

type DestinationCard = {
  id: string
  name: string
  tagline: string
  image: string
  backdrop: string
  href: string
  cityName: string | null
  citySlug: string | null
  comingSoon: boolean
  focusX: number
  focusY: number
  cropSize: number
}

/**
 * Snapshot of the card that is opening: its slot rect (relative to the hero)
 * is where the expanding card starts, before it covers the whole hero.
 */
type HeroOpening = {
  id: number
  fromIndex: number
  toIndex: number
  left: number
  top: number
  width: number
  height: number
  fullWidth: number
  fullHeight: number
}

/**
 * Splits the headline into masked characters (words in RTL so Arabic letters
 * keep their joined shapes) so each unit can rise in with a stagger.
 */
function SplitTitle({ text, isRtl }: { text: string; isRtl: boolean }) {
  const words = text.trim().split(/\s+/)
  let charIndex = 0
  return (
    <>
      {words.map((word, wordIndex) => {
        if (isRtl) {
          const index = charIndex
          charIndex += 1
          return (
            <Fragment key={wordIndex}>
              {wordIndex > 0 ? ' ' : null}
              <span className="inline-block whitespace-nowrap align-top">
                <span className="hero-char-mask">
                  <span
                    className="hero-char"
                    style={{ '--char-i': Math.min(index, MAX_CHAR_STAGGER) } as CSSProperties}
                  >
                    {word}
                  </span>
                </span>
              </span>
            </Fragment>
          )
        }
        return (
          <Fragment key={wordIndex}>
            {wordIndex > 0 ? ' ' : null}
            <span className="inline-block whitespace-nowrap align-top">
              {Array.from(word).map((char, charPosition) => {
                const index = charIndex
                charIndex += 1
                return (
                  <span key={charPosition} className="hero-char-mask">
                    <span
                      className="hero-char"
                      style={{ '--char-i': Math.min(index, MAX_CHAR_STAGGER) } as CSSProperties}
                    >
                      {char}
                    </span>
                  </span>
                )
              })}
            </span>
          </Fragment>
        )
      })}
    </>
  )
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function padCount(value: number): string {
  return String(value).padStart(2, '0')
}

function clampPercent(value: number | undefined, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback
  return Math.min(100, Math.max(0, Math.round(value)))
}

const ARROW_CLASS =
  'relative z-10 hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur-md transition-colors duration-200 hover:bg-[#D86A2B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white md:flex'

/**
 * Landing hero. Every slide (full-bleed slider photo, card photo with its focal
 * point, title, description and optional link) comes from the `hero_slides`
 * table managed in the admin panel. With no active slides the hero falls back
 * to its plain dusk background: copy only, no rail, no dots, no counter.
 */
export function Hero({ slides, heroCopy }: { slides: HeroSlideDto[]; heroCopy: HeroCopyDto[] }) {
  const { t, dir, locale } = useLanguage()
  const isRtl = dir === 'rtl'
  const [active, setActive] = useState(0)
  const [counterPrev, setCounterPrev] = useState<number | null>(null)
  const [copyKey, setCopyKey] = useState(0)
  const [prevCopyKey, setPrevCopyKey] = useState<number | null>(null)
  // Slide whose copy is sliding out, so the outgoing layer keeps its own text.
  const [prevCopyIndex, setPrevCopyIndex] = useState(0)
  const [railOrder, setRailOrder] = useState<number[]>(() => slides.map((_, i) => i))
  const [opening, setOpening] = useState<HeroOpening | null>(null)
  const heroRef = useRef<HTMLElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Array<HTMLDivElement | null>>([])
  const counterTimerRef = useRef<number | null>(null)
  const copyTimerRef = useRef<number | null>(null)
  const openTimerRef = useRef<number | null>(null)
  const openingIdRef = useRef(0)
  // Snapshot of the rail's visual card positions, used for the transform-only
  // FLIP glide when the rail reorders or folds the active card away.
  const railFlipRef = useRef<Map<number, { left: number; width: number }> | null>(null)
  const railAnimsRef = useRef<Animation[]>([])
  const preloadedRef = useRef<HTMLImageElement[]>([])
  const backdropImgRefs = useRef<Array<HTMLImageElement | null>>([])
  // Activation waiting for its backdrop to decode (only the latest one runs).
  const pendingActivationRef = useRef(0)

  const cards = useMemo<DestinationCard[]>(
    () =>
      slides.map((slide) => ({
        id: slide.id,
        name: slide.title,
        tagline: slide.description,
        image: slide.cardUrl,
        backdrop: slide.backdropUrl,
        // A slide linked to a city opens the trip planner unless an explicit link is set.
        href: slide.linkUrl || (slide.citySlug ? '/start' : ''),
        cityName: slide.cityName ?? null,
        citySlug: slide.citySlug ?? null,
        // Coming soon comes from the linked city's row in `cities` (the API resolves it).
        comingSoon: Boolean(slide.comingSoon),
        focusX: clampPercent(slide.cardFocusX, 50),
        focusY: clampPercent(slide.cardFocusY, 50),
        cropSize:
          typeof slide.cardCropSize === 'number' && Number.isFinite(slide.cardCropSize)
            ? Math.min(100, Math.max(1, Math.round(slide.cardCropSize)))
            : HERO_CROP_DEFAULT,
      })),
    [slides],
  )

  const total = cards.length
  const activeIndex = total === 0 ? 0 : Math.min(active, total - 1)
  const activeCard = cards[activeIndex]

  const activeRef = useRef(activeIndex)
  activeRef.current = activeIndex

  // Finding 42 (WCAG 2.2.2): the slider must be stoppable. It holds while the
  // pointer or keyboard focus is inside the hero, while the pause button is on,
  // and it stops for good once every destination has had its turn.
  const st = useSt()
  const [pointerPause, setPointerPause] = useState(false)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(false)
  const cycleRef = useRef(0)
  useEffect(() => setReducedMotion(prefersReducedMotion()), [])
  const railOrderRef = useRef(railOrder)
  railOrderRef.current = railOrder
  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const copyKeyRef = useRef(copyKey)
  copyKeyRef.current = copyKey

  // Keep the rail and the active index aligned when the slide list changes.
  useEffect(() => {
    setRailOrder((prev) => {
      if (prev.length === total) return prev
      return Array.from({ length: total }, (_, i) => i)
    })
    setActive((current) => (total === 0 ? 0 : Math.min(current, total - 1)))
  }, [total])

  // Warm every card photo and full-bleed backdrop ahead of time (fetched and
  // decoded) so the opening transition never pauses on a loading image.
  useEffect(() => {
    const urls = new Set<string>()
    for (const card of cards) {
      if (card.image) urls.add(card.image)
      if (card.backdrop) urls.add(card.backdrop)
    }
    const images: HTMLImageElement[] = []
    urls.forEach((url) => {
      const image = new window.Image()
      image.decoding = 'async'
      image.src = url
      images.push(image)
      if (typeof image.decode === 'function') {
        void image.decode().catch(() => {})
      }
    })
    preloadedRef.current = images
    return () => {
      preloadedRef.current = []
    }
  }, [cards])

  const cancelRailAnimations = useCallback(() => {
    for (const animation of railAnimsRef.current) animation.cancel()
    railAnimsRef.current = []
  }, [])

  const scrollToCard = useCallback((index: number, behavior: ScrollBehavior) => {
    const scroller = scrollerRef.current
    const card = cardRefs.current[index]
    if (!scroller || !card) return
    const viewport = scroller.getBoundingClientRect()
    const rect = card.getBoundingClientRect()
    const edge = 16
    const visibleLeft = Math.max(viewport.left, 0)
    const visibleRight = Math.min(viewport.right, window.innerWidth)
    let delta = 0
    if (rect.left < visibleLeft + edge) delta = rect.left - visibleLeft - edge
    else if (rect.right > visibleRight - edge) delta = rect.right - visibleRight + edge
    if (delta !== 0) scroller.scrollBy({ left: delta, behavior })
  }, [])

  const isCardInView = useCallback((index: number) => {
    const scroller = scrollerRef.current
    const card = cardRefs.current[index]
    if (!scroller || !card) return false
    const viewport = scroller.getBoundingClientRect()
    const rect = card.getBoundingClientRect()
    const visibleLeft = Math.max(viewport.left, 0)
    const visibleRight = Math.min(viewport.right, window.innerWidth)
    return rect.left >= visibleLeft - 1 && rect.right <= visibleRight + 1
  }, [])

  const clearTimers = useCallback(() => {
    if (counterTimerRef.current !== null) {
      window.clearTimeout(counterTimerRef.current)
      counterTimerRef.current = null
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = null
    }
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      clearTimers()
    }
  }, [clearTimers])

  const rotateRail = useCallback((index: number) => {
    setRailOrder((prev) => {
      const pos = prev.indexOf(index)
      if (pos <= 0) return prev
      // The clicked card moves to the front (leaving the rail to open into the
      // hero). Cards before it keep their slots so the very next card glides
      // into the vacated place, and the previous active card re-enters at the
      // end of the rail.
      return [index, ...prev.slice(1, pos), ...prev.slice(pos + 1), prev[0]]
    })
  }, [])

  /**
   * Make a card the active destination. The front card opens from its rail
   * slot into the new full-bleed backdrop (timed-cards-opening style), the rest
   * of the rail glides over, the old copy slips toward the start edge and the
   * new copy reveals itself character by character. Reduced motion switches
   * instantly.
   */
  const commitActivation = useCallback(
    (rawIndex: number) => {
      const list = cardsRef.current
      const count = list.length
      if (count === 0) return
      const index = ((rawIndex % count) + count) % count
      const current = activeRef.current
      if (index === current) return
      activeRef.current = index

      const reduce = prefersReducedMotion()
      const advanceCopy = () => {
        const previousKey = copyKeyRef.current
        const nextKey = previousKey + 1
        copyKeyRef.current = nextKey
        setPrevCopyIndex(current)
        if (!reduce) setPrevCopyKey(previousKey)
        setCopyKey(nextKey)
      }

      if (reduce) {
        cancelRailAnimations()
        railFlipRef.current = null
        clearTimers()
        setCounterPrev(null)
        setPrevCopyKey(null)
        setOpening(null)
        setActive(index)
        rotateRail(index)
        advanceCopy()
        if (scrollerRef.current) scrollerRef.current.scrollLeft = 0
        return
      }

      // Capture the clicked / front card's current slot before the rail rotates:
      // the opening card starts from that exact rect and grows into the hero.
      // The other slots are captured as their on-screen rects too (including any
      // in-flight glide), so the rail's reorder can be animated with transforms
      // alone instead of animating layout properties.
      const heroRect = heroRef.current?.getBoundingClientRect()
      const slotRect = cardRefs.current[index]?.getBoundingClientRect()
      const railRects = new Map<number, { left: number; width: number }>()
      cardRefs.current.forEach((element, i) => {
        if (!element) return
        const rect = element.getBoundingClientRect()
        railRects.set(i, { left: rect.left, width: rect.width })
      })
      cancelRailAnimations()
      railFlipRef.current = railRects

      const nextOpening: HeroOpening | null =
        heroRect && slotRect && slotRect.width > 0 && slotRect.height > 0
          ? {
              id: (openingIdRef.current += 1),
              fromIndex: current,
              toIndex: index,
              left: slotRect.left - heroRect.left,
              top: slotRect.top - heroRect.top,
              width: slotRect.width,
              height: slotRect.height,
              fullWidth: heroRect.width,
              fullHeight: heroRect.height,
            }
          : null

      setOpening(nextOpening)
      if (openTimerRef.current !== null) window.clearTimeout(openTimerRef.current)
      if (nextOpening) {
        openTimerRef.current = window.setTimeout(() => {
          openTimerRef.current = null
          setOpening(null)
        }, OPEN_MS + 40)
      }

      // Roll the counter digits from the old number to the new one.
      setCounterPrev(current)
      if (counterTimerRef.current !== null) window.clearTimeout(counterTimerRef.current)
      counterTimerRef.current = window.setTimeout(() => {
        counterTimerRef.current = null
        setCounterPrev(null)
      }, COUNTER_ROLL_MS)

      setActive(index)
      rotateRail(index)
      advanceCopy()
      if (scrollerRef.current) scrollerRef.current.scrollLeft = 0

      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null
        setPrevCopyKey(null)
      }, COPY_SWAP_MS)
    },
    [cancelRailAnimations, clearTimers, rotateRail],
  )

  // Glide the rail with transforms/opacity only: once the newly active card is
  // folded out of the list, the cards ahead of it hold their slots, the cards
  // behind it ease one slot toward the start to close the gap, and the previous
  // active card fades in at the end of the rail. This replaces animating the
  // slots' width/gap, which forced a layout every frame.
  useLayoutEffect(() => {
    const rects = railFlipRef.current
    railFlipRef.current = null
    if (!rects || prefersReducedMotion()) return

    const animations: Animation[] = []
    for (const index of railOrderRef.current) {
      if (index === activeIndex) continue
      const element = cardRefs.current[index]
      if (!element) continue
      const next = element.getBoundingClientRect()
      if (next.width <= 0) continue
      const previous = rects.get(index)
      if (!previous) continue

      if (previous.width > 0) {
        const delta = previous.left - next.left
        if (Math.abs(delta) < 0.5) continue
        animations.push(
          element.animate(
            [{ translate: `${delta}px 0px` }, { translate: '0px 0px' }],
            { duration: RAIL_SLIDE_MS, delay: RAIL_DELAY_MS, easing: RAIL_EASE, fill: 'backwards' },
          ),
        )
      } else {
        // The previous slide folds back into the end of the rail: ease it in
        // from the trailing edge instead of snapping a full slot into place.
        const offset = isRtl ? -26 : 26
        animations.push(
          element.animate(
            [
              { opacity: 0, translate: `${offset}px 0px`, scale: '0.96' },
              { opacity: 1, translate: '0px 0px', scale: '1' },
            ],
            {
              duration: RAIL_SLIDE_MS,
              delay: RAIL_DELAY_MS + 120,
              easing: RAIL_EASE,
              fill: 'backwards',
            },
          ),
        )
      }
    }
    railAnimsRef.current = animations
    return () => {
      for (const animation of animations) animation.cancel()
      if (railAnimsRef.current === animations) railAnimsRef.current = []
    }
  }, [activeIndex, isRtl, railOrder])

  const activate = useCallback(
    (rawIndex: number, byUser = false) => {
      const count = cardsRef.current.length
      if (count === 0) return
      // A deliberate move restarts the one-cycle count. A manual pause is the
      // visitor's own decision and survives it: only the button clears that.
      if (byUser) cycleRef.current = 0
      const index = ((rawIndex % count) + count) % count
      if (index === activeRef.current) return

      // Jump the requested card into view in the same frame so the opening
      // transition can start right away instead of waiting for a scroll. The
      // slot rect is read straight after, which reflects the new scroll offset.
      if (!isCardInView(index)) scrollToCard(index, 'auto')

      // Start the expand only once the new backdrop is decoded, so the opening
      // card never shows an empty (dark) frame while the photo paints. Capped
      // so a slow image can't stall the slider.
      const ticket = (pendingActivationRef.current += 1)
      const run = () => {
        if (ticket !== pendingActivationRef.current) return
        commitActivation(index)
      }
      const image = backdropImgRefs.current[index]
      if (image && typeof image.decode === 'function' && !prefersReducedMotion()) {
        void Promise.race([
          image.decode().catch(() => {}),
          new Promise((resolve) => window.setTimeout(resolve, 180)),
        ]).then(run)
      } else {
        run()
      }
    },
    [commitActivation, isCardInView, scrollToCard],
  )

  // Keep the rail aligned to the start whenever the active destination rotates
  // to the front of the list, so the next card is never half-clipped.
  useEffect(() => {
    const scroller = scrollerRef.current
    if (!scroller) return
    const frame = window.requestAnimationFrame(() => {
      scroller.scrollTo({ left: 0, behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [activeIndex])

  // Auto-advance: one full cycle at most, never while the pointer or focus is
  // inside the hero, never behind an open menu or a hidden tab.
  useEffect(() => {
    if (total < 2) return
    if (reducedMotion) return
    if (paused || pointerPause) return
    if (cycleRef.current >= total - 1) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      if (document.body.dataset.heroPaused === 'true') return
      cycleRef.current += 1
      const nextIndex = railOrderRef.current[1] ?? (activeRef.current + 1) % total
      activate(nextIndex)
    }, AUTO_ADVANCE_MS)
    return () => window.clearInterval(timer)
  }, [total, activeIndex, activate, paused, pointerPause, reducedMotion])

  // Arrow keys open the previous / next destination (mirrored in RTL).
  useEffect(() => {
    if (total < 2) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return
      }
      const forward = event.key === 'ArrowRight' ? 1 : -1
      activate(activeRef.current + (isRtl ? -forward : forward), true)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [activate, isRtl, total])

  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight
  // Each slide's headline and subtitle come from its `hero_slides` row (title +
  // description). The locale's `hero_copy` row, then the dictionary, fill in
  // when a slide leaves a field empty or no slides exist.
  const storedCopy = heroCopy.find((row) => row.locale === locale)
  const fallbackTitle = storedCopy?.title || t.hero.title
  const fallbackSubtitle = storedCopy?.subtitle || t.hero.promise
  const copyFor = (index: number) => {
    const card = cards[index]
    return {
      title: card?.name || fallbackTitle,
      subtitle: card?.tagline || fallbackSubtitle,
      comingSoon: Boolean(card?.comingSoon),
    }
  }

  const copyLayerClass = (variant: 'in' | 'out' | 'idle') =>
    cn(
      'hero-copy w-full',
      variant === 'in' && 'hero-copy--in',
      variant === 'out' && 'hero-copy--out pointer-events-none select-none',
    )
  const copyLayerStyle = (variant: 'in' | 'out' | 'idle') =>
    variant === 'out'
      ? ({ '--copy-exit-x': isRtl ? '28px' : '-28px' } as CSSProperties)
      : undefined

  const renderTitle = (variant: 'in' | 'out' | 'idle', index = activeIndex) => {
    const copy = copyFor(index)
    return (
    <div
      className={copyLayerClass(variant)}
      style={copyLayerStyle(variant)}
      aria-hidden={variant === 'out' || undefined}
      inert={variant === 'out' || undefined}
    >
      {/* Location glass pill */}
      <div
        className="hero-fade mb-3 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/[0.16] px-3.5 py-1.5 shadow-sm backdrop-blur-md sm:mb-4 sm:px-4"
        style={{ '--copy-delay': '80ms' } as CSSProperties}
      >
        <MapPin className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={2.2} aria-hidden="true" />
        <span className="whitespace-nowrap text-[12px] font-semibold uppercase tracking-[0.09em] text-white rtl:tracking-normal">
          {t.hero.badge}
        </span>
      </div>

      {/* Coming soon pill for the active slide when its city is not created yet */}
      {copy.comingSoon ? (
        <div
          className="hero-fade mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-[#D86A2B]/90 px-3.5 py-1.5 shadow-sm backdrop-blur-md sm:mb-4 sm:px-4"
          style={{ '--copy-delay': '90ms' } as CSSProperties}
        >
          <Clock className="h-3.5 w-3.5 shrink-0 text-white" strokeWidth={2.2} aria-hidden="true" />
          <span className="whitespace-nowrap text-[12px] font-semibold uppercase tracking-[0.09em] text-white rtl:tracking-normal">
            {t.hero.comingSoon}
          </span>
        </div>
      ) : null}

      {/* Primary headline: each character rises out of its own mask in
          sequence, like the opening cards reference. */}
      <h1
        className={cn(
          'w-full font-display font-bold text-white drop-shadow-[0_2px_20px_rgba(0,0,0,0.28)]',
          isRtl
            ? 'text-[30px] leading-[1.32] tracking-normal min-[380px]:text-[34px] sm:text-[40px] md:text-[44px] lg:text-[42px] xl:text-[50px] 2xl:text-[56px] min-[1800px]:text-[64px]'
            : 'text-[32px] leading-[1.05] tracking-[-0.02em] min-[380px]:text-[38px] sm:text-[48px] md:text-[52px] lg:text-[46px] xl:text-[56px] 2xl:text-[64px] min-[1800px]:text-[74px]',
        )}
        style={{ '--copy-delay': '100ms' } as CSSProperties}
      >
        <span className="block">
          <SplitTitle text={copy.title} isRtl={isRtl} />
        </span>
      </h1>
    </div>
    )
  }

  const renderBody = (variant: 'in' | 'out' | 'idle', index = activeIndex) => (
    <div
      className={copyLayerClass(variant)}
      style={copyLayerStyle(variant)}
      aria-hidden={variant === 'out' || undefined}
      inert={variant === 'out' || undefined}
    >
      {/* Subtitle sits directly under the headline, both anchored to the bottom
          of the hero above the action buttons. */}
      <p
        className="hero-fade max-w-[560px] text-[15px] font-normal leading-[1.6] text-white/90 drop-shadow-[0_1px_10px_rgba(0,0,0,0.3)] rtl:leading-[1.8] sm:text-[16px] lg:text-[16px] xl:text-[17px] 2xl:text-[18px] min-[1800px]:text-[19px]"
        style={{ '--copy-delay': '160ms' } as CSSProperties}
      >
        {copyFor(index).subtitle}
      </p>

      {/* Action buttons stay anchored with the copy at the bottom of the hero */}
      <div
        className="hero-fade mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 sm:mt-7 sm:gap-x-6 lg:gap-x-5 xl:gap-x-7"
        style={{ '--copy-delay': '220ms' } as CSSProperties}
      >
        <Link
          href="/start"
          className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full bg-[#D86A2B] px-6 py-3.5 text-[15px] font-semibold text-white shadow-lg shadow-black/20 transition-colors duration-200 hover:bg-[#C25A1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:gap-3 sm:px-8 sm:py-4 sm:text-[16px] xl:px-9 xl:py-[18px] xl:text-[18px]"
        >
          <span>{t.nav.cta}</span>
          <ArrowIcon
            className="h-[17px] w-[17px] shrink-0 xl:h-[18px] xl:w-[18px]"
            strokeWidth={2.2}
            aria-hidden="true"
          />
        </Link>

        <RoleLink
          role="traveller"
          className="group inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full pe-2 text-[15px] font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:gap-3 sm:text-[16px] xl:text-[18px]"
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-full border border-white/85 bg-black/20 backdrop-blur-sm transition-colors duration-200 group-hover:bg-white group-hover:text-[#1B3046] sm:h-[52px] sm:w-[52px]">
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="drop-shadow-[0_1px_8px_rgba(0,0,0,0.35)]">{t.hero.travellerLogin}</span>
        </RoleLink>
      </div>
    </div>
  )

  /**
   * Shared hero scrims (slate wash from the copy side, top header shade and
   * bottom vignette). Rendered over the resting backdrop and inside the
   * opening card so its last frame matches the backdrop it hands off to.
   */
  const renderScrims = () => (
    <>
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: isRtl
            ? 'linear-gradient(255deg, rgba(16,33,55,0.88) 0%, rgba(16,33,55,0.66) 26%, rgba(16,33,55,0.3) 48%, rgba(16,33,55,0.08) 68%, rgba(16,33,55,0.04) 100%)'
            : 'linear-gradient(100deg, rgba(16,33,55,0.88) 0%, rgba(16,33,55,0.66) 26%, rgba(16,33,55,0.3) 48%, rgba(16,33,55,0.08) 68%, rgba(16,33,55,0.04) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-36"
        style={{
          background:
            'linear-gradient(180deg, rgba(13,28,46,0.55) 0%, rgba(13,28,46,0.2) 55%, rgba(13,28,46,0) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] sm:h-[56%] lg:h-[58%]"
        style={{
          background:
            'linear-gradient(0deg, rgba(9,14,21,0.82) 0%, rgba(9,14,21,0.42) 46%, rgba(9,14,21,0) 100%)',
        }}
      />
    </>
  )

  /* ---------------------------------------------------------------------- */
  /*  Empty state: no slides configured in the admin panel yet.             */
  /* ---------------------------------------------------------------------- */
  if (!activeCard) {
    return (
      <section
        id="top"
        className="relative isolate flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#1B3046] pt-[68px] sm:pt-[76px] lg:pt-[84px]"
      >
        {/* Dusk gradient backdrop with warm and cool glows */}
        <div className="absolute inset-0 z-0" aria-hidden="true">
          <div className="absolute inset-0 bg-[radial-gradient(135%_125%_at_78%_16%,#33587c_0%,#21405f_36%,#162d47_64%,#0e1f33_100%)]" />
          <div className="absolute -bottom-40 -right-24 h-[560px] w-[560px] rounded-full bg-[#e08a4f]/25 blur-[130px]" />
          <div className="absolute -top-28 left-[28%] h-[420px] w-[420px] rounded-full bg-[#5b8bb5]/20 blur-[120px]" />
          <div className="absolute inset-0 opacity-[0.08] [background-image:radial-gradient(circle_at_1px_1px,#fff_1px,transparent_0)] [background-size:28px_28px]" />
        </div>

        <div
          className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-36"
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(180deg, rgba(13,28,46,0.55) 0%, rgba(13,28,46,0.2) 55%, rgba(13,28,46,0) 100%)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[62%] sm:h-[56%] lg:h-[58%]"
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(0deg, rgba(8,14,24,0.82) 0%, rgba(8,14,24,0.42) 46%, rgba(8,14,24,0) 100%)',
          }}
        />

        <div className="relative z-10 flex w-full flex-1 items-end px-5 pb-8 pt-4 sm:px-8 sm:pb-12 lg:px-12 lg:pb-16 xl:px-14 2xl:px-16">
          <div className="mx-auto flex w-full max-w-[1800px] flex-col gap-4 sm:gap-5">
            <div className="w-full max-w-[620px] xl:max-w-[720px]">{renderTitle('idle')}</div>
            <div className="w-full max-w-[620px] xl:max-w-[720px]">{renderBody('idle')}</div>
          </div>
        </div>
      </section>
    )
  }

  // While a card is opening, the old destination stays underneath it as the
  // dimmed canvas; once the card has covered the hero the base swaps to it.
  const baseIndex =
    opening && opening.fromIndex >= 0 && opening.fromIndex < cards.length
      ? opening.fromIndex
      : activeIndex
  const openingCard =
    opening && opening.toIndex >= 0 && opening.toIndex < cards.length
      ? cards[opening.toIndex]
      : null

  // The control reads "Play" whenever the slider is holding: paused by hand, or
  // finished with its single cycle.
  const slideshowHeld = paused || cycleRef.current >= total - 1

  return (
    <section
      ref={heroRef}
      id="top"
      onPointerEnter={() => setPointerPause(true)}
      onPointerLeave={() => setPointerPause(false)}
      onFocus={() => setPointerPause(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPointerPause(false)
      }}
      className="relative isolate flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#1B3046] pt-[68px] sm:pt-[76px] lg:pt-[84px]"
    >
      {/* Full-bleed destination backdrop. The active destination owns the
          hero; while a card opens, the previous backdrop stays as the canvas. */}
      <div className="absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        {/* Every backdrop stays mounted and decoded; only the base one is shown.
            Swapping visibility instead of remounting the <img> removes the
            one-frame flash when the opening card hands off to the backdrop. */}
        {cards.map((card, index) => (
          <div
            key={card.id}
            className={cn(
              'absolute inset-0 bg-gradient-to-br',
              CARD_THEMES[index % CARD_THEMES.length],
              index === baseIndex ? 'opacity-100' : 'opacity-0',
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={(element) => {
                backdropImgRefs.current[index] = element
              }}
              src={card.backdrop}
              alt=""
              draggable={false}
              loading="eager"
              decoding="async"
              className="h-full w-full select-none object-cover object-center"
            />
            {/* Cool slate wash pulls every photo toward the same dusk-blue mood
                while keeping the warm highlights alive. */}
            <div className="absolute inset-0 bg-[#142a45]/20" />
          </div>
        ))}
        {opening && (
          <div
            key={`dim-${opening.id}`}
            className="hero-opening-dim absolute inset-0 bg-[#070c14]"
            style={{ '--open-ms': `${OPEN_MS}ms` } as CSSProperties}
          />
        )}
      </div>

      {/* Opening card: grows from the front card's exact slot to fill the hero,
          then reframes into that destination's full-bleed backdrop. */}
      {opening && openingCard && (
        <div
          key={`open-${opening.id}`}
          className="hero-opening-box"
          style={
            {
              '--open-left': `${opening.left}px`,
              '--open-top': `${opening.top}px`,
              '--open-right': `${Math.max(0, opening.fullWidth - opening.left - opening.width)}px`,
              '--open-bottom': `${Math.max(0, opening.fullHeight - opening.top - opening.height)}px`,
              '--open-w': `${opening.width}px`,
              '--open-h': `${opening.height}px`,
              '--open-ms': `${OPEN_MS}ms`,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          {/* End frame: the wide destination backdrop it opens into. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={openingCard.backdrop}
            alt=""
            draggable={false}
            loading="eager"
            decoding="async"
            className="hero-opening-backdrop select-none"
          />
          {/* Same cool slate wash as the resting backdrop so the hand-off is seamless. */}
          <div className="hero-opening-wash pointer-events-none absolute inset-0 bg-[#142a45]/20" />
          {/* Scrims match the resting backdrop's scrims frame for frame. */}
          <div className="hero-opening-scrims pointer-events-none absolute inset-0">
            {renderScrims()}
          </div>
          {/* The card itself: leaves its slot and grows with the opening edges
              to fill the hero, dissolving into the backdrop as it lands. */}
          <div className="hero-opening-card-frame">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={openingCard.image}
              alt=""
              draggable={false}
              loading="eager"
              decoding="async"
              className="hero-opening-card select-none"
              style={heroCropImageStyle(
                openingCard.focusX,
                openingCard.focusY,
                openingCard.cropSize,
              )}
            />
          </div>
        </div>
      )}

      {/* Scrims: slate-blue left wash, top header shade and bottom vignette.
          They sit above the resting backdrop and below the opening card. */}
      <div
        className="pointer-events-none absolute inset-0 z-[1]"
        aria-hidden="true"
      >
        {renderScrims()}
      </div>

      {/* Auto-advance timer line along the top edge of the hero. */}
      {total > 1 && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[8] h-[3px]" aria-hidden="true">
          <span
            key={`timer-${activeIndex}`}
            className={cn(
              'hero-timer block h-full origin-left bg-gradient-to-r from-[#f0a882] via-[#ecb36a] to-[#e5b85a] rtl:origin-right rtl:bg-gradient-to-l',
              (paused || pointerPause || cycleRef.current >= total - 1) && 'hero-timer--paused',
            )}
            style={{ '--timer-ms': `${AUTO_ADVANCE_MS}ms` } as CSSProperties}
          />
        </div>
      )}

      {/* Main hero content: copy and destination rail share the bottom of the
          hero. On small screens the rail sits above the bottom-anchored copy;
          from lg up the copy sits bottom-left and the rail bottom-right. */}
      <div className="relative z-10 flex w-full flex-1 flex-col px-5 pb-4 pt-4 sm:px-8 sm:pb-6 sm:pt-6 lg:px-12 lg:pb-8 lg:pt-6 xl:px-14 2xl:px-16">
        <div className="mx-auto flex w-full max-w-[1800px] flex-1 flex-col justify-end gap-5 sm:gap-7 lg:flex-row lg:items-end lg:justify-between lg:gap-8 xl:gap-12">
          {/* Copy: badge, headline, subtitle and actions anchored to the bottom */}
          <div className="order-2 w-full min-w-0 lg:order-1 lg:w-[48%] xl:w-[46%] 2xl:w-[47%]">
            <div className="relative grid w-full">
              {prevCopyKey !== null && (
                <div key={`title-out-${prevCopyKey}`} className="col-start-1 row-start-1 w-full">
                  {renderTitle('out', prevCopyIndex)}
                </div>
              )}
              <div key={`title-in-${copyKey}`} className="col-start-1 row-start-1 w-full">
                {renderTitle(prevCopyKey !== null ? 'in' : 'idle')}
              </div>
            </div>

            <div className="relative mt-4 grid w-full sm:mt-5">
              {prevCopyKey !== null && (
                <div key={`body-out-${prevCopyKey}`} className="col-start-1 row-start-1 w-full">
                  {renderBody('out', prevCopyIndex)}
                </div>
              )}
              <div key={`body-in-${copyKey}`} className="col-start-1 row-start-1 w-full">
                {renderBody(prevCopyKey !== null ? 'in' : 'idle')}
              </div>
            </div>
          </div>

          {/* Destination rail: the active destination lives in the hero slider, so
              its card slot collapses out of the list while the remaining cards
              slide over. Cards stay compact and keep their edge placement. */}
          <div
            className="hero-rail-bleed order-1 min-w-0 w-auto lg:order-2 lg:flex-1"
            data-reveal
            style={{ '--reveal-delay': '60ms' } as CSSProperties}
          >
            <div
              ref={scrollerRef}
              className="hero-cards hero-rail hero-rail-pad relative flex items-end gap-2.5 overflow-x-auto py-2 sm:gap-3"
              role="list"
              aria-label={t.hero.destinationsLabel}
            >
              {railOrder.map((index) => {
                const card = cards[index]
                if (!card) return null
                const isActive = index === activeIndex
                const arrowLabel = `${t.nav.cta}: ${card.name}`
                return (
                  <div
                    key={card.id}
                    ref={(element) => {
                      cardRefs.current[index] = element
                    }}
                    role="listitem"
                    aria-hidden={isActive || undefined}
                    inert={isActive || undefined}
                    className={cn(
                      'hero-card-slot group/slot relative h-[184px] shrink-0 overflow-hidden rounded-[22px] min-[380px]:h-[196px] sm:h-[216px] md:h-[236px] lg:h-[264px] xl:h-[296px] 2xl:h-[316px] min-[1800px]:h-[332px]',
                      isActive
                        ? 'pointer-events-none -me-3 w-0 opacity-0'
                        : 'hero-card-slot--visible me-0 opacity-100 shadow-none sm:shadow-[0_16px_36px_rgba(0,0,0,0.38)] hover:-translate-y-1',
                    )}
                  >
                  <article className="group/card relative h-full w-full overflow-hidden rounded-[22px]">
                    {/* Original-resolution photo, cropped by the admin's square crop
                        (position + square size) so the hero cards stay sharp. */}
                    <div className="pointer-events-none absolute inset-0 transition-transform duration-700 ease-out group-hover/card:scale-105">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.image}
                        alt=""
                        draggable={false}
                        loading={index < 4 ? 'eager' : 'lazy'}
                        decoding="async"
                        className="select-none"
                        style={heroCropImageStyle(card.focusX, card.focusY, card.cropSize)}
                      />
                    </div>

                    {/* Bottom gradient scrim for effortless caption contrast */}
                    <div
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%]"
                      aria-hidden="true"
                      style={{
                        background:
                          'linear-gradient(0deg, rgba(10,14,20,0.84) 0%, rgba(10,14,20,0.38) 56%, rgba(10,14,20,0) 100%)',
                      }}
                    />

                    {/* City / coming soon badge */}
                    {card.comingSoon || card.cityName ? (
                      <span className="pointer-events-none absolute start-2 top-2 z-[6] inline-flex max-w-[calc(100%-16px)] items-center gap-1 rounded-full border border-white/20 bg-[#162332]/65 px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-[0.06em] text-white backdrop-blur-md rtl:tracking-normal md:start-2.5 md:top-2.5 md:max-w-[calc(100%-20px)] md:px-2 md:text-[12px]">
                        {card.comingSoon ? (
                          <Clock className="h-2.5 w-2.5 shrink-0 md:h-3 md:w-3" aria-hidden="true" />
                        ) : (
                          <MapPin className="h-2.5 w-2.5 shrink-0 md:h-3 md:w-3" aria-hidden="true" />
                        )}
                        <span className="truncate">{card.comingSoon ? t.hero.comingSoon : card.cityName}</span>
                      </span>
                    ) : null}

                    {/* Caption + frosted action arrow */}
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1.5 p-2.5 md:gap-2 md:p-3.5">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-white">
                          <MapPin
                            className="h-3 w-3 shrink-0 opacity-95 md:h-3.5 md:w-3.5"
                            strokeWidth={2.3}
                            aria-hidden="true"
                          />
                          <span className="truncate text-[12px] font-bold leading-tight min-[380px]:text-[13px] md:text-[14px]">
                            {card.name}
                          </span>
                        </div>
                        {card.tagline && (
                          <p className="mt-0.5 truncate text-[12px] leading-snug text-white/85 min-[380px]:text-[12px] md:text-[12px]">
                            {card.tagline}
                          </p>
                        )}
                      </div>

                      {card.href ? (
                        <Link
                          href={card.href}
                          onClick={(event) => event.stopPropagation()}
                          aria-label={arrowLabel}
                          className={ARROW_CLASS}
                        >
                          <ArrowIcon className="h-3 w-3 md:h-3.5 md:w-3.5" strokeWidth={2.2} aria-hidden="true" />
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation()
                            activate(index, true)
                          }}
                          aria-label={arrowLabel}
                          className={ARROW_CLASS}
                        >
                          <ArrowIcon className="h-3 w-3 md:h-3.5 md:w-3.5" strokeWidth={2.2} aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {/* Full-card hit area: slides this destination in */}
                    <button
                      type="button"
                      tabIndex={isActive ? -1 : 0}
                      onClick={() => activate(index, true)}
                      aria-label={`${card.name}${card.tagline ? ` — ${card.tagline}` : ''}`}
                      className="absolute inset-0 z-[5] cursor-pointer rounded-[22px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/80"
                    />
                  </article>
                </div>
              )
            })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom carousel controls: slide indicator + rolling counter */}
      <div
        className="relative z-10 flex w-full px-5 pb-4 pt-1 sm:px-8 sm:pb-5 lg:px-12 lg:pb-6 xl:px-14 2xl:px-16"
        data-reveal
        style={{ '--reveal-delay': '120ms' } as CSSProperties}
      >
        <div className="mx-auto flex w-full max-w-[1800px] items-center justify-between gap-4">
          <div
            className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-2.5"
            role="tablist"
            aria-label={t.hero.slideSelector}
          >
          {cards.map((card, idx) => {
            const isActive = idx === activeIndex
            return (
              <button
                key={card.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-label={`${padCount(idx + 1)} — ${card.name}`}
                onClick={() => activate(idx, true)}
                className="group flex h-11 min-w-[2.75rem] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span
                  className={cn(
                    'block rounded-full transition-all duration-300',
                    isActive
                      ? 'h-[3.5px] w-9 bg-white'
                      : 'h-2 w-2 border border-white/80 group-hover:bg-white/40',
                  )}
                  aria-hidden="true"
                />
              </button>
            )
          })}
        </div>

        <p
          dir="ltr"
          className="flex shrink-0 select-none items-baseline gap-1.5 tabular-nums text-white"
          aria-live="polite"
        >
          <span className="sr-only">{activeCard.name}</span>
          <span className="inline-grid overflow-hidden text-[28px] font-bold leading-none tracking-[-0.03em] sm:text-[34px] xl:text-[38px]">
            <span
              key={`num-${activeIndex}`}
              className={cn('col-start-1 row-start-1', counterPrev !== null && 'hero-num-in')}
              onAnimationEnd={(event) => {
                if (event.target !== event.currentTarget) return
                if (event.animationName !== 'safar-num-in') return
                setCounterPrev(null)
              }}
            >
              {padCount(activeIndex + 1)}
            </span>
            {counterPrev !== null && (
              <span
                key={`num-prev-${counterPrev}`}
                className="hero-num-out col-start-1 row-start-1"
              >
                {padCount(counterPrev + 1)}
              </span>
            )}
          </span>
          <span className="text-[13px] font-medium text-white/85 sm:text-[14px] xl:text-[15px]">
            / {padCount(total)}
          </span>
        </p>

        {total > 1 && !reducedMotion && (
          <button
            type="button"
            onClick={() => {
              // Toggle, never "set it to what it already is": pressing while it plays
              // has to stop it, and pressing while it is held has to start it again
              // with a fresh cycle, which is also what a finished cycle needs.
              if (slideshowHeld) {
                cycleRef.current = 0
                setPaused(false)
              } else {
                setPaused(true)
              }
            }}
            aria-label={slideshowHeld ? st('Play the destination slideshow') : st('Pause the destination slideshow')}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/30 bg-black/25 text-white backdrop-blur-md transition-colors hover:bg-black/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {slideshowHeld ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
        </div>
      </div>
    </section>
  )
}
