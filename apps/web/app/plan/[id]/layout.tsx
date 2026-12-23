import { LanguageProvider } from "@/components/landing/language"

/** The trip page stands on its own: no site header, no footer, nothing to scroll past to leave. */
export default function PlanLayout({ children }: { children: React.ReactNode }) {
  return (
    <LanguageProvider>
      <div className="plan-page landing-page min-h-screen font-sans text-safar-ink antialiased">
        <main>{children}</main>
      </div>
    </LanguageProvider>
  )
}
