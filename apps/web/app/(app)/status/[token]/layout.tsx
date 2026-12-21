import type { Metadata } from 'next'

// The status page is a private link for one traveller. Its title and description stay
// generic, and search engines are told not to index it, so the tab, a bookmark or a
// link preview never shows the traveller's name, city, dates or contact details.
export const metadata: Metadata = {
  title: 'Trip status — Safar',
  description: 'Read-only progress of one Safar trip: what is confirmed and what is still waiting for an answer.',
  robots: { index: false, follow: false },
}

export default function StatusLayout({ children }: { children: React.ReactNode }) {
  return children
}
