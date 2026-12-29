import type { Locale } from '../dictionary'
import { useLanguage } from '../language'

/**
 * Lines written for the scroll scenes of the landing page. Longer copy (prices, questions,
 * partner form, footer) stays in dictionary.ts, so it is worded once for the whole site.
 */
export type HomeCopy = {
  nav: { close: string; skip: string; pricing: string; faq: string }
  hero: { start: string; how: string; next: string; prev: string; pause: string; play: string; soon: string; show: string; login: string; traveller: string; partner: string }
  story: {
    steps: { title: string; body: string }[]
    phone: string
    request: { title: string; rows: { label: string; value: string }[]; action: string }
    plan: { title: string; meta: string; items: { title: string; meta: string }[]; partners: string; fee: string; total: string }
    chat: { partner: string; online: string; intro: string; rows: [string, string][]; ask: string; yes: string; no: string; thanks: string; live: string; today: string; one: string; votes: string }
    done: { title: string; body: string; count: string }
    waiting: string
    confirmed: string
    sample: string
    pause: string
    play: string
  }
  pricing: { drag: string; partners: string; fee: string; total: string }
  journey: { title: string; body: string; live: string; soon: string; cta: string; services: string; route: string }
  activities: { title: string; body: string; prev: string; next: string; plan: string; demo: string; all: string; filter: string; credits: string; per: Record<'night' | 'person' | 'group' | 'day' | 'trip', string>; empty: string }
  why: { proposed: string; confirmed: string; services: string; name: string; phone: string }
  partners: { title: string; register: string; country: string; noCountry: string }
  close: { title: string; body: string; nights: string; people: string; less: string; more: string; line: string }
}

const en: HomeCopy = {
  nav: { close: 'Close the menu', skip: 'Skip to content', pricing: 'Pricing', faq: 'Questions' },
  hero: {
    start: 'Start a trip',
    how: 'See how it works',
    next: 'Next destination',
    prev: 'Previous destination',
    pause: 'Pause the slideshow',
    play: 'Play the slideshow',
    soon: 'Soon',
    show: 'Show {city}',
    login: 'Log in',
    traveller: 'Traveller',
    partner: 'Partner',
  },
  story: {
    steps: [
      { title: 'Tell us the trip.', body: 'City, dates, travellers, what you like and your budget. It takes a minute and needs no account.' },
      { title: 'See every line.', body: 'A day-by-day plan with each partner’s own price, with nothing added on top.' },
      { title: 'Partners answer.', body: 'Each line goes to its partner on WhatsApp. They confirm or decline with one tap.' },
      { title: 'Confirmed, line by line.', body: 'You watch every answer arrive. If someone declines, we propose a replacement.' },
    ],
    phone: 'Sample trip shown on a phone',
    request: {
      title: 'Your trip',
      rows: [
        { label: 'City', value: 'Marrakech' },
        { label: 'Dates', value: '10 – 13 March' },
        { label: 'Travellers', value: '2 travellers' },
        { label: 'Interests', value: 'Culture, nature' },
        { label: 'Budget', value: '€900' },
      ],
      action: 'Build my plan',
    },
    plan: {
      title: 'Marrakech',
      meta: '10 – 13 March · 2 travellers',
      items: [
        { title: 'Airport transfer', meta: 'Day 1' },
        { title: 'Riad double room', meta: '3 nights' },
        { title: 'Medina walk', meta: 'Day 2' },
        { title: 'Atlas day trip', meta: 'Day 2' },
        { title: 'Driver for the day', meta: 'Day 2' },
      ],
      partners: 'Partner prices',
      fee: 'Safar fee',
      total: 'Total',
    },
    chat: {
      partner: 'Riad partner',
      online: 'Safar on WhatsApp',
      intro: 'New booking request',
      rows: [
        ['Service', 'Riad double room'],
        ['Dates', '10 – 13 March, 3 nights'],
        ['Travellers', '2'],
        ['Your price', '€225'],
      ],
      ask: 'Do you confirm this booking?',
      yes: 'Confirm',
      no: 'Decline',
      thanks: 'Thank you. The traveller sees your answer now.',
      live: 'online',
      today: 'Today',
      one: 'Select one',
      votes: 'View votes',
    },
    done: { title: 'Trip confirmed', body: 'All 5 partners said yes.', count: '{n} of 5 confirmed' },
    waiting: 'Waiting',
    confirmed: 'Confirmed',
    sample: 'Sample trip from the demo catalogue',
    pause: 'Pause the demo',
    play: 'Play the demo',
  },
  pricing: { drag: 'Try your own amount', partners: 'Partner prices', fee: 'Safar fee', total: 'You pay' },
  journey: {
    title: 'A city opens when its partners can say yes.',
    body: '{live} is open today. The others are on the way.',
    live: 'Open now',
    soon: 'Coming soon',
    cta: 'Plan a trip to {city}',
    services: '{n} partner services',
    route: 'Map of Morocco with the Safar destinations',
  },
  activities: {
    title: 'Pick a day. Or three.',
    body: 'From the {city} catalogue, at the partner’s own price.',
    prev: 'Earlier activities',
    next: 'More activities',
    plan: 'Plan a trip around it',
    demo: 'Demo catalogue',
    all: 'All',
    filter: 'Filter by theme',
    credits: 'Photo credits',
    per: { night: 'per night', person: 'per person', group: 'per group', day: 'per day', trip: 'per trip' },
    empty: 'Activities are being added city by city.',
  },
  why: { proposed: 'Proposed', confirmed: 'Confirmed', services: 'services in the catalogue', name: 'Your name', phone: 'WhatsApp number' },
  partners: { title: 'You host. We send the requests.', register: 'Create a partner account', country: 'Search a country or code', noCountry: 'No country found' },
  close: {
    title: 'Where to first?',
    body: 'Choose the length and the travellers. The rest takes a minute.',
    nights: 'Nights',
    people: 'Travellers',
    less: 'One less',
    more: 'One more',
    line: 'Morocco, confirmed line by line.',
  },
}

const fr: HomeCopy = {
  nav: { close: 'Fermer le menu', skip: 'Aller au contenu', pricing: 'Tarifs', faq: 'Questions' },
  hero: {
    start: 'Commencer un voyage',
    how: 'Voir comment ça marche',
    next: 'Destination suivante',
    prev: 'Destination précédente',
    pause: 'Mettre le diaporama en pause',
    play: 'Lancer le diaporama',
    soon: 'Bientôt',
    show: 'Afficher {city}',
    login: 'Se connecter',
    traveller: 'Voyageur',
    partner: 'Partenaire',
  },
  story: {
    steps: [
      { title: 'Racontez votre voyage.', body: 'Ville, dates, voyageurs, envies et budget. Une minute suffit, sans créer de compte.' },
      { title: 'Voyez chaque ligne.', body: 'Un programme jour par jour, au prix de chaque partenaire, sans rien ajouté par-dessus.' },
      { title: 'Les partenaires répondent.', body: 'Chaque ligne part à son partenaire sur WhatsApp. Il confirme ou refuse d’un geste.' },
      { title: 'Confirmé, ligne par ligne.', body: 'Vous voyez arriver chaque réponse. En cas de refus, nous proposons un remplacement.' },
    ],
    phone: 'Exemple de voyage sur un téléphone',
    request: {
      title: 'Votre voyage',
      rows: [
        { label: 'Ville', value: 'Marrakech' },
        { label: 'Dates', value: '10 – 13 mars' },
        { label: 'Voyageurs', value: '2 voyageurs' },
        { label: 'Envies', value: 'Culture, nature' },
        { label: 'Budget', value: '900 €' },
      ],
      action: 'Créer mon programme',
    },
    plan: {
      title: 'Marrakech',
      meta: '10 – 13 mars · 2 voyageurs',
      items: [
        { title: 'Transfert aéroport', meta: 'Jour 1' },
        { title: 'Chambre en riad', meta: '3 nuits' },
        { title: 'Visite de la médina', meta: 'Jour 2' },
        { title: 'Journée dans l’Atlas', meta: 'Jour 2' },
        { title: 'Chauffeur à la journée', meta: 'Jour 2' },
      ],
      partners: 'Prix partenaires',
      fee: 'Frais Safar',
      total: 'Total',
    },
    chat: {
      partner: 'Partenaire riad',
      online: 'Safar sur WhatsApp',
      intro: 'Nouvelle demande',
      rows: [
        ['Service', 'Chambre double en riad'],
        ['Dates', '10 – 13 mars, 3 nuits'],
        ['Voyageurs', '2'],
        ['Votre prix', '225 €'],
      ],
      ask: 'Confirmez-vous cette réservation ?',
      yes: 'Confirmer',
      no: 'Refuser',
      thanks: 'Merci. Le voyageur voit votre réponse.',
      live: 'en ligne',
      today: 'Aujourd’hui',
      one: 'Sélectionnez une option',
      votes: 'Voir les votes',
    },
    done: { title: 'Voyage confirmé', body: 'Les 5 partenaires ont dit oui.', count: '{n} sur 5 confirmés' },
    waiting: 'En attente',
    confirmed: 'Confirmé',
    sample: 'Exemple tiré du catalogue de démonstration',
    pause: 'Mettre la démo en pause',
    play: 'Lancer la démo',
  },
  pricing: { drag: 'Essayez votre montant', partners: 'Prix partenaires', fee: 'Frais Safar', total: 'Vous payez' },
  journey: {
    title: 'Une ville ouvre quand ses partenaires peuvent dire oui.',
    body: '{live} est ouverte aujourd’hui. Les autres arrivent.',
    live: 'Ouverte',
    soon: 'Bientôt',
    cta: 'Préparer un voyage à {city}',
    services: '{n} services partenaires',
    route: 'Carte du Maroc avec les destinations Safar',
  },
  activities: {
    title: 'Choisissez une journée. Ou trois.',
    body: 'Dans le catalogue de {city}, au prix du partenaire.',
    prev: 'Activités précédentes',
    next: 'Activités suivantes',
    plan: 'Construire un voyage autour',
    demo: 'Catalogue de démonstration',
    all: 'Tout',
    filter: 'Filtrer par thème',
    credits: 'Crédits photo',
    per: { night: 'par nuit', person: 'par personne', group: 'par groupe', day: 'par jour', trip: 'par trajet' },
    empty: 'Les activités arrivent ville par ville.',
  },
  why: { proposed: 'Proposé', confirmed: 'Confirmé', services: 'services au catalogue', name: 'Votre nom', phone: 'Numéro WhatsApp' },
  partners: { title: 'Vous accueillez. Nous envoyons les demandes.', register: 'Créer un compte partenaire', country: 'Rechercher un pays ou un indicatif', noCountry: 'Aucun pays trouvé' },
  close: {
    title: 'Par où commencer ?',
    body: 'Choisissez la durée et les voyageurs. Le reste prend une minute.',
    nights: 'Nuits',
    people: 'Voyageurs',
    less: 'Un de moins',
    more: 'Un de plus',
    line: 'Le Maroc, confirmé ligne par ligne.',
  },
}

const es: HomeCopy = {
  nav: { close: 'Cerrar el menú', skip: 'Ir al contenido', pricing: 'Precios', faq: 'Preguntas' },
  hero: {
    start: 'Empezar un viaje',
    how: 'Ver cómo funciona',
    next: 'Siguiente destino',
    prev: 'Destino anterior',
    pause: 'Pausar la presentación',
    play: 'Reproducir la presentación',
    soon: 'Pronto',
    show: 'Ver {city}',
    login: 'Iniciar sesión',
    traveller: 'Viajero',
    partner: 'Socio',
  },
  story: {
    steps: [
      { title: 'Cuéntanos el viaje.', body: 'Ciudad, fechas, viajeros, gustos y presupuesto. Se tarda un minuto y no hace falta cuenta.' },
      { title: 'Mira cada línea.', body: 'Un plan día a día con el precio de cada socio, sin nada añadido encima.' },
      { title: 'Los socios responden.', body: 'Cada línea llega a su socio por WhatsApp. Confirma o rechaza con un toque.' },
      { title: 'Confirmado, línea a línea.', body: 'Ves llegar cada respuesta. Si alguien rechaza, te proponemos un sustituto.' },
    ],
    phone: 'Ejemplo de viaje en un teléfono',
    request: {
      title: 'Tu viaje',
      rows: [
        { label: 'Ciudad', value: 'Marrakech' },
        { label: 'Fechas', value: '10 – 13 de marzo' },
        { label: 'Viajeros', value: '2 viajeros' },
        { label: 'Gustos', value: 'Cultura, naturaleza' },
        { label: 'Presupuesto', value: '900 €' },
      ],
      action: 'Crear mi plan',
    },
    plan: {
      title: 'Marrakech',
      meta: '10 – 13 de marzo · 2 viajeros',
      items: [
        { title: 'Traslado aeropuerto', meta: 'Día 1' },
        { title: 'Habitación en riad', meta: '3 noches' },
        { title: 'Paseo por la medina', meta: 'Día 2' },
        { title: 'Excursión al Atlas', meta: 'Día 2' },
        { title: 'Chófer para el día', meta: 'Día 2' },
      ],
      partners: 'Precios de socios',
      fee: 'Comisión Safar',
      total: 'Total',
    },
    chat: {
      partner: 'Socio del riad',
      online: 'Safar en WhatsApp',
      intro: 'Nueva solicitud',
      rows: [
        ['Servicio', 'Habitación doble en riad'],
        ['Fechas', '10 – 13 de marzo, 3 noches'],
        ['Viajeros', '2'],
        ['Tu precio', '225 €'],
      ],
      ask: '¿Confirmas esta reserva?',
      yes: 'Confirmar',
      no: 'Rechazar',
      thanks: 'Gracias. El viajero ya ve tu respuesta.',
      live: 'en línea',
      today: 'Hoy',
      one: 'Selecciona una opción',
      votes: 'Ver votos',
    },
    done: { title: 'Viaje confirmado', body: 'Los 5 socios han dicho que sí.', count: '{n} de 5 confirmados' },
    waiting: 'En espera',
    confirmed: 'Confirmado',
    sample: 'Ejemplo del catálogo de demostración',
    pause: 'Pausar la demo',
    play: 'Reproducir la demo',
  },
  pricing: { drag: 'Prueba con tu importe', partners: 'Precios de socios', fee: 'Comisión Safar', total: 'Pagas' },
  journey: {
    title: 'Una ciudad abre cuando sus socios pueden decir que sí.',
    body: '{live} está abierta hoy. Las demás vienen en camino.',
    live: 'Abierta',
    soon: 'Próximamente',
    cta: 'Planear un viaje a {city}',
    services: '{n} servicios de socios',
    route: 'Mapa de Marruecos con los destinos de Safar',
  },
  activities: {
    title: 'Elige un día. O tres.',
    body: 'Del catálogo de {city}, al precio del propio socio.',
    prev: 'Actividades anteriores',
    next: 'Más actividades',
    plan: 'Planear un viaje con esto',
    demo: 'Catálogo de demostración',
    all: 'Todo',
    filter: 'Filtrar por tema',
    credits: 'Créditos de las fotos',
    per: { night: 'por noche', person: 'por persona', group: 'por grupo', day: 'por día', trip: 'por trayecto' },
    empty: 'Las actividades llegan ciudad a ciudad.',
  },
  why: { proposed: 'Propuesto', confirmed: 'Confirmado', services: 'servicios en el catálogo', name: 'Tu nombre', phone: 'Número de WhatsApp' },
  partners: { title: 'Tú recibes. Nosotros enviamos las solicitudes.', register: 'Crear una cuenta de socio', country: 'Buscar un país o prefijo', noCountry: 'No se encontró ningún país' },
  close: {
    title: '¿Por dónde empezamos?',
    body: 'Elige la duración y los viajeros. El resto se hace en un minuto.',
    nights: 'Noches',
    people: 'Viajeros',
    less: 'Uno menos',
    more: 'Uno más',
    line: 'Marruecos, confirmado línea a línea.',
  },
}

const ar: HomeCopy = {
  nav: { close: 'إغلاق القائمة', skip: 'الانتقال إلى المحتوى', pricing: 'الأسعار', faq: 'أسئلة' },
  hero: {
    start: 'ابدأ رحلتك',
    how: 'كيف يعمل سفر',
    next: 'الوجهة التالية',
    prev: 'الوجهة السابقة',
    pause: 'إيقاف العرض مؤقتاً',
    play: 'تشغيل العرض',
    soon: 'قريباً',
    show: 'عرض {city}',
    login: 'تسجيل الدخول',
    traveller: 'مسافر',
    partner: 'شريك',
  },
  story: {
    steps: [
      { title: 'أخبرنا برحلتك.', body: 'المدينة والتواريخ وعدد المسافرين وما تحبه وميزانيتك. دقيقة واحدة تكفي، ومن دون حساب.' },
      { title: 'اطّلع على كل بند.', body: 'برنامج يوماً بيوم بسعر كل شريك، ولا نضيف أي رسوم فوقه.' },
      { title: 'الشركاء يجيبون.', body: 'يصل كل بند إلى شريكه عبر واتساب، فيؤكد أو يعتذر بلمسة واحدة.' },
      { title: 'مؤكدة، بنداً ببند.', body: 'تتابع كل رد لحظة وصوله. وإن اعتذر شريك، نقترح عليك بديلاً.' },
    ],
    phone: 'مثال لرحلة على الهاتف',
    request: {
      title: 'رحلتك',
      rows: [
        { label: 'المدينة', value: 'مراكش' },
        { label: 'التواريخ', value: '10 – 13 مارس' },
        { label: 'المسافرون', value: 'مسافران' },
        { label: 'الاهتمامات', value: 'ثقافة، طبيعة' },
        { label: 'الميزانية', value: '900 €' },
      ],
      action: 'أنشئ برنامجي',
    },
    plan: {
      title: 'مراكش',
      meta: '10 – 13 مارس · مسافران',
      items: [
        { title: 'نقل من المطار', meta: 'اليوم 1' },
        { title: 'غرفة مزدوجة في رياض', meta: '3 ليالٍ' },
        { title: 'جولة في المدينة', meta: 'اليوم 2' },
        { title: 'رحلة إلى جبال الأطلس', meta: 'اليوم 2' },
        { title: 'سائق ليوم كامل', meta: 'اليوم 2' },
      ],
      partners: 'أسعار الشركاء',
      fee: 'رسوم سفر',
      total: 'المجموع',
    },
    chat: {
      partner: 'شريك الرياض',
      online: 'سفر على واتساب',
      intro: 'طلب حجز جديد',
      rows: [
        ['الخدمة', 'غرفة مزدوجة في رياض'],
        ['التواريخ', '10 – 13 مارس، 3 ليالٍ'],
        ['المسافرون', '2'],
        ['سعرك', '225 €'],
      ],
      ask: 'هل تؤكد هذا الحجز؟',
      yes: 'تأكيد',
      no: 'اعتذار',
      thanks: 'شكراً. المسافر يرى ردّك الآن.',
      live: 'متصل الآن',
      today: 'اليوم',
      one: 'اختر خياراً واحداً',
      votes: 'عرض الأصوات',
    },
    done: { title: 'رحلتك مؤكدة', body: 'وافق الشركاء الخمسة.', count: '{n} من 5 مؤكدة' },
    waiting: 'بانتظار الرد',
    confirmed: 'مؤكد',
    sample: 'مثال من الكتالوج التجريبي',
    pause: 'إيقاف العرض مؤقتًا',
    play: 'تشغيل العرض',
  },
  pricing: { drag: 'جرّب المبلغ الذي يناسبك', partners: 'أسعار الشركاء', fee: 'رسوم سفر', total: 'ما تدفعه' },
  journey: {
    title: 'نفتح المدينة حين يستطيع شركاؤها أن يقولوا نعم.',
    body: '{live} متاحة اليوم، والبقية في الطريق.',
    live: 'متاحة الآن',
    soon: 'قريباً',
    cta: 'خطّط لرحلة إلى {city}',
    services: '{n} خدمة من الشركاء',
    route: 'خريطة المغرب مع وجهات سفر',
  },
  activities: {
    title: 'اختر يوماً. أو ثلاثة.',
    body: 'من كتالوج {city}، بالسعر الذي يحدده الشريك.',
    prev: 'الأنشطة السابقة',
    next: 'المزيد من الأنشطة',
    plan: 'خطّط رحلة حولها',
    demo: 'كتالوج تجريبي',
    all: 'الكل',
    filter: 'تصفية حسب الموضوع',
    credits: 'مصادر الصور',
    per: { night: 'لليلة', person: 'للشخص', group: 'للمجموعة', day: 'لليوم', trip: 'للرحلة' },
    empty: 'نضيف الأنشطة مدينة بعد مدينة.',
  },
  why: { proposed: 'مقترح', confirmed: 'مؤكد', services: 'خدمة في الكتالوج', name: 'اسمك', phone: 'رقم واتساب' },
  partners: { title: 'أنت تستضيف، ونحن نرسل الطلبات.', register: 'إنشاء حساب شريك', country: 'ابحث عن بلد أو رمز', noCountry: 'لا توجد نتائج' },
  close: {
    title: 'من أين نبدأ؟',
    body: 'اختر المدة وعدد المسافرين. والباقي لا يستغرق سوى دقيقة.',
    nights: 'الليالي',
    people: 'المسافرون',
    less: 'أقل بواحد',
    more: 'أكثر بواحد',
    line: 'المغرب، مؤكد بنداً ببند.',
  },
}

const COPY: Record<Locale, HomeCopy> = { en, fr, es, ar }

export function useCopy(): HomeCopy {
  return COPY[useLanguage().locale]
}
