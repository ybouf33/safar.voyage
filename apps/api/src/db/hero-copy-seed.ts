import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { db } from './index.js'
import { heroCopy } from './schema.js'

/** Current hero wording, seeded per locale so the landing copy lives in the DB. */
const HERO_COPY: Array<{ locale: string; title: string; subtitle: string }> = [
  {
    locale: 'en',
    title: 'A real trip plan, confirmed partner by partner.',
    subtitle:
      'Explore Morocco with confidence. Discover unique destinations, trusted partners and unforgettable experiences.',
  },
  {
    locale: 'fr',
    title: 'Un vrai projet de voyage, confirmé partenaire par partenaire.',
    subtitle:
      'Explorez le Maroc en toute confiance. Découvrez des destinations uniques, des partenaires de confiance et des expériences inoubliables.',
  },
  {
    locale: 'es',
    title: 'Un plan de viaje real, confirmado socio por socio.',
    subtitle:
      'Explora Marruecos con confianza. Descubre destinos únicos, socios de confianza y experiencias inolvidables.',
  },
  {
    locale: 'ar',
    title: 'خطة سفر حقيقية، يؤكدها كل شريك بنداً ببند.',
    subtitle: 'اكتشف المغرب بثقة. وجهات فريدة، وشركاء موثوقون، وتجارب لا تُنسى.',
  },
]

/** Inserts any missing locale rows; existing (possibly edited) copy is left alone. */
export async function ensureHeroCopy(): Promise<number> {
  let created = 0
  for (const copy of HERO_COPY) {
    const [existing] = await db
      .select({ id: heroCopy.id })
      .from(heroCopy)
      .where(eq(heroCopy.locale, copy.locale))
      .limit(1)
    if (existing) continue
    await db.insert(heroCopy).values({
      id: randomUUID(),
      locale: copy.locale,
      title: copy.title,
      subtitle: copy.subtitle,
    })
    created += 1
  }
  return created
}
