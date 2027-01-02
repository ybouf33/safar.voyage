import { Baby, BedDouble, Building2, CarFront, ChefHat, CigaretteOff, Compass, CreditCard, DoorOpen, FileHeart, FileText, Globe2, HeartPulse, Home, IdCard, MoonStar, PartyPopper, PawPrint, Route, ShieldCheck, Ticket, Warehouse, type LucideIcon } from 'lucide-react'
import type { AMENITIES, BedKind, CAR_FEATURES, DocumentKind, EFFORTS, ExtraId, ExtraUnit, FUELS, FUEL_POLICIES, GEAR, GEARBOXES, HOUSE_RULES, Level, MEALS, NOT_FOR, ONBOARD, Outing, Papers, PartnerKind, PartnerModule, PICKUPS, ROADS, ROOM_FEATURES, SetupStep, Specialty, SPOKEN, STAFF } from '@safar/shared'

/** The names of every choice a partner has. English is the key; lib/module-words.ts has the other languages. */
type Of<T extends readonly string[]> = Record<T[number], string>

export const KIND: Record<PartnerKind, { label: string; hint: string; Icon: LucideIcon }> = {
  riad: { label: 'Riad', hint: 'Rooms around a patio', Icon: Home },
  hotel: { label: 'Hotel', hint: 'Rooms and suites', Icon: Building2 },
  villa: { label: 'Villa', hint: 'The whole house', Icon: BedDouble },
  driver: { label: 'Individual driver', hint: 'My car, priced by the kilometre', Icon: Route },
  rental: { label: 'Car rental agency', hint: 'Cars clients drive themselves', Icon: Warehouse },
  guide: { label: 'Independent guide', hint: 'I lead the outings myself', Icon: Compass },
  company: { label: 'Activity company', hint: 'A team and several outings', Icon: Ticket },
  chef: { label: 'Private chef', hint: 'I cook where travellers stay', Icon: ChefHat },
}

export const DOCUMENT: Record<DocumentKind, { label: string; Icon: LucideIcon }> = {
  passport: { label: 'Passport', Icon: Globe2 },
  id_card: { label: 'Identity card', Icon: IdCard },
  marriage_certificate: { label: 'Marriage certificate', Icon: FileHeart },
  driving_licence: { label: 'Driving licence', Icon: CarFront },
  international_licence: { label: 'International driving permit', Icon: FileText },
  credit_card: { label: 'Credit card in the driver’s name', Icon: CreditCard },
  medical_certificate: { label: 'Medical certificate', Icon: HeartPulse },
  travel_insurance: { label: 'Travel insurance', Icon: ShieldCheck },
}

export const RULE: Record<(typeof HOUSE_RULES)[number], { label: string; Icon: LucideIcon }> = {
  no_smoking: { label: 'No smoking inside', Icon: CigaretteOff },
  no_parties: { label: 'No parties', Icon: PartyPopper },
  no_pets: { label: 'No pets', Icon: PawPrint },
  quiet_hours: { label: 'Quiet from 10 pm to 8 am', Icon: MoonStar },
  no_visitors: { label: 'Registered guests only', Icon: DoorOpen },
  children_welcome: { label: 'Children welcome', Icon: Baby },
}

export const AMENITY: Of<typeof AMENITIES> = {
  wifi: 'Wi-Fi',
  breakfast: 'Breakfast included',
  pool: 'Pool',
  air_conditioning: 'Air conditioning',
  heating: 'Heating',
  parking: 'Parking',
  hammam: 'Hammam',
  terrace: 'Terrace',
  kitchen: 'Kitchen',
  restaurant: 'Restaurant',
  washing_machine: 'Washing machine',
  step_free: 'Step-free access',
  garden: 'Garden',
  barbecue: 'Barbecue',
  fireplace: 'Fireplace',
  tv: 'TV',
  spa: 'Spa',
  gym: 'Gym',
  lift: 'Lift',
  sea_view: 'Sea view',
}

export const LANGUAGE: Of<typeof SPOKEN> = { ar: 'Arabic', fr: 'French', en: 'English', es: 'Spanish', de: 'German', it: 'Italian' }
export const GEARBOX: Of<typeof GEARBOXES> = { manual: 'Manual', automatic: 'Automatic' }
export const FUEL: Of<typeof FUELS> = { diesel: 'Diesel', petrol: 'Petrol', hybrid: 'Hybrid', electric: 'Electric' }
export const FUEL_POLICY: Of<typeof FUEL_POLICIES> = { full_full: 'Full to full', same_level: 'Same level as at departure' }
export const PICKUP: Of<typeof PICKUPS> = { agency: 'At the agency', airport: 'At the airport', stay: 'At the traveller’s stay' }
export const LEVEL: Record<Level, string> = { essential: 'Essential', comfort: 'Comfort', vip: 'VIP' }

/* ---------- What a business is exactly ---------- */

export const SPECIALTY: Record<Specialty, { label: string; hint: string }> = {
  traditional_riad: { label: 'Traditional riad', hint: 'Rooms around a patio' },
  guest_house: { label: 'Guest house', hint: 'A few rooms, hosts on site' },
  kasbah: { label: 'Kasbah', hint: 'Earthen walls, southern style' },
  classic_hotel: { label: 'Hotel', hint: 'Rooms and suites' },
  residence: { label: 'Serviced residence', hint: 'Apartments with hotel services' },
  hostel: { label: 'Hostel', hint: 'Beds and shared rooms' },
  desert_camp: { label: 'Desert camp', hint: 'Nights in a tent' },
  whole_villa: { label: 'Villa', hint: 'The whole house' },
  apartment: { label: 'Apartment', hint: 'A flat in a building' },
  country_house: { label: 'Country house', hint: 'A house outside the city' },
  tourist_car: { label: 'Tourist car', hint: 'Up to 9 seats' },
  grand_taxi: { label: 'Grand taxi', hint: 'From city to city' },
  off_road: { label: '4x4', hint: 'Mountains and desert' },
  minibus: { label: 'Minibus', hint: '10 to 25 seats' },
  coach: { label: 'Coach', hint: '26 to 50 seats' },
  city_car: { label: 'City car', hint: 'Small and light' },
  suv: { label: 'SUV or 4x4', hint: 'For rough roads' },
  luxury: { label: 'Luxury car', hint: 'High-end models' },
  van: { label: 'Van', hint: '7 seats or more' },
  motorbike: { label: 'Scooter or motorbike', hint: 'Two wheels' },
  camper: { label: 'Camper van', hint: 'Drive and sleep' },
  city_guide: { label: 'Cities and tours', hint: 'Medinas, monuments, circuits' },
  nature_guide: { label: 'Mountains and nature', hint: 'Treks and natural areas' },
  city_walk: { label: 'City walk', hint: 'Medina and monuments' },
  day_trip: { label: 'Day trip', hint: 'Out and back in a day' },
  quad: { label: 'Quad and buggy', hint: 'Palm groves and dunes' },
  camel: { label: 'Camel or horse ride', hint: 'At walking pace' },
  balloon: { label: 'Hot-air balloon', hint: 'At sunrise' },
  hammam: { label: 'Hammam and spa', hint: 'Baths and care' },
  cooking: { label: 'Cooking class', hint: 'Cook and taste' },
  water: { label: 'Surf, kite and boat', hint: 'On the water' },
  trek: { label: 'Trekking', hint: 'Atlas and valleys' },
  bike: { label: 'Mountain bike', hint: 'Tracks and passes' },
  desert: { label: 'Desert dinner or night', hint: 'Under the stars' },
  workshop: { label: 'Craft workshop', hint: 'Pottery, zellige, leather' },
  private_chef: { label: 'Private chef', hint: 'Dinner cooked at the stay' },
  moroccan: { label: 'Moroccan cuisine', hint: 'Tagine, couscous, pastilla' },
  mediterranean: { label: 'Mediterranean cuisine', hint: 'Olive oil, herbs, vegetables' },
  french_cuisine: { label: 'French cuisine', hint: 'Classic and bistro dishes' },
  seafood: { label: 'Fish and seafood', hint: 'From the market of the day' },
  barbecue_grill: { label: 'Barbecue and mechoui', hint: 'Cooked over the fire' },
  plant_based: { label: 'Vegetarian and vegan', hint: 'Without meat or fish' },
  pastry: { label: 'Pastry and desserts', hint: 'Moroccan and French' },
}
/** How the number of his licence is called in each business. */
export const LICENCE: Record<PartnerKind, string> = {
  riad: 'Operating licence number',
  hotel: 'Operating licence number',
  villa: 'Operating licence number',
  driver: 'Transport approval number',
  rental: 'Agency licence number',
  guide: 'Guide card number',
  company: 'Licence number',
  chef: 'Professional card number',
}
export const PAPER: Record<keyof Papers, string> = {
  licenceUntil: 'Valid until',
  register: 'Trade register number (RC)',
  taxId: 'Company number (ICE)',
  vehiclePermit: 'Permit of the vehicle',
  inspectedUntil: 'Technical inspection valid until',
  insurer: 'Insurance company',
  policy: 'Policy number',
  insuredUntil: 'Insured until',
}

export const BED: Record<BedKind, string> = { double: 'Double beds', single: 'Single beds', sofa: 'Sofa beds', bunk: 'Bunk beds' }
export const STAFFED: Of<typeof STAFF> = { housekeeper: 'Housekeeper', cook: 'Cook', concierge: 'Concierge', guard: 'Guard', reception_24h: 'Reception day and night' }
export const ROOM_FEATURE: Of<typeof ROOM_FEATURES> = {
  private_bathroom: 'Private bathroom',
  air_conditioning: 'Air conditioning',
  heating: 'Heating',
  balcony: 'Balcony or terrace',
  patio_view: 'View of the patio',
  tv: 'TV',
  safe: 'Safe',
  minibar: 'Minibar',
  kettle: 'Tea and coffee',
  desk: 'Desk',
}
export const ABOARD: Of<typeof ONBOARD> = {
  wifi: 'Wi-Fi on board',
  water: 'Bottled water',
  charger: 'Phone charger',
  child_seat: 'Child seat',
  screen: 'Screen',
  microphone: 'Microphone',
  fridge: 'Fridge',
  wheelchair: 'Wheelchair access',
}
export const ROAD: Of<typeof ROADS> = { airport: 'Airport transfers', city: 'Inside the city', between_cities: 'Between cities', mountains: 'Mountains', desert: 'Desert' }
export const CAR_FEATURE: Of<typeof CAR_FEATURES> = {
  gps: 'GPS',
  bluetooth: 'Bluetooth',
  camera: 'Reversing camera',
  cruise: 'Cruise control',
  four_wheel: 'Four-wheel drive',
  sunroof: 'Sunroof',
  roof_rack: 'Roof rack',
  helmets: 'Helmets',
}

export const EFFORT: Of<typeof EFFORTS> = { easy: 'Easy', moderate: 'Moderate', hard: 'Hard' }
export const GEAR_NAME: Of<typeof GEAR> = {
  helmet: 'Helmet',
  goggles: 'Goggles',
  gloves: 'Gloves',
  life_jacket: 'Life jacket',
  wetsuit: 'Wetsuit',
  board: 'Board',
  poles: 'Walking poles',
  tent: 'Tent and bedding',
  apron: 'Apron',
  towel: 'Towel and robe',
  materials: 'Ingredients and materials',
}
export const MEAL: Of<typeof MEALS> = { tea: 'Mint tea', breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner' }
export const NOT_FOR_NAME: Of<typeof NOT_FOR> = { pregnancy: 'Pregnant women', back: 'Back problems', heart: 'Heart problems', small_children: 'Small children', reduced_mobility: 'Reduced mobility' }
type Numbered = 'distanceKm' | 'ascentM' | 'driverAge' | 'maxKg' | 'minHeightCm'
export const OUTING_NUMBER: Record<Numbered, { label: string; unit?: string; max: number }> = {
  distanceKm: { label: 'Distance', unit: 'km', max: 2000 },
  ascentM: { label: 'Climb', unit: 'm', max: 9000 },
  driverAge: { label: 'Minimum age to drive', max: 99 },
  maxKg: { label: 'Highest weight', unit: 'kg', max: 300 },
  minHeightCm: { label: 'Minimum height', unit: 'cm', max: 250 },
}
export const OUTING_YES: Record<Exclude<{ [K in keyof Outing]-?: NonNullable<Outing[K]> extends boolean ? K : never }[keyof Outing], undefined>, string> = {
  licence: 'A driving licence is needed to drive',
  swim: 'Participants must know how to swim',
  separate: 'Women and men have separate hours or rooms',
  market: 'Starts at the market',
  vegetarian: 'Vegetarian menu possible',
  keep: 'You take home what you make',
  tickets: 'Entrance tickets included',
  overnight: 'Includes a night on the way',
  beginners: 'Good for beginners',
  groceries: 'Ingredients included',
  cleanup: 'Kitchen left clean',
}

/* ---------- Services with a price ---------- */

export const EXTRA: Record<ExtraId, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  private_cook: 'Private cook',
  airport_transfer: 'Airport transfer',
  hammam: 'Hammam',
  massage: 'Massage',
  laundry: 'Laundry',
  extra_bed: 'Extra bed',
  baby_cot: 'Baby cot',
  parking: 'Parking',
  pool_heating: 'Pool heating',
  late_check_out: 'Late check-out',
  child_seat: 'Child seat',
  name_sign: 'Welcome with a name sign',
  extra_stop: 'Extra stop',
  extra_luggage: 'Extra luggage',
  driver_night: 'Night of the driver away from home',
  second_driver: 'Second driver',
  full_insurance: 'Full insurance',
  gps: 'GPS',
  wifi_router: 'Wi-Fi router',
  roof_rack: 'Roof rack',
  one_way: 'Return in another city',
  night_pickup: 'Pick-up at night',
  hotel_pickup: 'Pick-up at the hotel',
  private_group: 'Private group',
  photos: 'Photos and videos',
  equipment: 'Equipment',
  travel_insurance: 'Travel insurance',
}
export const extraName = (extra: { id: string; name?: string }) => extra.name || EXTRA[extra.id as ExtraId] || extra.id
export const PER: Record<ExtraUnit, string> = { person: 'per person', night: 'per night', day: 'per day', once: 'once' }

/* ---------- The first sign-in ---------- */

type Step = { title: string; body: string }
const OFFERED: Record<PartnerModule, Step> = {
  stay: { title: 'Your rooms', body: 'One card for each kind of room, with its beds, photos and price for the night.' },
  driver: { title: 'Your rides', body: '' },
  rental: { title: 'Your cars', body: 'Every car clients can rent, with its photos and price for the day.' },
  activity: { title: 'Your activities', body: 'Each outing with its hours, its group, what is included and its price.' },
}
const STEP: Record<Exclude<SetupStep, 'offers' | 'photos' | 'home'>, Step> = {
  place: { title: 'Where you are', body: 'Travellers see it on the map of their trip.' },
  price: { title: 'Price of the night', body: 'For the whole house. You can change single nights later.' },
  vehicle: { title: 'Your vehicle', body: 'What travellers sit in, and the roads you take.' },
  tariff: { title: 'Your tariff', body: 'The price of every road is counted from these numbers.' },
  team: { title: 'What you do', body: 'Your specialities and who leads the outings.' },
  extras: { title: 'Services and prices', body: 'What travellers can ask for on top. 0 means it is included.' },
  rules: { title: 'Conditions', body: 'Travellers read them before they book.' },
  papers: { title: 'Your papers', body: 'Only you and the Safar team see them. Fill in the ones you have.' },
}
const PHOTOS: Record<PartnerModule, string> = {
  stay: 'Bedrooms, salons, bathrooms, kitchen and outside. The first photo is the cover.',
  driver: 'The vehicle outside and inside. The first photo is the cover.',
  rental: 'Your agency and your fleet. Each car gets its own photos later.',
  activity: 'Your outings, your team and your equipment. The first photo is the cover.',
}
export function stepWords(step: SetupStep, module: PartnerModule, kind: PartnerKind): Step {
  if (kind === 'chef') {
    if (step === 'photos') return { title: 'Your photos', body: 'Your dishes, your tables and you at work. The first photo is the cover.' }
    if (step === 'team') return { title: 'What you cook', body: 'Your cuisines and your experience.' }
    if (step === 'offers') return { title: 'Your menus', body: 'Each menu with its dishes, its group, what is included and its price.' }
  }
  if (step === 'offers') return OFFERED[module]
  if (step === 'photos') return { title: 'Your photos', body: PHOTOS[module] }
  if (step === 'home') return { title: kind === 'villa' ? 'The house' : 'The place', body: kind === 'villa' ? 'Bedrooms, salons, beds and everything guests find.' : 'What your guests find outside their room.' }
  return STEP[step]
}
