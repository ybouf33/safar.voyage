import { useEffect, useLayoutEffect, useRef } from 'react'

const useIsoLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect
const CURVE = 'cubic-bezier(0.32, 0.72, 0, 1)'
const TIME = 520

/**
 * Steps move like screens in an iOS app: the next one slides in over the old, which drifts back
 * and fades; going back does the opposite. `box` clips the slide and holds one child per step.
 */
export function useStepPush(box: React.RefObject<HTMLElement | null>, step: string, way: 1 | -1, scroller?: React.RefObject<HTMLElement | null>) {
  const last = useRef<{ step: string; node: HTMLElement } | null>(null)
  const scrolled = useRef(0)

  useEffect(() => {
    const node = scroller?.current
    if (!node) return
    const keep = () => {
      scrolled.current = node.scrollTop
    }
    node.addEventListener('scroll', keep, { passive: true })
    return () => node.removeEventListener('scroll', keep)
  }, [scroller])

  useIsoLayout(() => {
    const holder = box.current
    const node = holder?.querySelector<HTMLElement>(':scope > [data-step]')
    if (!holder || !node) return
    const before = last.current
    last.current = { step, node }
    if (!before || before.step === step) return
    const top = scrolled.current
    scrolled.current = 0
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    // Only a picture of the old step leaves: it can not be read, focused or pressed.
    const ghost = before.node.cloneNode(true) as HTMLElement
    ghost.removeAttribute('data-step')
    ghost.inert = true
    ghost.setAttribute('aria-hidden', 'true')
    ghost.classList.add('pl-ghost')
    ghost.querySelectorAll('[id]').forEach((one) => one.removeAttribute('id'))
    ghost.querySelectorAll('[data-field]').forEach((one) => one.removeAttribute('data-field'))
    ghost.style.top = `${-top}px`
    holder.append(ghost)

    const side = way * (getComputedStyle(holder).direction === 'rtl' ? -1 : 1)
    const at = (percent: number) => `translate3d(${percent * side}%, 0, 0)`
    const options = { duration: TIME, easing: CURVE }
    const coming = node.animate(
      [
        { transform: at(100), opacity: 0.4 },
        { opacity: 1, offset: 0.35 },
        { transform: 'none', opacity: 1 },
      ],
      options,
    )
    const going = ghost.animate([{ transform: 'none', opacity: 1 }, { opacity: 0, offset: 0.4 }, { transform: at(-34), opacity: 0 }], { ...options, fill: 'forwards' })
    const clean = () => ghost.remove()
    going.finished.then(clean, clean)
    return () => {
      coming.cancel()
      going.cancel()
      ghost.remove()
    }
    // The direction belongs to the step it was set with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])
}
