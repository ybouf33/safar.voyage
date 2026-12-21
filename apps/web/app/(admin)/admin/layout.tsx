import type { Metadata } from 'next'
import { AdminFrame } from '@/components/admin/shell'

export const metadata: Metadata = {
  title: 'Safar — Admin',
  description: 'Safar back office: plans, partners, catalogue, reviews and the WhatsApp inbox.',
}

// Every /admin page shares the dark chrome by default (no public site header/footer).
// Public Sans is the typeface of the dashboard design; if the network is unavailable the browser falls back to the system sans.
// The pre-paint admin theme script lives in the root layout's <head> (app/layout.tsx).
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      <link
        href="https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500;600;700&display=swap"
        rel="stylesheet"
      />
      <div className="min-h-screen bg-sneat-bg font-sneat text-sneat-ink antialiased">
        {/* Persistent app bar: stays mounted across admin routes (pages render inside it). */}
        <AdminFrame>{children}</AdminFrame>
      </div>
    </>
  )
}
