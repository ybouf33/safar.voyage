import type { SVGProps } from 'react'
import './logo.css'

/**
 * The Safar sign: a Moroccan horseshoe door, the road of the trip winding through it as an S,
 * and the orange dot of the next stop, the one that leads on every step of /start.
 * The door and the word take the text colour around them and the road is cut out of the door, so
 * one drawing works on paper, on glass, over a photo and at night. `--logo-dot` recolours the dot,
 * which drives up the road when the sign appears and again when it is pointed at (logo.css).
 * The same drawing as a file: public/logo-safar.svg, public/logo-safar-light.svg, app/icon.svg.
 */
export const DOOR = 'M50 0C73 4 96 23.1 96 47C96 60.3 91.4 70.9 84 79.2V110a10 10 0 0 1-10 10H26a10 10 0 0 1-10-10V79.2C8.6 70.9 4 60.3 4 47C4 23.1 27 4 50 0ZM60 120C60 107 73.5 103 73.5 88A26 26 0 0 0 54.98 63.10L42.90 59.47A12.5 12.5 0 0 1 46.5 35.0H50.0A5.25 5.25 0 0 0 50.0 24.5H46.5A23 23 0 0 0 33.23 66.28L52.98 80.24A9.5 9.5 0 0 1 57.0 88C57.0 101 33 102 33 120Z'
/** The outside of the door on its own, for drawing its line. */
export const DOOR_LINE = DOOR.slice(0, DOOR.indexOf('Z') + 1)
/** The middle of the road, from the doorstep out to the place where the dot stands. */
export const ROAD = 'M46.5 120C46.5 106.5 65.25 102 65.25 88A17.75 17.75 0 0 0 55.67 72.24L38.33 63.26A17.75 17.75 0 0 1 46.5 29.75H68.6'
export const WORD = 'M164.9 57.3C161.6 51.0 155.6 47.5 148.1 47.5C138.3 47.5 131.4 52.5 131.4 60.1C131.4 67.7 138.6 70.1 148.9 72.2C159.9 74.3 166.8 77.1 166.8 84.9C166.8 92.7 159.4 97.5 149.0 97.5C139.9 97.5 133.1 94.0 129.7 87.3M239.2 72.5a25 25 0 1 0-50 0a25 25 0 1 0 50 0M239.2 47.5V97.5M290.6 22.5h-2Q270.6 22.5 270.6 40.5V97.5M259.6 48.5h30M354.5 72.5a25 25 0 1 0-50 0a25 25 0 1 0 50 0M354.5 47.5V97.5M378.9 47.5V97.5M378.9 72.5C378.9 56.5 385.9 47.5 399.9 47.5'

type Props = SVGProps<SVGSVGElement> & { /** Empty when the link around it already has a name. */ label?: string }
const named = (label: string) => (label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })

/** The traveller: one round dot at rest on the end of the road. */
export function Dot() {
  return (
    <>
      <circle className="logo-ring" cx="68.6" cy="30" r="9" />
      <path className="logo-dot" fill="none" strokeWidth="18" strokeLinecap="round" pathLength={100} d={ROAD} />
    </>
  )
}

function Sign() {
  return (
    <>
      <path fill="currentColor" fillRule="evenodd" d={DOOR} />
      <Dot />
    </>
  )
}

/** The sign alone, where the whole name has no room. */
export function LogoMark({ label = 'Safar', ...props }: Props) {
  return (
    <svg viewBox="0 0 100 120" {...named(label)} {...props}>
      <Sign />
    </svg>
  )
}

export function Logo({ label = 'Safar', ...props }: Props) {
  return (
    <svg viewBox="0 0 408 120" {...named(label)} {...props}>
      <Sign />
      <path fill="none" stroke="currentColor" strokeWidth="14.4" strokeLinecap="round" strokeLinejoin="round" d={WORD} />
    </svg>
  )
}
