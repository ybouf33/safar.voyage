import type { Locale } from '@/components/landing/dictionary'

type Words = { title: string; both: string; live: string; offline: string; approx: string; pricesIn: string; pricesHint: string }
export const CURRENCY_WORDS: Record<Locale, Words> = {
  en: { title: 'Currency', both: 'Language and currency', live: 'Live rate', offline: 'Exchange rates are not available right now. Prices are in euros.', approx: 'Converted from euros at the live rate. The final amount can vary slightly.', pricesIn: 'Currency of your prices', pricesHint: 'Travellers see them in their own currency, at the live rate.' },
  fr: { title: 'Devise', both: 'Langue et devise', live: 'Taux en direct', offline: 'Les taux de change sont indisponibles pour le moment. Les prix sont en euros.', approx: 'Converti depuis l’euro au taux en direct. Le montant final peut légèrement varier.', pricesIn: 'Devise de vos prix', pricesHint: 'Les voyageurs les voient dans leur devise, au taux en direct.' },
  ar: { title: 'العملة', both: 'اللغة والعملة', live: 'سعر الصرف المباشر', offline: 'أسعار الصرف غير متوفرة حاليًا. الأسعار باليورو.', approx: 'محوّل من اليورو بسعر الصرف المباشر. قد يختلف المبلغ النهائي قليلًا.', pricesIn: 'عملة أسعارك', pricesHint: 'يراها المسافرون بعملتهم، بسعر الصرف المباشر.' },
  es: { title: 'Moneda', both: 'Idioma y moneda', live: 'Tipo de cambio en directo', offline: 'Los tipos de cambio no están disponibles ahora. Los precios están en euros.', approx: 'Convertido desde euros al tipo de cambio en directo. El importe final puede variar ligeramente.', pricesIn: 'Moneda de tus precios', pricesHint: 'Los viajeros los ven en su moneda, al tipo de cambio en directo.' },
}
/** "Moroccan dirham", in his language. */
export function currencyName(code: string, locale: Locale): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'currency' }).of(code) ?? code
  } catch {
    return code
  }
}
