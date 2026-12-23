import type { Metadata } from 'next'
import { Cairo, Fraunces, Instrument_Sans, Public_Sans } from 'next/font/google'
import './globals.css'

// Display serif for the editorial headlines (landing hero, section titles) and a
// clean sans for UI copy. Self-hosted by next/font so there is no render-blocking
// request to a third-party CDN.
const display = Fraunces({
  subsets: ['latin'],
  weight: ['600', '700', '900'],
  variable: '--font-display',
  display: 'swap',
})

// Landing page: one contemporary grotesk for the city names, the headlines and the copy.
// Its width axis lets the long names (Chefchaouen) stand as tall as the short ones (Fès).
const landing = Instrument_Sans({
  subsets: ['latin', 'latin-ext'],
  axes: ['wdth'],
  variable: '--font-landing',
  display: 'swap',
})

const sans = Public_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
})

// Arabic locale typeface. Cairo covers both the display headlines and the UI
// copy so Arabic never falls back to a Latin serif or system face.
const arabic = Cairo({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700', '800', '900'],
  variable: '--font-cairo',
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Safar — Morocco trips planned from partners who confirm every line',
  description:
    'Tell us the city, dates, nights, travellers and budget. Safar builds a day-by-day plan from partners we work with, shows its 15% service fee on its own line, and nothing is confirmed until the partner confirms it.',
}

// Applied before first paint so a saved light-mode admin never flashes dark. Kept in the root
// layout's <head> (server-rendered once) so it runs on every hard load without React ever
// creating a script element during client-side navigation. The DOM attribute it sets is not
// owned by React.
// The landing splash is markup that JavaScript removes, so with scripts blocked it would
// cover the page for ever. It is display:none until this runs; it runs before first paint,
// and it only turns the splash on when this visitor has not seen it this session.
const PRE_PAINT_INTRO =
  "try{if(!sessionStorage.getItem('safar-intro-seen'))document.documentElement.dataset.intro='on'}catch(e){document.documentElement.dataset.intro='on'}"

const PRE_PAINT_THEME =
  "try{var m=localStorage.getItem('safar-admin-theme');document.documentElement.dataset.adminTheme=m==='light'||(!m&&/^\\/(me|partner|login\\/traveller)(\\/|$)/.test(location.pathname))?'light':'dark'}catch(e){document.documentElement.dataset.adminTheme='dark'}"

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning only covers this element's attributes: the pre-paint script sets
    // data-admin-theme on <html> before React hydrates, which is intentional.
    <html lang="en" suppressHydrationWarning className={`${display.variable} ${landing.variable} ${sans.variable} ${arabic.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_INTRO }} />
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_THEME }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  )
}
