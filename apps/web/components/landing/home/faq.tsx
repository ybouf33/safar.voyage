'use client'

import { useId, useState } from 'react'
import { Plus } from 'lucide-react'
import { useLanguage } from '../language'

export function Faq() {
  const { t } = useLanguage()
  const [open, setOpen] = useState(0)
  const id = useId()
  return (
    <section id="faq" className="hm-faq" data-tone="light" data-cta="on">
      <i className="hm-lip" aria-hidden="true" />
      <div className="hm-wrap hm-faq-grid">
        <div className="hm-faq-head">
          <h2 data-in>{t.faq.title}</h2>
          <a href={`mailto:${t.footer.contactValue}`} className="hm-btn hm-btn--navy" data-in>
            {t.footer.contactValue}
          </a>
        </div>
        <div className="hm-faq-list">
          {t.faq.items.map((item, i) => (
            <div key={item.q} className="hm-faq-item" data-open={open === i || undefined} data-in>
              <h3>
                <button type="button" aria-expanded={open === i} aria-controls={`${id}-${i}`} id={`${id}-q${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
                  {item.q}
                  <span aria-hidden="true">
                    <Plus />
                  </span>
                </button>
              </h3>
              <div id={`${id}-${i}`} role="region" aria-labelledby={`${id}-q${i}`} className="hm-faq-answer" inert={open !== i}>
                <p>{item.a}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
