import type { Metadata } from 'next'
import { PanelFrame } from '@/components/dash/shell'

export const metadata: Metadata = { title: 'Safar — My trips' }

/** The bars stay mounted while the pages inside change, as in the admin. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PanelFrame role="traveller">{children}</PanelFrame>
}
