import type { Metadata } from 'next'
import { AdminFrame } from '@/components/admin/shell'

export const metadata: Metadata = {
  title: 'Safar — Admin',
  description: 'Safar back office: trips, bookings, partners, accounts, finance and WhatsApp.',
}

/** The navbar stays mounted from page to page; the pages render inside it. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminFrame>{children}</AdminFrame>
}
