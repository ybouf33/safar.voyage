import { LanguageProvider } from '@/components/landing/language'
import { ScrollReveal } from '@/components/landing/scroll-reveal'
import { SiteFooter } from '@/components/landing/site-footer'
import { SiteNav } from '@/components/landing/site-nav'

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <div className="landing-page flex min-h-screen flex-col bg-safar-cream font-sans text-safar-ink antialiased">
        <ScrollReveal />
        <SiteNav variant="light" />
        <main className="flex-1 pt-24 sm:pt-28">{children}</main>
        <SiteFooter />
      </div>
    </LanguageProvider>
  )
}
