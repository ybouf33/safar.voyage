import type { Config } from 'tailwindcss'

export default {
  darkMode: ['class'],
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: { DEFAULT: 'hsl(var(--primary))', foreground: 'hsl(var(--primary-foreground))' },
        secondary: { DEFAULT: 'hsl(var(--secondary))', foreground: 'hsl(var(--secondary-foreground))' },
        destructive: { DEFAULT: 'hsl(var(--destructive))', foreground: 'hsl(var(--destructive-foreground))' },
        muted: { DEFAULT: 'hsl(var(--muted))', foreground: 'hsl(var(--muted-foreground))' },
        accent: { DEFAULT: 'hsl(var(--accent))', foreground: 'hsl(var(--accent-foreground))' },
        card: { DEFAULT: 'hsl(var(--card))', foreground: 'hsl(var(--card-foreground))' },
        safar: {
          ink: '#1c1917',
          cream: '#fbf8f2',
          sand: '#f3ecdf',
          clay: '#b4552d',
          clayDark: '#8f3f1f',
          olive: '#5c6b4c',
          line: '#e3d9c8',
          saffron: '#c98a2e',
          majorelle: '#2b4f9e',
          // The brand fill and its pressed states: see --safar-orange-* in globals.css.
          orange: 'rgb(var(--safar-orange-rgb) / <alpha-value>)',
          orangeHover: 'rgb(var(--safar-orange-hover-rgb) / <alpha-value>)',
          orangeActive: 'rgb(var(--safar-orange-active-rgb) / <alpha-value>)',
          // Text-safe orange. Darker than the fill: text only, never a fill.
          orangeInk: 'rgb(var(--safar-orange-ink-rgb) / <alpha-value>)',
          // Light orange for text and icons on dark surfaces. Never a fill.
          orangeTint: 'rgb(var(--safar-orange-tint-rgb) / <alpha-value>)',
        },
        // Dashboard tokens: values live in globals.css as RGB channels so every
        // token keeps Tailwind's /opacity modifiers and `.traveller-scope` can
        // swap the palette to the traveller desk's warm terracotta theme.
        // ok / warn / bad are reserved for status badges only.
        dash: {
          sand: 'rgb(var(--dash-sand) / <alpha-value>)',
          card: 'rgb(var(--dash-card) / <alpha-value>)',
          ink: 'rgb(var(--dash-ink) / <alpha-value>)',
          muted: 'rgb(var(--dash-muted) / <alpha-value>)',
          faint: 'rgb(var(--dash-faint) / <alpha-value>)',
          line: 'rgb(var(--dash-line) / <alpha-value>)',
          ember: 'rgb(var(--dash-ember) / <alpha-value>)',
          atlas: 'rgb(var(--dash-atlas) / <alpha-value>)',
          atlasDark: 'rgb(var(--dash-atlas-dark) / <alpha-value>)',
          ok: 'rgb(var(--dash-ok) / <alpha-value>)',
          warn: 'rgb(var(--dash-warn) / <alpha-value>)',
          bad: 'rgb(var(--dash-bad) / <alpha-value>)',
        },
        // Partner workspace palette: a light "operations desk" — warm paper canvas,
        // deep zellige-green brand and a saffron accent for anything that needs
        // the partner's attention. Values live in globals.css (.partner-scope) as
        // RGB channels so every token keeps Tailwind's /opacity modifiers.
        partner: {
          canvas: 'rgb(var(--p-canvas) / <alpha-value>)',
          surface: 'rgb(var(--p-surface) / <alpha-value>)',
          sunken: 'rgb(var(--p-sunken) / <alpha-value>)',
          line: 'rgb(var(--p-line) / <alpha-value>)',
          lineStrong: 'rgb(var(--p-line-strong) / <alpha-value>)',
          ink: 'rgb(var(--p-ink) / <alpha-value>)',
          muted: 'rgb(var(--p-muted) / <alpha-value>)',
          faint: 'rgb(var(--p-faint) / <alpha-value>)',
          brand: 'rgb(var(--p-brand) / <alpha-value>)',
          brandDeep: 'rgb(var(--p-brand-deep) / <alpha-value>)',
          brandSoft: 'rgb(var(--p-brand-soft) / <alpha-value>)',
          accent: 'rgb(var(--p-accent) / <alpha-value>)',
          accentSoft: 'rgb(var(--p-accent-soft) / <alpha-value>)',
          ok: 'rgb(var(--p-ok) / <alpha-value>)',
          okSoft: 'rgb(var(--p-ok-soft) / <alpha-value>)',
          bad: 'rgb(var(--p-bad) / <alpha-value>)',
          badSoft: 'rgb(var(--p-bad-soft) / <alpha-value>)',
          info: 'rgb(var(--p-info) / <alpha-value>)',
          infoSoft: 'rgb(var(--p-info-soft) / <alpha-value>)',
          terra: 'rgb(var(--p-terra) / <alpha-value>)',
          terraSoft: 'rgb(var(--p-terra-soft) / <alpha-value>)',
        },
        // Palette sampled from the admin dashboard reference design. The token
        // values are CSS variables (globals.css) so the moon/sun toggle can
        // switch between the dark reference look and the light palette.
        // color-mix makes opacity modifiers (bg-sneat-teal/15) work on the variables.
        sneat: {
          bg: 'color-mix(in srgb, var(--admin-bg) calc(<alpha-value> * 100%), transparent)',
          card: 'color-mix(in srgb, var(--admin-card) calc(<alpha-value> * 100%), transparent)',
          sub: 'color-mix(in srgb, var(--admin-sub) calc(<alpha-value> * 100%), transparent)',
          teal: 'color-mix(in srgb, var(--admin-teal) calc(<alpha-value> * 100%), transparent)',
          tealDark: 'color-mix(in srgb, var(--admin-teal-dark) calc(<alpha-value> * 100%), transparent)',
          green: 'color-mix(in srgb, var(--admin-green) calc(<alpha-value> * 100%), transparent)',
          red: 'color-mix(in srgb, var(--admin-red) calc(<alpha-value> * 100%), transparent)',
          purple: 'color-mix(in srgb, var(--admin-purple) calc(<alpha-value> * 100%), transparent)',
          gold: 'color-mix(in srgb, var(--admin-gold) calc(<alpha-value> * 100%), transparent)',
          sky: 'color-mix(in srgb, var(--admin-sky) calc(<alpha-value> * 100%), transparent)',
          ink: 'color-mix(in srgb, var(--admin-ink) calc(<alpha-value> * 100%), transparent)',
          muted: 'color-mix(in srgb, var(--admin-muted) calc(<alpha-value> * 100%), transparent)',
          faint: 'color-mix(in srgb, var(--admin-faint) calc(<alpha-value> * 100%), transparent)',
          bar: 'color-mix(in srgb, var(--admin-bar) calc(<alpha-value> * 100%), transparent)',
          line: 'color-mix(in srgb, var(--admin-line) calc(<alpha-value> * 100%), transparent)',
          lineSoft: 'color-mix(in srgb, var(--admin-line-soft) calc(<alpha-value> * 100%), transparent)',
          hover: 'color-mix(in srgb, var(--admin-hover) calc(<alpha-value> * 100%), transparent)',
          tint: 'color-mix(in srgb, var(--admin-tint) calc(<alpha-value> * 100%), transparent)',
          brand: 'color-mix(in srgb, var(--admin-brand) calc(<alpha-value> * 100%), transparent)',
          tileSky: 'color-mix(in srgb, var(--admin-tile-sky) calc(<alpha-value> * 100%), transparent)',
          tileGold: 'color-mix(in srgb, var(--admin-tile-gold) calc(<alpha-value> * 100%), transparent)',
          tilePurple: 'color-mix(in srgb, var(--admin-tile-purple) calc(<alpha-value> * 100%), transparent)',
          barSecondary: 'color-mix(in srgb, var(--admin-bar-secondary) calc(<alpha-value> * 100%), transparent)',
          gaugeTrack: 'color-mix(in srgb, var(--admin-gauge-track) calc(<alpha-value> * 100%), transparent)',
          accent: 'color-mix(in srgb, var(--admin-accent) calc(<alpha-value> * 100%), transparent)',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sneat: ['var(--font-landing)', 'var(--font-cairo)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Editorial display serif for headline treatments, and the UI sans.
        // Cairo sits behind both so Arabic text still renders cleanly if a
        // component forgets the locale override.
        display: ['var(--font-display)', 'Cairo', 'Noto Naskh Arabic', 'Traditional Arabic', 'ui-serif', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Cairo', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
} satisfies Config
