'use client'

import Link from 'next/link'
import { ArrowRight, MoonStar, Plus } from 'lucide-react'
import type { UserDto } from '@safar/shared'
import { useDash } from './i18n'
import { Head } from './me/parts'
import { useW } from './me/words'
import { ModulePanel } from './modules/home'
import { offerWords } from './modules/offer-form'
import { Answers, Income, Steps } from './pro/charts'
import { DeskStage } from './pro/stage'
import { usePro } from './pro/store'

/** /partner — his business on its map with what needs an answer, then what to do next and how he is doing. */
export function PartnerHome({ user }: { user: UserDto }) {
  const { t } = useDash()
  const w = useW()
  const { waiting, profile, services } = usePro()
  // The one house of a villa is already there: its nights are what changes.
  const house = profile?.kind === 'villa' && (services ?? []).length > 0
  const count = waiting.length
  return (
    <div className="hq-home">
      <Head
        title={t('partner.welcome', { name: user.name.trim().split(/\s+/)[0] || user.name })}
        body={count > 0 ? t(count === 1 ? 'partner.heroAwaitingOne' : 'partner.heroAwaitingMany', { count }) : t('partner.heroClear')}
      >
        <div className="hq-quick">
          {house ? (
            <Link href="/partner/nights" className="sd-soft"><MoonStar size={17} aria-hidden="true" />{w('Night prices')}</Link>
          ) : (
            <Link href="/partner/services?new=1" className="sd-soft"><Plus size={17} aria-hidden="true" />{w(offerWords(profile).add)}</Link>
          )}
          <Link href="/partner/inbox" className="sd-main"><span>{t('partner.openInbox')}</span><i><ArrowRight size={18} className="rtl:rotate-180" aria-hidden="true" /></i></Link>
        </div>
      </Head>
      <ModulePanel />
      <DeskStage />
      <Steps />
      <div className="hq-pair">
        <Income />
        <Answers />
      </div>
    </div>
  )
}
