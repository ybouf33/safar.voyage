import { LanguageProvider } from "@/components/landing/language"

/** The trip page stands on its own: no site header, no footer, nothing to scroll past to leave. */
export default function PlanLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <div className="plan-page landing-page min-h-screen bg-white font-sans text-safar-ink antialiased">
        <main className="px-3 pb-10 pt-4 sm:px-6 sm:pt-6">{children}</main>
      </div>
    </LanguageProvider>
  )
}
