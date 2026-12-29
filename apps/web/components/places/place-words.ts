/** What a place of the map is, in the reader's language: English, French, Spanish, Arabic. */
const WORDS: Record<string, [string, string, string, string]> = {
  bank: ['Bank or exchange', 'Banque ou change', 'Banco o cambio', 'بنك أو صرافة'],
  market: ['Food shop or market', 'Épicerie ou marché', 'Tienda de alimentación o mercado', 'بقالة أو سوق'],
  shop: ['Shop', 'Boutique', 'Tienda', 'متجر'],
  food: ['Restaurant', 'Restaurant', 'Restaurante', 'مطعم'],
  cafe: ['Café or bar', 'Café ou bar', 'Café o bar', 'مقهى'],
  health: ['Health', 'Santé', 'Salud', 'صحة'],
  station: ['Station', 'Gare', 'Estación', 'محطة'],
  bus: ['Bus or taxi stop', 'Arrêt de bus ou de taxi', 'Parada de autobús o taxi', 'موقف حافلات أو سيارات أجرة'],
  fuel: ['Fuel station', 'Station-service', 'Gasolinera', 'محطة وقود'],
  car: ['Cars and parking', 'Automobile et parking', 'Coches y aparcamiento', 'سيارات ومواقف'],
  hotel: ['Place to stay', 'Hébergement', 'Alojamiento', 'مكان إقامة'],
  mosque: ['Place of worship', 'Lieu de culte', 'Lugar de culto', 'مكان عبادة'],
  school: ['School or library', 'École ou bibliothèque', 'Escuela o biblioteca', 'مدرسة أو مكتبة'],
  sight: ['Place to visit', 'Lieu à visiter', 'Lugar para visitar', 'مكان للزيارة'],
  park: ['Park or garden', 'Parc ou jardin', 'Parque o jardín', 'حديقة'],
  civic: ['Public service', 'Service public', 'Servicio público', 'مرفق عمومي'],
  other: ['Place', 'Lieu', 'Lugar', 'مكان'],
  // Told apart, because in a hurry it matters which one it is.
  pharmacy: ['Pharmacy', 'Pharmacie', 'Farmacia', 'صيدلية'],
  hospital: ['Hospital', 'Hôpital', 'Hospital', 'مستشفى'],
  police: ['Police', 'Police', 'Policía', 'الشرطة'],
}

export const placeWord = (group: string, locale: string) => (WORDS[group] ?? WORDS.other!)[Math.max(0, ['en', 'fr', 'es', 'ar'].indexOf(locale))]!

const PHOTOS = { en: ['Photos', 'Photos on Google Maps'], fr: ['Photos', 'Photos sur Google Maps'], es: ['Fotos', 'Fotos en Google Maps'], ar: ['الصور', 'الصور على خرائط Google'] }
/** [on the card, on the page] */
export const photosWord = (locale: string) => PHOTOS[locale as keyof typeof PHOTOS] ?? PHOTOS.en
/** The place by its name, on Google's own map: what visitors photographed is shown there. */
export const googlePlace = ({ name, lat, lon }: { name: string; lat: number; lon: number }) => `https://www.google.com/maps/search/${encodeURIComponent(name)}/@${lat},${lon},18z`
