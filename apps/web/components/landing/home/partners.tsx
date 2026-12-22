'use client'

import { useRef, type CSSProperties } from 'react'
import Link from 'next/link'
import { ArrowRight, Check } from 'lucide-react'
import { useLanguage } from '../language'
import { PartnerForm } from '../partner-form'
import { RoleLink } from '../role-link'
import { useCopy } from './copy'
import { Layers, type Backdrop } from './layers'
import { usePainter, useScene } from './motion'

export function Partners({ backdrop }: { backdrop: Backdrop | null }) {
  const { t } = useLanguage()
  const copy = useCopy()
  const section = useRef<HTMLElement>(null)
  const paint = usePainter(section)
  useScene(section, null, (p) => paint({ '--s': p * 0.9 }))
  return (
    <section ref={section} id="partners" className="hm-partners" data-tone="dark">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-partners-photo" aria-hidden="true">
        <div className="hm-stage">
          <div className="hm-scene hm-scene--still" style={{ '--fx': backdrop?.focus } as CSSProperties}>
            {backdrop ? <Layers photo={backdrop.photo} lazy /> : null}
          </div>
        </div>
      </div>
      <div className="hm-wrap hm-partners-grid">
        <div className="hm-partners-copy">
          <h2 data-in>{copy.partners.title}</h2>
          <p data-in>{t.partners.intro}</p>
          <ul>
            {t.partners.gets.map((item) => (
              <li key={item} data-in>
                <i aria-hidden="true">
                  <Check strokeWidth={3} />
                </i>
                {item}
              </li>
            ))}
          </ul>
          <div className="hm-partners-acts" data-in>
            <Link href="/register/partner" className="hm-btn hm-btn--white">
              {copy.partners.register}
              <span className="hm-btn-dot" aria-hidden="true">
                <ArrowRight className="h-[18px] w-[18px] rtl:-scale-x-100" />
              </span>
            </Link>
            <RoleLink role="partner" className="hm-btn hm-btn--glass">
              {t.partners.existingLink}
            </RoleLink>
          </div>
        </div>
        <div className="hm-partners-form" data-in>
          <PartnerForm />
        </div>
      </div>
    </section>
  )
}
