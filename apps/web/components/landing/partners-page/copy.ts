import type { Locale } from '../dictionary'

export type TradeId = 'stay' | 'driver' | 'rental' | 'activity' | 'chef'
type Trade = { name: string; who: string; sets: string[]; ask: { title: string; when: string; group: string } }

export type PartnersCopy = {
  nav: { types: string; steps: string; share: string; faq: string; login: string; apply: string }
  hero: { title: string; body: string; apply: string; login: string }
  ask: { example: string; from: string; confirm: string; change: string; decline: string }
  types: { title: string; body: string; sets: string; /** Under the 3D model. */ turn: string; /** Back from one place to all of it. */ whole: string }
  trades: Record<TradeId, Trade>
  steps: { title: string; list: { title: string; body: string }[] }
  flow: { title: string; list: { title: string; body: string }[]; confirmed: string; cancel: string; guest: string; call: string; paid: string; paidBy: string }
  tools: { title: string; body: string; closed: string; list: { title: string; body: string }[] }
  /** `rate` names the figure; `open` stands in for it while it is not fixed. */
  share: { title: string; body: string; yours: string; ours: string; rate: string; open: string; list: { title: string; body: string }[] }
  faq: { title: string; list: { q: string; a: string }[] }
  apply: { title: string; body: string; account: string }
  foot: { travellers: string; top: string }
}

const en: PartnersCopy = {
  nav: { types: 'Your business', steps: 'How it works', share: 'Commission', faq: 'Questions', login: 'Log in', apply: 'Apply' },
  hero: {
    title: 'Travellers plan. You get the request.',
    body: 'Safar builds trips in Morocco from local partners. When a traveller chooses you, the request arrives on your WhatsApp, with the dates and the group.',
    apply: 'Become a partner',
    login: 'Open my dashboard',
  },
  ask: { example: 'Example request', from: 'New request', confirm: 'Confirm', change: 'Change', decline: 'Decline' },
  types: { title: 'Built around what you do.', body: 'Choose your business. Your dashboard only shows what it needs.', sets: 'What you manage', turn: 'Drag to turn, tap a place to visit it', whole: 'Show the full model' },
  trades: {
    stay: {
      name: 'Stay',
      who: 'Riads, hotels and villas',
      sets: ['Rooms or the whole place, with photos and services', 'A price for each night, weekend and season', 'Check-in time, house rules and required documents', 'A calendar that closes the nights you have sold elsewhere'],
      ask: { title: 'Double room, 3 nights', when: '12 to 15 April', group: '2 travellers' },
    },
    driver: {
      name: 'Driver',
      who: 'Taxis, private drivers and transfers',
      sets: ['Your price per kilometre and your minimum fare', 'A trip price worked out from pick-up to drop-off', 'The route on a map in every request', 'Your vehicle, its seats and its comfort'],
      ask: { title: 'Airport to the medina', when: '12 April, 14:30', group: '4 travellers' },
    },
    rental: {
      name: 'Car rental',
      who: 'Rental agencies',
      sets: ['Your catalogue of cars, with gearbox, fuel and seats', 'Day prices, deposit and minimum driver age', 'Who has which car, and when it comes back', 'Only free cars are shown to travellers'],
      ask: { title: 'Compact car, 5 days', when: '12 to 17 April', group: 'Driver aged 34' },
    },
    activity: {
      name: 'Activity',
      who: 'Guides, workshops and excursions',
      sets: ['Your sessions, opening days and meeting point', 'A price per person or for the group', 'Smallest and largest group you accept', 'How long before the start you close the list'],
      ask: { title: 'Cooking class', when: '13 April, 10:00', group: '2 travellers' },
    },
    chef: {
      name: 'Private chef',
      who: 'Chefs who cook where travellers stay',
      sets: ['Your menus, course by course', 'A price per person or for the table', 'The size of group you cook for', 'The evenings you are free'],
      ask: { title: 'Dinner for four', when: '13 April, 19:30', group: '4 travellers' },
    },
  },
  steps: {
    title: 'From application to first guest.',
    list: [
      { title: 'Apply', body: 'Tell us what you offer and where you are. It takes a few minutes.' },
      { title: 'We read it', body: 'We read every application ourselves and answer on WhatsApp.' },
      { title: 'Complete your page', body: 'Add photos, prices and conditions in your dashboard.' },
      { title: 'Answer requests', body: 'Confirm, change or decline from WhatsApp or from your dashboard.' },
    ],
  },
  flow: {
    title: 'One request, from message to payment.',
    list: [
      { title: 'The request arrives', body: 'On WhatsApp, with your service, the dates and the group.' },
      { title: 'You answer in one tap', body: 'Confirm, decline, or propose another price or day. You have 24 hours.' },
      { title: 'You meet your guest', body: 'Once you confirm, the guest’s WhatsApp number and stay open in your dashboard.' },
      { title: 'Your guest pays you', body: 'Directly, in the ways you accept. Safar’s commission applies to this booking.' },
    ],
    confirmed: 'Confirmed',
    cancel: 'You can cancel for 24 hours',
    guest: 'Your guest',
    call: 'Write on WhatsApp',
    paid: 'Paid to you',
    paidBy: 'by your guest, directly',
  },
  tools: {
    title: 'Sold elsewhere? Closed here.',
    body: 'Connect Airbnb and Booking.com to your calendar. A night sold there closes on Safar, so nobody books it twice.',
    closed: 'Night closed',
    list: [
      { title: 'Your currency', body: 'Write prices in dirhams, euros or your own currency. Travellers see theirs at the live rate.' },
      { title: 'Your conditions', body: 'Cancellation, deposit, rules and documents, shown before anyone asks.' },
      { title: 'Your language', body: 'Work in Arabic, French, English or Spanish.' },
      { title: 'Your reviews', body: 'Read what guests say after their trip, in your dashboard.' },
    ],
  },
  share: {
    title: 'We earn when you do.',
    body: 'Safar takes a commission on each booking confirmed through us. No booking, nothing to pay.',
    yours: 'Yours',
    ours: 'Safar’s commission',
    rate: '{n}% of each confirmed booking.',
    open: 'We confirm the rate with you before you start. The drawing is an illustration.',
    list: [
      { title: 'Your page is free', body: 'No listing fee and no subscription.' },
      { title: 'Your price is yours', body: 'You set it. We never change it.' },
      { title: 'Free to decline', body: 'A decline is not held against you.' },
    ],
  },
  faq: {
    title: 'Before you apply',
    list: [
      { q: 'When do I pay a commission?', a: 'Only on bookings confirmed through Safar. Requests you decline or that expire cost nothing.' },
      { q: 'How fast do I have to answer?', a: 'Please answer within 24 hours. After that the request expires and we look for a replacement for the traveller.' },
      { q: 'Can I propose another price or date?', a: 'Yes. Choose Change, write your price or day, and the traveller accepts it or not.' },
      { q: 'I have two businesses. What do I do?', a: 'Each account is for one kind of business, chosen when you apply. Send one application for each.' },
      { q: 'Do I need an app?', a: 'No. Requests come by WhatsApp, and the dashboard opens in your browser.' },
    ],
  },
  apply: { title: 'Become a partner', body: 'Start with your kind of business. We only ask what it needs.', account: 'Already a partner?' },
  foot: { travellers: 'Planning a trip? Go to Safar for travellers', top: 'Back to top' },
}

const fr: PartnersCopy = {
  nav: { types: 'Votre activité', steps: 'Comment ça marche', share: 'Commission', faq: 'Questions', login: 'Se connecter', apply: 'Postuler' },
  hero: {
    title: 'Le voyageur planifie. Vous recevez la demande.',
    body: 'Safar compose des voyages au Maroc avec des partenaires locaux. Quand un voyageur vous choisit, la demande arrive sur votre WhatsApp, avec les dates et le groupe.',
    apply: 'Devenir partenaire',
    login: 'Ouvrir mon espace',
  },
  ask: { example: 'Exemple de demande', from: 'Nouvelle demande', confirm: 'Confirmer', change: 'Modifier', decline: 'Refuser' },
  types: { title: 'Pensé pour votre métier.', body: 'Choisissez votre activité. Votre espace n’affiche que ce dont elle a besoin.', sets: 'Ce que vous gérez', turn: 'Faites glisser pour tourner, touchez un lieu pour y aller', whole: 'Voir tout le modèle' },
  trades: {
    stay: {
      name: 'Hébergement',
      who: 'Riads, hôtels et villas',
      sets: ['Des chambres ou le lieu entier, avec photos et services', 'Un prix par nuit, par week-end et par saison', 'L’heure d’arrivée, le règlement et les documents demandés', 'Un calendrier qui ferme les nuits vendues ailleurs'],
      ask: { title: 'Chambre double, 3 nuits', when: 'Du 12 au 15 avril', group: '2 voyageurs' },
    },
    driver: {
      name: 'Chauffeur',
      who: 'Taxis, chauffeurs privés et transferts',
      sets: ['Votre prix au kilomètre et votre course minimum', 'Un prix de trajet calculé du départ à l’arrivée', 'L’itinéraire sur une carte dans chaque demande', 'Votre véhicule, ses places et son confort'],
      ask: { title: 'De l’aéroport à la médina', when: '12 avril, 14:30', group: '4 voyageurs' },
    },
    rental: {
      name: 'Location de voitures',
      who: 'Agences de location',
      sets: ['Votre catalogue : boîte, carburant et places', 'Le prix par jour, la caution et l’âge minimum', 'Qui a quelle voiture, et quand elle revient', 'Seules les voitures libres sont proposées'],
      ask: { title: 'Voiture compacte, 5 jours', when: 'Du 12 au 17 avril', group: 'Conducteur de 34 ans' },
    },
    activity: {
      name: 'Activité',
      who: 'Guides, ateliers et excursions',
      sets: ['Vos séances, jours d’ouverture et point de rendez-vous', 'Un prix par personne ou pour le groupe', 'La taille de groupe que vous acceptez', 'Le délai avant la clôture des inscriptions'],
      ask: { title: 'Cours de cuisine', when: '13 avril, 10:00', group: '2 voyageurs' },
    },
    chef: {
      name: 'Chef privé',
      who: 'Chefs qui cuisinent là où logent les voyageurs',
      sets: ['Vos menus, plat par plat', 'Un prix par personne ou pour la table', 'La taille de groupe que vous servez', 'Les soirs où vous êtes libre'],
      ask: { title: 'Dîner pour quatre', when: '13 avril, 19:30', group: '4 voyageurs' },
    },
  },
  steps: {
    title: 'De la candidature au premier client.',
    list: [
      { title: 'Postulez', body: 'Dites-nous ce que vous proposez et où. Quelques minutes suffisent.' },
      { title: 'Nous lisons', body: 'Nous lisons chaque candidature nous-mêmes et répondons sur WhatsApp.' },
      { title: 'Complétez votre page', body: 'Ajoutez photos, prix et conditions dans votre espace.' },
      { title: 'Répondez aux demandes', body: 'Confirmez, modifiez ou refusez depuis WhatsApp ou votre espace.' },
    ],
  },
  flow: {
    title: 'Une demande, du message au paiement.',
    list: [
      { title: 'La demande arrive', body: 'Sur WhatsApp, avec votre service, les dates et le groupe.' },
      { title: 'Vous répondez en un geste', body: 'Confirmez, refusez, ou proposez un autre prix ou un autre jour. Vous avez 24 heures.' },
      { title: 'Vous rencontrez votre client', body: 'Une fois confirmé, son numéro WhatsApp et son hébergement s’affichent dans votre espace.' },
      { title: 'Votre client vous paie', body: 'Directement, par les moyens que vous acceptez. La commission de Safar s’applique à cette réservation.' },
    ],
    confirmed: 'Confirmé',
    cancel: 'Annulation possible pendant 24 heures',
    guest: 'Votre client',
    call: 'Écrire sur WhatsApp',
    paid: 'Payé à vous',
    paidBy: 'directement par votre client',
  },
  tools: {
    title: 'Vendu ailleurs ? Fermé ici.',
    body: 'Reliez Airbnb et Booking.com à votre calendrier. Une nuit vendue là-bas se ferme sur Safar : personne ne la réserve deux fois.',
    closed: 'Nuit fermée',
    list: [
      { title: 'Votre devise', body: 'Écrivez vos prix en dirhams, en euros ou dans votre devise. Le voyageur voit la sienne au taux du jour.' },
      { title: 'Vos conditions', body: 'Annulation, caution, règlement et documents, affichés avant toute demande.' },
      { title: 'Votre langue', body: 'Travaillez en arabe, en français, en anglais ou en espagnol.' },
      { title: 'Vos avis', body: 'Lisez dans votre espace ce que disent vos clients après leur voyage.' },
    ],
  },
  share: {
    title: 'Nous gagnons quand vous gagnez.',
    body: 'Safar prélève une commission sur chaque réservation confirmée par notre intermédiaire. Pas de réservation, rien à payer.',
    yours: 'Pour vous',
    ours: 'Commission de Safar',
    rate: '{n} % de chaque réservation confirmée.',
    open: 'Nous confirmons le taux avec vous avant de commencer. Le dessin est une illustration.',
    list: [
      { title: 'Votre page est gratuite', body: 'Ni frais d’inscription, ni abonnement.' },
      { title: 'Votre prix vous appartient', body: 'Vous le fixez. Nous ne le changeons jamais.' },
      { title: 'Libre de refuser', body: 'Un refus ne vous est pas reproché.' },
    ],
  },
  faq: {
    title: 'Avant de postuler',
    list: [
      { q: 'Quand est-ce que je paie une commission ?', a: 'Uniquement sur les réservations confirmées via Safar. Les demandes refusées ou expirées ne coûtent rien.' },
      { q: 'En combien de temps dois-je répondre ?', a: 'Répondez si possible sous 24 heures. Ensuite, la demande expire et nous cherchons un remplacement pour le voyageur.' },
      { q: 'Puis-je proposer un autre prix ou une autre date ?', a: 'Oui. Choisissez Modifier, indiquez votre prix ou votre jour, et le voyageur accepte ou non.' },
      { q: 'J’ai deux activités. Que faire ?', a: 'Un compte correspond à un seul type d’activité, choisi à l’inscription. Envoyez une candidature pour chacune.' },
      { q: 'Faut-il une application ?', a: 'Non. Les demandes arrivent sur WhatsApp et votre espace s’ouvre dans le navigateur.' },
    ],
  },
  apply: { title: 'Devenir partenaire', body: 'Commencez par votre type d’activité. Nous ne demandons que le nécessaire.', account: 'Déjà partenaire ?' },
  foot: { travellers: 'Vous préparez un voyage ? Aller sur Safar pour les voyageurs', top: 'Retour en haut' },
}

const es: PartnersCopy = {
  nav: { types: 'Tu negocio', steps: 'Cómo funciona', share: 'Comisión', faq: 'Preguntas', login: 'Entrar', apply: 'Solicitar' },
  hero: {
    title: 'El viajero planea. Tú recibes la solicitud.',
    body: 'Safar crea viajes por Marruecos con socios locales. Cuando un viajero te elige, la solicitud llega a tu WhatsApp con las fechas y el grupo.',
    apply: 'Hazte socio',
    login: 'Abrir mi panel',
  },
  ask: { example: 'Solicitud de ejemplo', from: 'Nueva solicitud', confirm: 'Confirmar', change: 'Modificar', decline: 'Rechazar' },
  types: { title: 'Pensado para lo que haces.', body: 'Elige tu negocio. Tu panel solo muestra lo que necesita.', sets: 'Lo que gestionas', turn: 'Arrastra para girar, toca un lugar para verlo', whole: 'Ver el modelo completo' },
  trades: {
    stay: {
      name: 'Alojamiento',
      who: 'Riads, hoteles y villas',
      sets: ['Habitaciones o el lugar entero, con fotos y servicios', 'Un precio por noche, fin de semana y temporada', 'Hora de entrada, normas y documentos necesarios', 'Un calendario que cierra las noches vendidas fuera'],
      ask: { title: 'Habitación doble, 3 noches', when: 'Del 12 al 15 de abril', group: '2 viajeros' },
    },
    driver: {
      name: 'Conductor',
      who: 'Taxis, conductores privados y traslados',
      sets: ['Tu precio por kilómetro y tu tarifa mínima', 'Un precio calculado desde la recogida hasta el destino', 'La ruta en un mapa en cada solicitud', 'Tu vehículo, sus plazas y su comodidad'],
      ask: { title: 'Del aeropuerto a la medina', when: '12 de abril, 14:30', group: '4 viajeros' },
    },
    rental: {
      name: 'Alquiler de coches',
      who: 'Agencias de alquiler',
      sets: ['Tu catálogo de coches: cambio, combustible y plazas', 'Precio por día, fianza y edad mínima', 'Quién tiene cada coche y cuándo vuelve', 'Solo se muestran los coches libres'],
      ask: { title: 'Coche compacto, 5 días', when: 'Del 12 al 17 de abril', group: 'Conductor de 34 años' },
    },
    activity: {
      name: 'Actividad',
      who: 'Guías, talleres y excursiones',
      sets: ['Tus sesiones, días de apertura y punto de encuentro', 'Un precio por persona o por grupo', 'El tamaño de grupo que aceptas', 'Con cuánta antelación cierras la lista'],
      ask: { title: 'Clase de cocina', when: '13 de abril, 10:00', group: '2 viajeros' },
    },
    chef: {
      name: 'Chef privado',
      who: 'Chefs que cocinan donde se alojan los viajeros',
      sets: ['Tus menús, plato a plato', 'Un precio por persona o por mesa', 'El tamaño de grupo para el que cocinas', 'Las noches que tienes libres'],
      ask: { title: 'Cena para cuatro', when: '13 de abril, 19:30', group: '4 viajeros' },
    },
  },
  steps: {
    title: 'De la solicitud al primer cliente.',
    list: [
      { title: 'Solicita', body: 'Cuéntanos qué ofreces y dónde estás. Se tarda unos minutos.' },
      { title: 'La leemos', body: 'Leemos cada solicitud nosotros mismos y respondemos por WhatsApp.' },
      { title: 'Completa tu página', body: 'Añade fotos, precios y condiciones en tu panel.' },
      { title: 'Responde', body: 'Confirma, modifica o rechaza desde WhatsApp o desde tu panel.' },
    ],
  },
  flow: {
    title: 'Una solicitud, del mensaje al pago.',
    list: [
      { title: 'Llega la solicitud', body: 'Por WhatsApp, con tu servicio, las fechas y el grupo.' },
      { title: 'Respondes con un toque', body: 'Confirma, rechaza o propón otro precio u otro día. Tienes 24 horas.' },
      { title: 'Conoces a tu cliente', body: 'Al confirmar, su número de WhatsApp y su alojamiento aparecen en tu panel.' },
      { title: 'Tu cliente te paga', body: 'Directamente, con los medios que aceptas. La comisión de Safar se aplica a esta reserva.' },
    ],
    confirmed: 'Confirmada',
    cancel: 'Puedes cancelar durante 24 horas',
    guest: 'Tu cliente',
    call: 'Escribir por WhatsApp',
    paid: 'Pagado a ti',
    paidBy: 'directamente por tu cliente',
  },
  tools: {
    title: '¿Vendido fuera? Cerrado aquí.',
    body: 'Conecta Airbnb y Booking.com a tu calendario. Una noche vendida allí se cierra en Safar, y nadie la reserva dos veces.',
    closed: 'Noche cerrada',
    list: [
      { title: 'Tu moneda', body: 'Escribe tus precios en dírhams, euros o tu moneda. El viajero ve la suya al cambio del día.' },
      { title: 'Tus condiciones', body: 'Cancelación, fianza, normas y documentos, visibles antes de que nadie pregunte.' },
      { title: 'Tu idioma', body: 'Trabaja en árabe, francés, inglés o español.' },
      { title: 'Tus reseñas', body: 'Lee en tu panel lo que dicen los clientes después de su viaje.' },
    ],
  },
  share: {
    title: 'Ganamos cuando tú ganas.',
    body: 'Safar cobra una comisión por cada reserva confirmada a través de nosotros. Sin reserva, no pagas nada.',
    yours: 'Para ti',
    ours: 'Comisión de Safar',
    rate: '{n} % de cada reserva confirmada.',
    open: 'Confirmamos el porcentaje contigo antes de empezar. El dibujo es una ilustración.',
    list: [
      { title: 'Tu página es gratis', body: 'Sin cuota de alta ni suscripción.' },
      { title: 'Tu precio es tuyo', body: 'Lo pones tú. Nunca lo cambiamos.' },
      { title: 'Libre de rechazar', body: 'Un rechazo no te perjudica.' },
    ],
  },
  faq: {
    title: 'Antes de solicitar',
    list: [
      { q: '¿Cuándo pago una comisión?', a: 'Solo por las reservas confirmadas a través de Safar. Las solicitudes rechazadas o caducadas no cuestan nada.' },
      { q: '¿Cuánto tiempo tengo para responder?', a: 'Responde en 24 horas si puedes. Después, la solicitud caduca y buscamos un sustituto para el viajero.' },
      { q: '¿Puedo proponer otro precio u otra fecha?', a: 'Sí. Elige Modificar, escribe tu precio o tu día, y el viajero lo acepta o no.' },
      { q: 'Tengo dos negocios. ¿Qué hago?', a: 'Cada cuenta es para un solo tipo de negocio, elegido al solicitar. Envía una solicitud por cada uno.' },
      { q: '¿Necesito una aplicación?', a: 'No. Las solicitudes llegan por WhatsApp y el panel se abre en el navegador.' },
    ],
  },
  apply: { title: 'Hazte socio', body: 'Empieza por tu tipo de negocio. Solo pedimos lo necesario.', account: '¿Ya eres socio?' },
  foot: { travellers: '¿Planeas un viaje? Ir a Safar para viajeros', top: 'Volver arriba' },
}

const ar: PartnersCopy = {
  nav: { types: 'نشاطك', steps: 'كيف يعمل', share: 'العمولة', faq: 'أسئلة', login: 'تسجيل الدخول', apply: 'قدّم طلبك' },
  hero: {
    title: 'المسافر يخطّط، والطلب يصل إليك.',
    body: 'يبني سفر رحلات في المغرب مع شركاء محليين. عندما يختارك مسافر، يصلك الطلب على واتساب مع التواريخ وعدد المسافرين.',
    apply: 'كن شريكاً',
    login: 'فتح لوحتي',
  },
  ask: { example: 'مثال لطلب', from: 'طلب جديد', confirm: 'تأكيد', change: 'تعديل', decline: 'اعتذار' },
  types: { title: 'مصمَّم حسب عملك.', body: 'اختر نشاطك، ولن تعرض لوحتك إلا ما يحتاجه.', sets: 'ما تديره', turn: 'اسحب للتدوير، والمس مكاناً لزيارته', whole: 'عرض النموذج كاملاً' },
  trades: {
    stay: {
      name: 'إقامة',
      who: 'رياضات وفنادق وفيلات',
      sets: ['غرف أو المكان كاملاً، مع الصور والخدمات', 'سعر لكل ليلة ولنهاية الأسبوع وللموسم', 'وقت الوصول وقواعد المكان والوثائق المطلوبة', 'تقويم يغلق الليالي التي بعتها في مكان آخر'],
      ask: { title: 'غرفة مزدوجة، 3 ليالٍ', when: 'من 12 إلى 15 أبريل', group: 'مسافران' },
    },
    driver: {
      name: 'سائق',
      who: 'سيارات أجرة وسائقون خاصون ونقل',
      sets: ['سعر الكيلومتر والحد الأدنى للأجرة', 'سعر الرحلة محسوب من الانطلاق إلى الوصول', 'المسار على الخريطة في كل طلب', 'سيارتك وعدد مقاعدها ومستوى راحتها'],
      ask: { title: 'من المطار إلى المدينة العتيقة', when: '12 أبريل، 14:30', group: '4 مسافرين' },
    },
    rental: {
      name: 'تأجير السيارات',
      who: 'وكالات التأجير',
      sets: ['كتالوج سياراتك: ناقل الحركة والوقود والمقاعد', 'سعر اليوم والضمان والحد الأدنى للعمر', 'من يستعمل كل سيارة ومتى تعود', 'لا تُعرض إلا السيارات المتاحة'],
      ask: { title: 'سيارة صغيرة، 5 أيام', when: 'من 12 إلى 17 أبريل', group: 'سائق عمره 34 سنة' },
    },
    activity: {
      name: 'نشاط',
      who: 'مرشدون وورشات ورحلات',
      sets: ['حصصك وأيام العمل ونقطة اللقاء', 'سعر للشخص أو للمجموعة', 'أصغر وأكبر مجموعة تقبلها', 'المدة التي تغلق قبلها التسجيل'],
      ask: { title: 'درس في الطبخ', when: '13 أبريل، 10:00', group: 'مسافران' },
    },
    chef: {
      name: 'طاهٍ خاص',
      who: 'طهاة يطبخون حيث يقيم المسافرون',
      sets: ['قوائمك طبقاً بعد طبق', 'سعر للشخص أو للمائدة', 'حجم المجموعة التي تطبخ لها', 'الأمسيات التي تكون فيها متاحاً'],
      ask: { title: 'عشاء لأربعة أشخاص', when: '13 أبريل، 19:30', group: '4 مسافرين' },
    },
  },
  steps: {
    title: 'من الطلب إلى أول زبون.',
    list: [
      { title: 'قدّم طلبك', body: 'أخبرنا بما تقدمه وأين أنت. دقائق قليلة تكفي.' },
      { title: 'نقرأ طلبك', body: 'نقرأ كل طلب بأنفسنا ونجيبك على واتساب.' },
      { title: 'أكمل صفحتك', body: 'أضف الصور والأسعار والشروط من لوحتك.' },
      { title: 'أجب عن الطلبات', body: 'أكّد أو عدّل أو اعتذر من واتساب أو من لوحتك.' },
    ],
  },
  flow: {
    title: 'طلب واحد، من الرسالة إلى الدفع.',
    list: [
      { title: 'يصلك الطلب', body: 'على واتساب، مع خدمتك والتواريخ وعدد المسافرين.' },
      { title: 'تجيب بلمسة واحدة', body: 'أكّد أو اعتذر أو اقترح سعراً أو يوماً آخر. أمامك 24 ساعة.' },
      { title: 'تتعرّف على ضيفك', body: 'بعد التأكيد يظهر رقم واتساب الضيف ومكان إقامته في لوحتك.' },
      { title: 'ضيفك يدفع لك', body: 'مباشرة، بالطرق التي تقبلها. وتُطبَّق عمولة سفر على هذا الحجز.' },
    ],
    confirmed: 'تم التأكيد',
    cancel: 'يمكنك الإلغاء خلال 24 ساعة',
    guest: 'ضيفك',
    call: 'راسله على واتساب',
    paid: 'دُفع لك',
    paidBy: 'مباشرة من ضيفك',
  },
  tools: {
    title: 'بِيعت في مكان آخر؟ تُغلق هنا.',
    body: 'اربط Airbnb وBooking.com بتقويمك. الليلة التي تُباع هناك تُغلق على سفر، فلا يحجزها أحد مرتين.',
    closed: 'ليلة مغلقة',
    list: [
      { title: 'عملتك', body: 'اكتب أسعارك بالدرهم أو اليورو أو بعملتك، ويراها المسافر بعملته حسب سعر اليوم.' },
      { title: 'شروطك', body: 'الإلغاء والضمان والقواعد والوثائق، ظاهرة قبل أي طلب.' },
      { title: 'لغتك', body: 'اعمل بالعربية أو الفرنسية أو الإنجليزية أو الإسبانية.' },
      { title: 'تقييماتك', body: 'اقرأ في لوحتك ما يقوله الضيوف بعد رحلتهم.' },
    ],
  },
  share: {
    title: 'نربح عندما تربح.',
    body: 'تأخذ سفر عمولة على كل حجز يُؤكَّد عن طريقنا. من دون حجز، لا تدفع شيئاً.',
    yours: 'لك',
    ours: 'عمولة سفر',
    rate: '{n}% من كل حجز مؤكَّد.',
    open: 'نؤكد النسبة معك قبل أن تبدأ. الرسم للتوضيح فقط.',
    list: [
      { title: 'صفحتك مجانية', body: 'لا رسوم تسجيل ولا اشتراك.' },
      { title: 'سعرك ملكك', body: 'أنت تحدده، ولا نغيّره أبداً.' },
      { title: 'حرية الاعتذار', body: 'الاعتذار لا يُحسب عليك.' },
    ],
  },
  faq: {
    title: 'قبل أن تقدّم طلبك',
    list: [
      { q: 'متى أدفع عمولة؟', a: 'فقط على الحجوزات المؤكَّدة عبر سفر. الطلبات التي تعتذر عنها أو تنتهي صلاحيتها لا تكلفك شيئاً.' },
      { q: 'كم لديّ من الوقت للإجابة؟', a: 'أجب خلال 24 ساعة إن أمكن. بعد ذلك تنتهي صلاحية الطلب ونبحث عن بديل للمسافر.' },
      { q: 'هل يمكنني اقتراح سعر أو تاريخ آخر؟', a: 'نعم. اختر «تعديل» واكتب سعرك أو يومك، ثم يقبله المسافر أو يرفضه.' },
      { q: 'لديّ نشاطان. ماذا أفعل؟', a: 'كل حساب مخصص لنوع واحد من النشاط تختاره عند التقديم. أرسل طلباً لكل نشاط.' },
      { q: 'هل أحتاج إلى تطبيق؟', a: 'لا. تصل الطلبات عبر واتساب، وتُفتح اللوحة في المتصفح.' },
    ],
  },
  apply: { title: 'كن شريكاً', body: 'ابدأ بنوع نشاطك. لا نطلب إلا ما يلزم.', account: 'شريك مسجّل؟' },
  foot: { travellers: 'تخطّط لرحلة؟ انتقل إلى سفر للمسافرين', top: 'العودة إلى الأعلى' },
}

export const PARTNERS_COPY: Record<Locale, PartnersCopy> = { en, fr, es, ar }
