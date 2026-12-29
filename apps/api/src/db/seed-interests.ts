import { eq } from 'drizzle-orm'
import { db, pool } from './index.js'
import { interests } from './schema.js'

/*
 * The eight interests the planner opened with, moved from the code into the table.
 * The keys are the ones services and plans already store, so nothing has to be re-tagged;
 * the wording is the one the landing already showed in each language.
 */
const SEED = [
  { key: 'culture', icon: 'landmark', sortOrder: 10, labelEn: 'Culture & history', labelFr: 'Culture et histoire', labelEs: 'Cultura e historia', labelAr: 'ثقافة وتاريخ', hintEn: 'Palaces, museums, medina', hintFr: 'Palais, musées, médina', hintEs: 'Palacios, museos, medina', hintAr: 'القصور والمتاحف والمدينة العتيقة' },
  { key: 'food', icon: 'utensils', sortOrder: 20, labelEn: 'Food', labelFr: 'Gastronomie', labelEs: 'Gastronomía', labelAr: 'فن الطبخ', hintEn: 'Street food, cooking, dinners', hintFr: 'Street food, cuisine, dîners', hintEs: 'Comida callejera, cocina, cenas', hintAr: 'مأكولات الشارع ودروس الطبخ وعشاء مميز' },
  { key: 'nature', icon: 'trees', sortOrder: 30, labelEn: 'Nature', labelFr: 'Nature', labelEs: 'Naturaleza', labelAr: 'طبيعة', hintEn: 'Mountains, waterfalls, gardens', hintFr: 'Montagnes, cascades, jardins', hintEs: 'Montañas, cascadas, jardines', hintAr: 'جبال وشلالات وحدائق' },
  { key: 'adventure', icon: 'bike', sortOrder: 40, labelEn: 'Adventure', labelFr: 'Aventure', labelEs: 'Aventura', labelAr: 'مغامرة', hintEn: 'Quad, balloon, hiking', hintFr: 'Quad, montgolfière, randonnée', hintEs: 'Quad, globo, senderismo', hintAr: 'الدراجات الرباعية والمنطاد والمشي الجبلي' },
  { key: 'shopping', icon: 'shopping-bag', sortOrder: 50, labelEn: 'Shopping & crafts', labelFr: 'Shopping et artisanat', labelEs: 'Compras y artesanía', labelAr: 'التسوق والصناعة التقليدية', hintEn: 'Souks, pottery, spices', hintFr: 'Souks, poterie, épices', hintEs: 'Zocos, cerámica, especias', hintAr: 'الأسواق والفخار والتوابل' },
  { key: 'wellness', icon: 'flower', sortOrder: 60, labelEn: 'Wellness', labelFr: 'Bien-être', labelEs: 'Bienestar', labelAr: 'الاسترخاء والعافية', hintEn: 'Hammam, massage, calm', hintFr: 'Hammam, massage, calme', hintEs: 'Hammam, masajes, calma', hintAr: 'الحمّام التقليدي والتدليك والاسترخاء' },
  { key: 'desert', icon: 'tent', sortOrder: 70, labelEn: 'Desert', labelFr: 'Désert', labelEs: 'Desierto', labelAr: 'صحراء', hintEn: 'Camels, camps, stars', hintFr: 'Chameaux, camps, étoiles', hintEs: 'Camellos, campamentos, estrellas', hintAr: 'الجمال والمخيمات وسماء النجوم' },
  { key: 'family', icon: 'users', sortOrder: 80, labelEn: 'Family', labelFr: 'Famille', labelEs: 'Familia', labelAr: 'عائلة', hintEn: 'Easy for all ages', hintFr: 'Pour tous les âges', hintEs: 'Fácil para todas las edades', hintAr: 'مناسب لجميع الأعمار' },
]

/** Idempotent: safe to run on every seed. Returns how many interests exist afterwards. */
export async function ensureInterests(): Promise<number> {
  for (const one of SEED) {
    const [existing] = await db.select({ id: interests.id }).from(interests).where(eq(interests.key, one.key)).limit(1)
    if (existing) {
      await db.update(interests).set({ ...one, active: true }).where(eq(interests.id, existing.id))
    } else {
      await db.insert(interests).values({ ...one, active: true })
    }
  }
  return SEED.length
}

// Still runnable on its own: `tsx src/db/seed-interests.ts`
if (process.argv[1]?.endsWith('seed-interests.ts')) {
  ensureInterests()
    .then((count) => console.log(`Interests seeded: ${count}.`))
    .catch((error) => {
      console.error(error)
      process.exitCode = 1
    })
    .finally(async () => {
      await pool.end()
    })
}
