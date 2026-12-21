import type { Metadata } from 'next'
import { PanelFrame } from '@/components/dash/shell'

export const metadata: Metadata = {
  title: 'Safar — My trips',
  description: 'Your Safar trips, their status and the plan of each one.',
}

/** The bars stay mounted while the pages inside change, as in the admin. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PanelFrame role="traveller">{children}</PanelFrame>
}
