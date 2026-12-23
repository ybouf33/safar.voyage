import type { Metadata } from 'next'
import { MeFrame } from '@/components/dash/me/shell'

export const metadata: Metadata = {
  title: 'Safar — My trips',
  description: 'Your Safar trips, their status and the plan of each one.',
}

/** The menu and the bars stay mounted while the pages inside change. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <MeFrame>{children}</MeFrame>
}
