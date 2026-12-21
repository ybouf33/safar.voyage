import type { Metadata } from 'next'
import { PanelFrame } from '@/components/dash/shell'

export const metadata: Metadata = {
  title: 'Safar — Partner',
  description: 'Answer Safar booking requests, manage your services and your calendar.',
}

/** The bars stay mounted while the pages inside change, as in the admin. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PanelFrame role="partner">{children}</PanelFrame>
}
