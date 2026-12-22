// Shared Sneat tokens used by every /admin page (kept in one place so all pages look identical).
// Colours come from the sneat.* palette (CSS variables) so the dark/light toggle applies everywhere.
// `admin-card` marks cards for the scroll reveal; `admin-ripple` gives buttons the click wave.
export const CARD = 'admin-card rounded-lg bg-sneat-card shadow-[0_2px_6px_0_var(--admin-shadow)]'
export const INPUT =
  'h-10 w-full rounded-md border border-sneat-line bg-sneat-card px-3 text-sm text-sneat-ink outline-none transition-[border-color,box-shadow] duration-200 placeholder:text-sneat-faint hover:border-sneat-faint focus:border-sneat-teal focus:shadow-[0_0_0.25rem_0.05rem_rgb(var(--admin-teal-rgb)/0.15)]'
export const LABEL = 'mb-1.5 block text-xs font-medium text-sneat-muted'
export const BTN_TEAL =
  'admin-ripple inline-flex h-10 items-center justify-center gap-2 rounded-md bg-sneat-teal px-4 text-sm font-medium text-white shadow-[0_0.125rem_0.25rem_0_rgb(var(--admin-teal-rgb)/0.4)] transition-all duration-200 hover:-translate-y-px hover:bg-sneat-tealDark hover:shadow-[0_0.25rem_0.75rem_0_rgb(var(--admin-teal-rgb)/0.45)] active:translate-y-0 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60'
export const BTN_OUTLINE =
  'admin-ripple inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-sneat-line px-3 text-xs font-medium text-sneat-ink transition-all duration-200 hover:border-sneat-teal hover:bg-[rgb(var(--admin-teal-rgb)/0.08)] hover:text-sneat-teal active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60'
export const TH = 'py-2.5 pe-4 text-start font-medium'
export const TH_END = 'py-2.5 text-end font-medium'
export const THEAD_ROW = 'border-b border-sneat-line text-[11px] uppercase tracking-wide text-sneat-faint'
export const TR = 'border-b border-sneat-lineSoft transition-colors duration-150 last:border-0 hover:bg-sneat-hover'
export const TD = 'py-3 pe-4'
/** Neutral pill for inactive / role / status-less chips. */
export const CHIP = 'bg-sneat-tint text-sneat-faint'
/** Compact toggle button in the admin top bar. */
export const TOP_ICON =
  'admin-ripple inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sneat-muted transition-colors hover:bg-sneat-hover hover:text-sneat-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sneat-teal/50'
/** Close (X) button of popups: grows red on hover. */
export const CLOSE_BTN =
  'admin-ripple inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sneat-line text-sneat-muted transition-all duration-200 hover:rotate-90 hover:border-sneat-red hover:bg-sneat-red hover:text-white hover:shadow-[0_0.25rem_0.75rem_0_rgba(255,62,29,0.4)] active:scale-95 disabled:pointer-events-none disabled:opacity-50'
