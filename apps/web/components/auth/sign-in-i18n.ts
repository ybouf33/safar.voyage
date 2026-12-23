'use client'

import { useCallback } from 'react'
import { useDash } from '@/components/dash/i18n'

/** Traveller sign-in and the login chooser, keyed by the English text: [French, Arabic, Spanish]. */
const TEXT: Record<string, [string, string, string]> = {
  'Full name': ['Nom complet', 'الاسم الكامل', 'Nombre completo'],
  'Please enter your full name.': ['Veuillez saisir votre nom complet.', 'يُرجى إدخال اسمك الكامل.', 'Introduzca su nombre completo.'],
  'Enter your WhatsApp number with its country code.': ['Saisissez votre numéro WhatsApp avec l’indicatif du pays.', 'أدخل رقم واتساب مع رمز البلد.', 'Introduzca su número de WhatsApp con el prefijo del país.'],
  'We will send a verification code to this number on WhatsApp.': ['Nous enverrons un code de vérification à ce numéro sur WhatsApp.', 'سنرسل رمز تحقق إلى هذا الرقم عبر واتساب.', 'Enviaremos un código de verificación a este número por WhatsApp.'],
  'Accounts open with the WhatsApp confirmation we send to your number. Your trips appear here after your first plan, and the trip link works without an account: we send it on WhatsApp, so you can open your plan from there.': [
    'Les comptes s’ouvrent avec la confirmation WhatsApp que nous envoyons à votre numéro. Vos voyages apparaissent ici après votre premier plan, et le lien du voyage fonctionne sans compte : nous l’envoyons sur WhatsApp, vous pouvez donc ouvrir votre plan depuis là.',
    'تُفتح الحسابات بتأكيد واتساب الذي نرسله إلى رقمك. تظهر رحلاتك هنا بعد أول خطة لك، ورابط الرحلة يعمل دون حساب: نرسله على واتساب، ويمكنك فتح خطتك من هناك.',
    'Las cuentas se abren con la confirmación de WhatsApp que enviamos a tu número. Tus viajes aparecen aquí después de tu primer plan, y el enlace del viaje funciona sin cuenta: lo enviamos por WhatsApp, así que puedes abrir tu plan desde allí.',
  ],
  'You can still plan a trip and open it from the link we send on WhatsApp.': [
    'Vous pouvez tout de même planifier un voyage et l’ouvrir depuis le lien que nous envoyons sur WhatsApp.',
    'يمكنك مع ذلك تخطيط رحلة وفتحها من الرابط الذي نرسله على واتساب.',
    'Aún puedes planificar un viaje y abrirlo desde el enlace que enviamos por WhatsApp.',
  ],
  'Search a country or code': ['Rechercher un pays ou un indicatif', 'ابحث عن بلد أو رمز', 'Buscar un país o prefijo'],
  'No country found': ['Aucun pays trouvé', 'لم يتم العثور على أي بلد', 'No se encontró ningún país'],
  'Sending the code…': ['Envoi du code…', 'جارٍ إرسال الرمز…', 'Enviando el código…'],
  'Send the WhatsApp code': ['Recevoir le code WhatsApp', 'أرسل رمز واتساب', 'Enviar el código por WhatsApp'],
  'Check your WhatsApp': ['Consultez votre WhatsApp', 'تحقق من واتساب', 'Revise su WhatsApp'],
  'We sent a 6-digit code to': ['Nous avons envoyé un code à 6 chiffres au', 'أرسلنا رمزًا من 6 أرقام إلى', 'Hemos enviado un código de 6 dígitos al'],
  'Verification code': ['Code de vérification', 'رمز التحقق', 'Código de verificación'],
  'Digit {n}': ['Chiffre {n}', 'الرقم {n}', 'Dígito {n}'],
  'Checking the code…': ['Vérification du code…', 'جارٍ التحقق من الرمز…', 'Comprobando el código…'],
  'The code expires in 10 minutes.': ['Le code expire dans 10 minutes.', 'تنتهي صلاحية الرمز بعد 10 دقائق.', 'El código caduca en 10 minutos.'],
  'Verify and create my account': ['Vérifier et créer mon compte', 'تحقق وأنشئ حسابي', 'Verificar y crear mi cuenta'],
  'Change number': ['Changer de numéro', 'تغيير الرقم', 'Cambiar de número'],
  'Resend in {s}s': ['Renvoyer dans {s} s', 'إعادة الإرسال بعد {s} ث', 'Reenviar en {s} s'],
  'Sending…': ['Envoi…', 'جارٍ الإرسال…', 'Enviando…'],
  'Resend code': ['Renvoyer le code', 'إعادة إرسال الرمز', 'Reenviar el código'],
  'This code is not correct.': ['Ce code n’est pas correct.', 'هذا الرمز غير صحيح.', 'Este código no es correcto.'],
  'This code has expired. Ask for a new one.': ['Ce code a expiré. Demandez-en un nouveau.', 'انتهت صلاحية هذا الرمز. اطلب رمزًا جديدًا.', 'Este código ha caducado. Solicite uno nuevo.'],
  'Too many wrong codes. Ask for a new one.': ['Trop de codes erronés. Demandez-en un nouveau.', 'رموز خاطئة كثيرة. اطلب رمزًا جديدًا.', 'Demasiados códigos erróneos. Solicite uno nuevo.'],
  'Please wait a minute before asking for a new code.': ['Patientez une minute avant de demander un nouveau code.', 'انتظر دقيقة قبل طلب رمز جديد.', 'Espere un minuto antes de pedir un nuevo código.'],
  'Too many codes asked. Try again in an hour.': ['Trop de codes demandés. Réessayez dans une heure.', 'طلبات رموز كثيرة. حاول بعد ساعة.', 'Demasiados códigos solicitados. Inténtelo dentro de una hora.'],
  'We could not send the WhatsApp code.': ['Impossible d’envoyer le code WhatsApp.', 'تعذّر إرسال رمز واتساب.', 'No pudimos enviar el código de WhatsApp.'],
  'Email already registered.': ['Cet e-mail est déjà utilisé.', 'هذا البريد الإلكتروني مسجّل بالفعل.', 'Este correo ya está registrado.'],
  'Your whole trip on one map': ['Tout votre voyage sur une carte', 'رحلتك كاملة على خريطة واحدة', 'Todo tu viaje en un mapa'],
  'Every partner answer as it arrives': ['Chaque réponse des partenaires, dès son arrivée', 'كل رد من الشركاء فور وصوله', 'Cada respuesta de los socios, al momento'],
  'Change dates, stays and activities': ['Dates, hébergements et activités modifiables', 'عدّل التواريخ والإقامات والأنشطة', 'Cambia fechas, alojamientos y actividades'],
  'Welcome back!': ['Bon retour !', 'مرحبًا بعودتك!', '¡Hola de nuevo!'],
  'Continue your journey with Safar': ['Poursuivez votre voyage avec Safar', 'واصل رحلتك مع سفر', 'Continúa tu viaje con Safar'],
  'Explore Morocco, discover more, and create unforgettable memories.': ['Explorez le Maroc, découvrez-en plus et créez des souvenirs inoubliables.', 'استكشف المغرب، واكتشف المزيد، واصنع ذكريات لا تُنسى.', 'Explora Marruecos, descubre más y crea recuerdos inolvidables.'],
  Discover: ['Découvrez', 'اكتشف', 'Descubre'],
  Morocco: ['Le Maroc', 'المغرب', 'Marruecos'],
  'Book with': ['Réservez en', 'احجز', 'Reserva con'],
  Confidence: ['Confiance', 'بثقة', 'Confianza'],
  Travel: ['Voyagez', 'سافروا', 'Viajad'],
  Together: ['Ensemble', 'معًا', 'Juntos'],
  Login: ['Connexion', 'تسجيل الدخول', 'Iniciar sesión'],
  'Sign Up': ['Inscription', 'إنشاء حساب', 'Registrarse'],
  'Welcome back 👋': ['Bon retour 👋', 'مرحبًا بعودتك 👋', 'Hola de nuevo 👋'],
  'Create your account': ['Créez votre compte', 'أنشئ حسابك', 'Crea tu cuenta'],
  'Sign in to your account': ['Connectez-vous à votre compte', 'سجّل الدخول إلى حسابك', 'Inicia sesión en tu cuenta'],
  'Start planning your Morocco trip': ['Commencez à planifier votre voyage au Maroc', 'ابدأ التخطيط لرحلتك إلى المغرب', 'Empieza a planificar tu viaje a Marruecos'],
  'Full name (optional)': ['Nom complet (facultatif)', 'الاسم الكامل (اختياري)', 'Nombre completo (opcional)'],
  'Email address': ['Adresse e-mail', 'البريد الإلكتروني', 'Correo electrónico'],
  Password: ['Mot de passe', 'كلمة المرور', 'Contraseña'],
  'Hide password': ['Masquer le mot de passe', 'إخفاء كلمة المرور', 'Ocultar la contraseña'],
  'Show password': ['Afficher le mot de passe', 'إظهار كلمة المرور', 'Mostrar la contraseña'],
  'Remember me': ['Se souvenir de moi', 'تذكّرني', 'Recordarme'],
  'Forgot password?': ['Mot de passe oublié ?', 'نسيت كلمة المرور؟', '¿Olvidaste la contraseña?'],
  'Signing in…': ['Connexion…', 'جارٍ تسجيل الدخول…', 'Iniciando sesión…'],
  'Creating account…': ['Création du compte…', 'جارٍ إنشاء الحساب…', 'Creando la cuenta…'],
  'Sign In': ['Se connecter', 'تسجيل الدخول', 'Iniciar sesión'],
  'Create Account': ['Créer un compte', 'إنشاء حساب', 'Crear cuenta'],
  'or continue with': ['ou continuer avec', 'أو تابع عبر', 'o continúa con'],
  Email: ['E-mail', 'البريد', 'Correo'],
  "Don't have an account?": ['Pas encore de compte ?', 'ليس لديك حساب؟', '¿No tienes cuenta?'],
  'Already have an account?': ['Vous avez déjà un compte ?', 'لديك حساب بالفعل؟', '¿Ya tienes cuenta?'],
  'Sign up': ['S’inscrire', 'أنشئ حسابًا', 'Regístrate'],
  'Sign in': ['Se connecter', 'سجّل الدخول', 'Inicia sesión'],
  'Partner login': ['Connexion partenaire', 'دخول الشركاء', 'Acceso de socios'],
  'Admin login': ['Connexion admin', 'دخول الإدارة', 'Acceso de administración'],
  'Traveller login': ['Connexion voyageur', 'دخول المسافرين', 'Acceso de viajeros'],
  'Your data is secure with us': ['Vos données sont en sécurité', 'بياناتك آمنة معنا', 'Tus datos están seguros con nosotros'],
  'We use industry-standard security to protect your information.': ['Nous protégeons vos informations avec des mesures de sécurité reconnues.', 'نحمي معلوماتك وفق معايير الأمان المعتمدة.', 'Protegemos tu información con medidas de seguridad estándar.'],
  'Password must be at least {n} characters.': ['Le mot de passe doit contenir au moins {n} caractères.', 'يجب أن تتكون كلمة المرور من {n} أحرف على الأقل.', 'La contraseña debe tener al menos {n} caracteres.'],
  'Could not sign in. Please check your credentials.': ['Connexion impossible. Vérifiez vos identifiants.', 'تعذّر تسجيل الدخول. تحقق من بياناتك.', 'No se pudo iniciar sesión. Revisa tus datos.'],
  'Social sign-in is coming soon. Please use email and password.': ['La connexion Google arrive bientôt. Utilisez l’e-mail et le mot de passe.', 'الدخول عبر Google قريبًا. استخدم البريد وكلمة المرور.', 'El acceso con Google llegará pronto. Usa el correo y la contraseña.'],
  'Apple sign-in is coming soon. Please use email and password.': ['La connexion Apple arrive bientôt. Utilisez l’e-mail et le mot de passe.', 'الدخول عبر Apple قريبًا. استخدم البريد وكلمة المرور.', 'El acceso con Apple llegará pronto. Usa el correo y la contraseña.'],
  'Back to home': ['Retour à l’accueil', 'العودة إلى الرئيسية', 'Volver al inicio'],
  'Choose your': ['Choisissez votre', 'اختر', 'Elige tu'],
  'Safar space': ['espace Safar', 'مساحتك في سفر', 'espacio Safar'],
  'Each role has its own dedicated sign-in page. Pick the one that matches your account.': ['Chaque rôle a sa propre page de connexion. Choisissez celle de votre compte.', 'لكل دور صفحة دخول خاصة به. اختر ما يناسب حسابك.', 'Cada perfil tiene su propia página de acceso. Elige la de tu cuenta.'],
  Travellers: ['Voyageurs', 'المسافرون', 'Viajeros'],
  'Traveller sign in': ['Espace voyageur', 'دخول المسافر', 'Acceso de viajeros'],
  'Sign in or create an account to plan trips and follow your requests.': ['Connectez-vous ou créez un compte pour planifier vos voyages et suivre vos demandes.', 'سجّل الدخول أو أنشئ حسابًا لتخطيط رحلاتك ومتابعة طلباتك.', 'Inicia sesión o crea una cuenta para planificar viajes y seguir tus solicitudes.'],
  Partners: ['Partenaires', 'الشركاء', 'Socios'],
  'Partner portal': ['Portail partenaire', 'بوابة الشركاء', 'Portal de socios'],
  'Riads, guides and drivers: open your inbox, answer requests and manage services.': ['Riads, guides et chauffeurs : ouvrez votre boîte, répondez aux demandes et gérez vos services.', 'الرياضات والمرشدون والسائقون: افتح بريدك، وأجب عن الطلبات، وأدر خدماتك.', 'Riads, guías y conductores: abre tu bandeja, responde solicitudes y gestiona tus servicios.'],
  Staff: ['Équipe', 'فريق العمل', 'Equipo'],
  'Admin console': ['Console d’administration', 'لوحة الإدارة', 'Consola de administración'],
  'Authorized Safar staff only: catalogue, partner approvals and active plans.': ['Réservé à l’équipe Safar : catalogue, validation des partenaires et voyages en cours.', 'لفريق سفر المصرّح له فقط: الكتالوج، واعتماد الشركاء، والرحلات النشطة.', 'Solo para el equipo de Safar: catálogo, aprobación de socios y planes activos.'],
}

const COLUMN: Record<string, number> = { fr: 0, ar: 1, es: 2 }

/** `si('English text')` in the current language. */
export function useSi() {
  const { locale } = useDash()
  return useCallback((text: string, vars?: Record<string, string | number>) => {
    let out = TEXT[text]?.[COLUMN[locale] ?? -1] ?? text
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
    return out
  }, [locale])
}
