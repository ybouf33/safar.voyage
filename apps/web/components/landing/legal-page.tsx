'use client'

import Link from 'next/link'
import { CONTACT_EMAIL } from '@/lib/site'
import { LanguageProvider, useLanguage } from './language'
import { SiteFooter } from './site-footer'
import { SiteNav } from './site-nav'

export type LegalKind = 'terms' | 'privacy' | 'cancellation'

type Section = { title: string; body: string[] }

const PENDING =
  'Safar is still completing its tourism licence and company registration details. The legal entity name, registration and licence numbers will be published here as soon as they are issued; until then, treat this page as a plain-language summary of how the service works today, not as a substitute for the final legal notice.'

const CONTENT: Record<LegalKind, { title: string; intro: string; sections: Section[] }> = {
  terms: {
    title: 'Terms of use',
    intro: 'How Safar plans a trip, what is confirmed, and what you pay — in plain words.',
    sections: [
      {
        title: 'What Safar does',
        body: [
          'Safar builds a day-by-day plan from services offered by local partners (stays, activities and transport) and sends each line of the plan to its partner to confirm. A plan on this site is a request, not a booking: nothing is booked until the partner confirms that line and you accept it.',
          'Partners answer on WhatsApp. Most answer within 24 hours; that is a target we work towards, not a guarantee.',
        ],
      },
      {
        title: 'Prices and payment',
        body: [
          'The prices shown are the partners’ own prices. Safar adds no fee and no markup on top of them.',
          'You pay each partner directly, at the price that partner confirmed, once every line of your plan is confirmed. Safar does not take online card payments on this site. If a partner cannot deliver a line, we propose a replacement rather than leaving a hole in the trip; you only pay for lines you accepted.',
        ],
      },
      {
        title: 'Your information',
        body: [
          'To send a plan we need your name and a WhatsApp number so partners can reach you about your trip. An account is optional. Please give accurate dates, traveller numbers and contact details — partners prepare rooms, cars and guides from them.',
        ],
      },
      {
        title: 'Changes and cancellation',
        body: [
          'You can change or cancel a plan from your plan link while it is still being confirmed. Once a partner has confirmed a line, that partner’s own cancellation conditions apply to it; ask us before you confirm if you need them in writing. See the cancellation page for the summary.',
        ],
      },
      { title: 'Legal notice', body: [PENDING] },
    ],
  },
  privacy: {
    title: 'Privacy',
    intro: 'What we collect to plan your trip, who sees it, and how to reach us about it.',
    sections: [
      {
        title: 'What we collect',
        body: [
          'Trip details you enter in the planner (city, dates, nights, travellers, budget, interests, flight details if you add them), your name, WhatsApp number and, if you give it, your email address. If you create an account, we also store your email, a hashed password (never the password itself) and your trip history.',
        ],
      },
      {
        title: 'Who sees it',
        body: [
          'Each partner sees only the lines of your plan that belong to them, with the name and contact details they need to confirm and deliver them. We do not sell your data, and we do not share it with advertisers.',
          'Messages about your trip are sent over WhatsApp, so WhatsApp’s own privacy terms apply to those messages.',
        ],
      },
      {
        title: 'Cookies',
        body: [
          'We use a session cookie if you sign in, a security (CSRF) cookie on forms, and a cookie that remembers your language. We do not use advertising trackers.',
        ],
      },
      {
        title: 'Your choices',
        body: [
          `Write to ${CONTACT_EMAIL} to ask what we hold about you, to correct it, or to have your account and trip data deleted. Deleting a plan from its link cancels the request with partners.`,
        ],
      },
      { title: 'Legal notice', body: [PENDING] },
    ],
  },
  cancellation: {
    title: 'Cancellation',
    intro: 'Nothing is booked until a partner confirms it — so cancelling early costs nothing.',
    sections: [
      {
        title: 'Before partners confirm',
        body: [
          'While your plan is still being built or waiting for partner answers, you can change or cancel it from your plan link at no cost. Nothing has been booked and nothing is owed.',
        ],
      },
      {
        title: 'After a partner confirms',
        body: [
          'Once you accept a confirmed line, that partner’s own cancellation conditions apply to that line — a riad, a guide and a driver may each have different deadlines. We will tell you a partner’s conditions before you accept their line when they have given them to us; if you need them in writing, ask before confirming.',
          'If a partner cancels a confirmed line, we propose a replacement at a price you approve first, or remove the line — you never pay for a line that was not delivered as confirmed.',
        ],
      },
      {
        title: 'How to cancel',
        body: [
          `Use “Cancel trip” on your plan link, or write to ${CONTACT_EMAIL} with your plan link and we will cancel it with the partners for you.`,
        ],
      },
      { title: 'Legal notice', body: [PENDING] },
    ],
  },
}

export function LegalPage({ kind }: { kind: LegalKind }) {
  return (
    <LanguageProvider>
      <LegalBody kind={kind} />
    </LanguageProvider>
  )
}

function LegalBody({ kind }: { kind: LegalKind }) {
  const { locale, dir } = useLanguage()
  const page = CONTENT[kind]
  return (
    <div dir={dir} lang={locale} className="min-h-screen bg-[#FFF8F2] font-sans text-[#1e2139] antialiased">
      <SiteNav variant="light" />
      <main className="mx-auto max-w-[820px] px-4 pb-16 pt-24 sm:px-8 sm:pt-28">
        <h1 className="font-serif text-[34px] font-bold leading-tight sm:text-[44px]">{page.title}</h1>
        <p className="mt-3 text-[16px] leading-relaxed text-[#4b5563]">{page.intro}</p>
        {page.sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-[20px] font-bold">{section.title}</h2>
            {section.body.map((paragraph) => (
              <p key={paragraph.slice(0, 40)} className="mt-3 text-[15px] leading-relaxed text-[#374151]">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <nav className="mt-14 flex flex-wrap gap-3 border-t border-[#f2e3d6] pt-6 text-[14px] font-semibold">
          <Link href="/terms" className="text-safar-orangeInk hover:underline">Terms</Link>
          <Link href="/privacy" className="text-safar-orangeInk hover:underline">Privacy</Link>
          <Link href="/cancellation" className="text-safar-orangeInk hover:underline">Cancellation</Link>
          <a href={`mailto:${CONTACT_EMAIL}`} dir="ltr" className="text-safar-orangeInk hover:underline">{CONTACT_EMAIL}</a>
        </nav>
      </main>
      <SiteFooter />
    </div>
  )
}
