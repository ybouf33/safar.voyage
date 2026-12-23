import type { Locale } from '../dictionary'

/**
 * City names and taglines come from the database, in the language the admin typed them. These
 * tables only translate the ones we know; anything else is shown exactly as stored.
 */
type Words = Partial<Record<Locale, string>>

const NAMES: Record<string, Words> = {
  marrakech: { ar: 'مراكش' },
  casablanca: { ar: 'الدار البيضاء' },
  chefchaouen: { ar: 'شفشاون' },
  fes: { es: 'Fez', ar: 'فاس' },
  tangier: { fr: 'Tanger', es: 'Tánger', ar: 'طنجة' },
  essaouira: { es: 'Esauira', ar: 'الصويرة' },
  agadir: { ar: 'أكادير' },
  merzouga: { ar: 'مرزوكة' },
  ouarzazate: { es: 'Uarzazat', ar: 'ورزازات' },
  dakhla: { es: 'Dajla', ar: 'الداخلة' },
  taghazout: { ar: 'تغازوت' },
  sahara: { es: 'Sáhara', ar: 'الصحراء' },
  zagora: { ar: 'زاكورة' },
  rabat: { ar: 'الرباط' },
  tetouan: { es: 'Tetuán', ar: 'تطوان' },
  errachidia: { ar: 'الرشيدية' },
  nador: { ar: 'الناظور' },
  oujda: { es: 'Uchda', ar: 'وجدة' },
  laayoune: { es: 'El Aaiún', ar: 'العيون' },
  'al hoceima': { es: 'Alhucemas', ar: 'الحسيمة' },
  'beni mellal': { ar: 'بني ملال' },
  guelmim: { ar: 'كلميم' },
  'tan-tan': { ar: 'طانطان' },
  bouarfa: { ar: 'بوعرفة' },
  smara: { ar: 'السمارة' },
}

const TAGLINES: Record<string, Words> = {
  'the red city': { fr: 'La ville rouge', es: 'La ciudad roja', ar: 'المدينة الحمراء' },
  'coastal pulse': { fr: 'Le pouls de la côte', es: 'El pulso de la costa', ar: 'نبض الساحل' },
  'the blue pearl': { fr: 'La perle bleue', es: 'La perla azul', ar: 'اللؤلؤة الزرقاء' },
  'the old medina': { fr: 'La vieille médina', es: 'La vieja medina', ar: 'المدينة العتيقة' },
  'gateway to the strait': { fr: 'La porte du détroit', es: 'La puerta del estrecho', ar: 'بوابة المضيق' },
  'ocean breeze': { fr: 'La brise de l’océan', es: 'Brisa del océano', ar: 'نسيم المحيط' },
  'the city of the wind': { fr: 'La cité des vents', es: 'La ciudad del viento', ar: 'مدينة الرياح' },
  'sunlit atlantic': { fr: 'L’Atlantique au soleil', es: 'El Atlántico al sol', ar: 'أطلسي مشمس' },
  'the atlantic coast': { fr: 'La côte atlantique', es: 'La costa atlántica', ar: 'الساحل الأطلسي' },
  'golden dunes': { fr: 'Les dunes dorées', es: 'Dunas doradas', ar: 'الكثبان الذهبية' },
  'the golden dunes': { fr: 'Les dunes dorées', es: 'Las dunas doradas', ar: 'الكثبان الذهبية' },
  'the kasbah valley': { fr: 'La vallée des kasbahs', es: 'El valle de las kasbahs', ar: 'وادي القصبات' },
  'lagoon winds': { fr: 'Les vents du lagon', es: 'Vientos de laguna', ar: 'رياح البحيرة' },
  'surf and sunset': { fr: 'Surf et couchers de soleil', es: 'Surf y atardeceres', ar: 'أمواج وغروب' },
  'beyond the dunes': { fr: 'Au-delà des dunes', es: 'Más allá de las dunas', ar: 'ما وراء الكثبان' },
  'gateway to the draa': { fr: 'La porte du Drâa', es: 'La puerta del Draa', ar: 'بوابة درعة' },
}

/** "Fès" and "fes" are the same place. */
export const placeKey = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()

export const placeName = (name: string, locale: Locale) => NAMES[placeKey(name)]?.[locale] ?? name
export const placeTagline = (text: string, locale: Locale) => TAGLINES[text.trim().toLowerCase()]?.[locale] ?? text

/** Advance widths of Instrument Sans SemiBold, in thousandths of an em. */
const WIDTHS: Record<string, number> = {
  A: 733, B: 644, C: 745, D: 755, E: 630, F: 594, G: 764, H: 725, I: 254, J: 417, K: 712, L: 589, M: 898,
  N: 725, O: 799, P: 667, Q: 806, R: 663, S: 637, T: 667, U: 703, V: 733, W: 1077, X: 702, Y: 700, Z: 625,
  a: 544, b: 621, c: 550, d: 621, e: 577, f: 376, g: 621, h: 612, i: 255, j: 260, k: 558, l: 260, m: 941,
  n: 612, o: 597, p: 621, q: 621, r: 390, s: 502, t: 413, u: 591, v: 541, w: 720, x: 584, y: 541, z: 501,
  ' ': 193, '-': 454, '’': 275,
}

/**
 * How wide a name sets, in em, and how far to condense it: a long name is narrowed so it can
 * stand as tall as a short one. Known before the page paints, so the name never jumps to fit.
 */
/** Measured widths of the Arabic city names in Cairo Bold, in ems - Arabic joins its letters, so a per-letter sum does not fit. */
const AR_WIDTHS: Record<string, number> = {
  'مراكش': 3.32,
  'الدار البيضاء': 5.223,
  'شفشاون': 4.138,
  'فاس': 2.25,
  'طنجة': 2.375,
  'الصويرة': 3.484,
  'أكادير': 2.533,
  'مرزوكة': 3.208,
  'ورزازات': 3.016,
  'الداخلة': 3.043,
  'تغازوت': 3.114,
  'الصحراء': 3.388,
  'زاكورة': 2.866,
  'الرباط': 2.448,
}

export function fitName(name: string, arabic: boolean): { em: number; stretch: number } {
  if (arabic) {
    const measured = AR_WIDTHS[name.trim()]
    if (measured) return { em: measured, stretch: 100 }
    return { em: Math.max(1.4, name.replace(/\s/g, '').length * 0.56), stretch: 100 }
  }
  // The name is drawn in capitals, and capitals are wider: measure what is drawn.
  const shown = name.toUpperCase()
  let units = 0
  for (const letter of shown) units += WIDTHS[letter] ?? WIDTHS[letter.normalize('NFD')[0]!] ?? 580
  const natural = units / 1000 - shown.length * 0.045
  const stretch = natural > 4.6 ? 78 : natural > 3.2 ? 86 : 100
  return { em: natural * (1 - (1 - stretch / 100) * 1.04), stretch }
}
