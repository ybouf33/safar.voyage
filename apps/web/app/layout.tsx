import { DragScroll } from '@/components/drag-scroll'
import type { Metadata, Viewport } from 'next'
import { Cairo, Fraunces, Instrument_Sans, Public_Sans } from 'next/font/google'
import { cookies } from 'next/headers'
import { isLocale } from '@/components/landing/dictionary'
import { isCurrency, type RatesDto } from '@safar/shared'
import { CurrencyProvider } from '@/lib/currency'
import { LocaleStart } from '@/lib/locale'
import { SITE_ORIGIN } from '@/lib/site'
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

// The on-screen keyboard never resizes the page, so the planner and its map keep their place.
// It does shrink the visual viewport, the only way to know where the keys start: with
// 'overlays-content' Android reports nothing and a field cannot be put on top of them.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-visual',
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_ORIGIN),
  title: 'Safar — Morocco trips planned from partners who confirm every line',
  description:
    'Tell us the city, dates, nights, travellers and budget. Safar builds a day-by-day plan from partners we work with, at their own prices with nothing added on top, and nothing is confirmed until the partner confirms it.',
  openGraph: {
    type: 'website',
    siteName: 'Safar',
    url: SITE_ORIGIN,
    title: 'Safar — Morocco trips planned from partners who confirm every line',
    description:
      'A day-by-day Morocco plan at partner prices, with nothing added on top and nothing confirmed until the partner confirms it.',
  },
  twitter: { card: 'summary_large_image' },
}

// Applied before first paint so a saved light-mode admin never flashes dark. Kept in the root
// layout's <head> (server-rendered once) so it runs on every hard load without React ever
// creating a script element during client-side navigation. The DOM attribute it sets is not
// owned by React.
// The language is read from a cookie on the server, so a page is written in it from the first byte.
// Browsers that chose one before the cookie existed only have it in localStorage: they get the cookie
// and ask for the page once more, before anything is painted. Otherwise the two are kept the same.
const PRE_PAINT_LOCALE =
  "try{var k='safar-locale',s=localStorage.getItem(k),c=(document.cookie.match(/(?:^|; )safar-locale=(en|fr|ar|es)(?:;|$)/)||[])[1];if(c){if(c!==s)localStorage.setItem(k,c)}else if(/^(en|fr|ar|es)$/.test(s||'')){document.cookie=k+'='+s+'; path=/; max-age=31536000; samesite=lax';if(s!=='en'&&document.cookie.indexOf(k+'='+s)>-1){window.__again=1;document.documentElement.style.visibility='hidden';location.hash?location.reload():location.replace(location.href)}}}catch(e){}"

// The landing splash plays once per visit, when the visitor arrives on the home page by its
// address: not on a reload, not when he comes back from another page. It is display:none until
// this runs, it runs before first paint, and it takes itself away even if the page's own script
// never arrives.
const PRE_PAINT_INTRO =
  "try{if(!window.__again&&location.pathname==='/'){var d=document.documentElement,n=performance.getEntriesByType('navigation')[0];if(!sessionStorage.getItem('safar-intro-seen')&&!location.hash&&(!n||n.type==='navigate')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.intro='on';setTimeout(function(){delete d.dataset.intro},9000)}sessionStorage.setItem('safar-intro-seen','1')}}catch(e){}"

const PRE_PAINT_THEME =
  "try{var m=localStorage.getItem('safar-admin-theme');document.documentElement.dataset.adminTheme=m==='light'||(!m&&/^\\/(me|partner|admin|login|register\\/partner)(\\/|$)/.test(location.pathname))?'light':'dark'}catch(e){document.documentElement.dataset.adminTheme='dark'}"

/** The live exchange rates, so a page is already written in the currency he chose. Without them it is in euros. */
async function getRates(): Promise<RatesDto | null> {
  try {
    const base = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000').replace(/\/$/, '')
    const response = await fetch(`${base}/v1/currency/rates`, { next: { revalidate: 60 }, signal: AbortSignal.timeout(1500) })
    return response.ok ? ((await response.json()) as RatesDto) : null
  } catch {
    return null
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [jar, rates] = await Promise.all([cookies(), getRates()])
  const saved = jar.get('safar-locale')?.value ?? null
  const money = jar.get('safar-currency')?.value
  const locale = isLocale(saved) ? saved : 'en'
  return (
    // suppressHydrationWarning only covers this element's attributes: the pre-paint script sets
    // data-admin-theme on <html> before React hydrates, which is intentional.
    <html lang={locale} dir={locale === 'ar' ? 'rtl' : 'ltr'} suppressHydrationWarning className={`${display.variable} ${landing.variable} ${sans.variable} ${arabic.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_LOCALE }} />
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_INTRO }} />
        <script dangerouslySetInnerHTML={{ __html: PRE_PAINT_THEME }} />
      </head>
      <body className="min-h-screen antialiased">
        <LocaleStart locale={locale}>
          <CurrencyProvider start={isCurrency(money) ? money : 'EUR'} startRates={rates}>{children}</CurrencyProvider>
        </LocaleStart>
        <DragScroll />
      </body>
    </html>
  )
}
