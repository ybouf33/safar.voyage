import type { Metadata } from 'next'
import { AuthFrame } from '@/components/auth/auth-frame'

export const metadata: Metadata = {
  title: 'Sign in — Safar',
  description: 'Sign in to Safar to follow your trips, answer booking requests or manage the catalogue.',
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthFrame>{children}</AuthFrame>
}
