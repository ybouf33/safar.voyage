'use client'

import { moduleWord } from '@/lib/module-words'
import { useCallback } from 'react'
import { useDash } from '@/components/dash/i18n'

/** The sign-in and password pages, keyed by the English text: [French, Arabic, Spanish]. */
const TEXT: Record<string, [string, string, string]> = {
  'Full name': ['Nom complet', 'الاسم الكامل', 'Nombre completo'],
  'Please enter your full name.': ['Veuillez saisir votre nom complet.', 'يُرجى إدخال اسمك الكامل.', 'Escribe tu nombre completo.'],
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
  'Sending the code…': ['Envoi du code…', 'جارٍ إرسال الرمز…', 'Enviando el código…'],
  'Send the WhatsApp code': ['Recevoir le code WhatsApp', 'أرسل رمز واتساب', 'Enviar el código por WhatsApp'],
  'Check your WhatsApp': ['Consultez votre WhatsApp', 'تحقق من واتساب', 'Revisa tu WhatsApp'],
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
  'This code has expired. Ask for a new one.': ['Ce code a expiré. Demandez-en un nouveau.', 'انتهت صلاحية هذا الرمز. اطلب رمزًا جديدًا.', 'Este código ha caducado. Pide uno nuevo.'],
  'Too many wrong codes. Ask for a new one.': ['Trop de codes erronés. Demandez-en un nouveau.', 'رموز خاطئة كثيرة. اطلب رمزًا جديدًا.', 'Demasiados códigos erróneos. Pide uno nuevo.'],
  'Please wait a minute before asking for a new code.': ['Patientez une minute avant de demander un nouveau code.', 'انتظر دقيقة قبل طلب رمز جديد.', 'Espera un minuto antes de pedir un código nuevo.'],
  'Too many codes asked. Try again in an hour.': ['Trop de codes demandés. Réessayez dans une heure.', 'طلبات رموز كثيرة. حاول بعد ساعة.', 'Has pedido demasiados códigos. Inténtalo dentro de una hora.'],
  'We could not send the WhatsApp code.': ['Impossible d’envoyer le code WhatsApp.', 'تعذّر إرسال رمز واتساب.', 'No pudimos enviar el código de WhatsApp.'],
  'Email already registered.': ['Cet e-mail est déjà utilisé.', 'هذا البريد الإلكتروني مسجّل بالفعل.', 'Este correo ya está registrado.'],
  'Your whole trip on one map': ['Tout votre voyage sur une carte', 'رحلتك كاملة على خريطة واحدة', 'Todo tu viaje en un mapa'],
  'Every partner answer as it arrives': ['Chaque réponse des partenaires, dès son arrivée', 'كل رد من الشركاء فور وصوله', 'Cada respuesta de los socios, al momento'],
  'Change dates, stays and activities': ['Dates, hébergements et activités modifiables', 'عدّل التواريخ والإقامات والأنشطة', 'Cambia fechas, alojamientos y actividades'],
  'Welcome back!': ['Bon retour !', 'مرحبًا بعودتك!', '¡Hola de nuevo!'],
  'Continue your journey with Safar': ['Poursuivez votre voyage avec Safar', 'واصل رحلتك مع سفر', 'Continúa tu viaje con Safar'],
  Discover: ['Découvrez', 'اكتشف', 'Descubre'],
  Morocco: ['Le Maroc', 'المغرب', 'Marruecos'],
  Travel: ['Voyagez', 'سافروا', 'Viajad'],
  Together: ['Ensemble', 'معًا', 'Juntos'],
  Login: ['Connexion', 'تسجيل الدخول', 'Iniciar sesión'],
  'Sign Up': ['Inscription', 'إنشاء حساب', 'Registrarse'],
  'Create your account': ['Créez votre compte', 'أنشئ حسابك', 'Crea tu cuenta'],
  'Sign in to your account': ['Connectez-vous à votre compte', 'سجّل الدخول إلى حسابك', 'Inicia sesión en tu cuenta'],
  'Start planning your Morocco trip': ['Commencez à planifier votre voyage au Maroc', 'ابدأ التخطيط لرحلتك إلى المغرب', 'Empieza a planificar tu viaje a Marruecos'],
  'Email address': ['Adresse e-mail', 'البريد الإلكتروني', 'Correo electrónico'],
  'Forgot password?': ['Mot de passe oublié ?', 'نسيت كلمة المرور؟', '¿Olvidaste la contraseña?'],
  'Signing in…': ['Connexion…', 'جارٍ تسجيل الدخول…', 'Iniciando sesión…'],
  'Creating account…': ['Création du compte…', 'جارٍ إنشاء الحساب…', 'Creando la cuenta…'],
  'Sign In': ['Se connecter', 'تسجيل الدخول', 'Iniciar sesión'],
  Email: ['E-mail', 'البريد', 'Correo'],
  'Already have an account?': ['Vous avez déjà un compte ?', 'لديك حساب بالفعل؟', '¿Ya tienes cuenta?'],
  'Sign in': ['Se connecter', 'سجّل الدخول', 'Inicia sesión'],
  'Partner login': ['Connexion partenaire', 'دخول الشركاء', 'Acceso de socios'],
  'Traveller login': ['Connexion voyageur', 'دخول المسافرين', 'Acceso de viajeros'],
  'Your data is secure with us': ['Vos données sont en sécurité', 'بياناتك آمنة معنا', 'Tus datos están seguros con nosotros'],
  'Could not sign in. Please check your credentials.': ['Connexion impossible. Vérifiez vos identifiants.', 'تعذّر تسجيل الدخول. تحقق من بياناتك.', 'No se pudo iniciar sesión. Revisa tus datos.'],
  'Back to home': ['Retour à l’accueil', 'العودة إلى الرئيسية', 'Volver al inicio'],
  'Choose your': ['Choisissez votre', 'اختر', 'Elige tu'],
  Travellers: ['Voyageurs', 'المسافرون', 'Viajeros'],
  Partners: ['Partenaires', 'الشركاء', 'Socios'],
  Staff: ['Équipe', 'فريق العمل', 'Equipo'],
  'Paste the code': ['Coller le code', 'لصق الرمز', 'Pegar el código'],
  'We cannot send WhatsApp messages right now. Try again in a few minutes.': ['Nous ne pouvons pas envoyer de message WhatsApp pour le moment. Réessayez dans quelques minutes.', 'لا يمكننا إرسال رسائل واتساب حاليًا. حاول مجددًا بعد بضع دقائق.', 'Ahora mismo no podemos enviar mensajes de WhatsApp. Inténtalo de nuevo en unos minutos.'],
  // A new password
  'A new key for your trips': ['Une nouvelle clé pour vos voyages', 'مفتاح جديد لرحلاتك', 'Una llave nueva para tus viajes'],
  'Your email': ['Votre e-mail', 'بريدك الإلكتروني', 'Tu correo'],
  'The code from WhatsApp': ['Le code reçu sur WhatsApp', 'الرمز من واتساب', 'El código de WhatsApp'],
  'Your new password': ['Votre nouveau mot de passe', 'كلمة المرور الجديدة', 'Tu nueva contraseña'],
  'Step {n} of {all}': ['Étape {n} sur {all}', 'الخطوة {n} من {all}', 'Paso {n} de {all}'],
  'Back to sign in': ['Retour à la connexion', 'العودة إلى تسجيل الدخول', 'Volver al acceso'],
  'Write the email of your account. The code arrives on its WhatsApp number.': ['Écrivez l’e-mail de votre compte. Le code arrive sur son numéro WhatsApp.', 'اكتب بريد حسابك الإلكتروني. يصل الرمز إلى رقم واتساب الخاص به.', 'Escribe el correo de tu cuenta. El código llega a su número de WhatsApp.'],
  'Write your email address.': ['Écrivez votre adresse e-mail.', 'اكتب بريدك الإلكتروني.', 'Escribe tu correo electrónico.'],
  'If this email has an account, the code is on its WhatsApp in a few seconds.': ['Si un compte existe avec cet e-mail, le code arrive sur son WhatsApp dans quelques secondes.', 'إذا كان لهذا البريد حساب، فسيصل الرمز إلى واتساب الخاص به خلال ثوانٍ.', 'Si hay una cuenta con este correo, el código llega a su WhatsApp en unos segundos.'],
  'Change email': ['Changer d’e-mail', 'تغيير البريد', 'Cambiar de correo'],
  'Nothing after a minute? Check the email address, or write to us:': ['Rien après une minute ? Vérifiez l’adresse e-mail ou écrivez-nous :', 'لم يصل شيء بعد دقيقة؟ تحقق من البريد أو راسلنا:', '¿Nada después de un minuto? Revisa el correo o escríbenos:'],
  'This code is not correct or has expired. Check it or ask for a new one.': ['Ce code est incorrect ou a expiré. Vérifiez-le ou demandez-en un nouveau.', 'هذا الرمز غير صحيح أو انتهت صلاحيته. تحقق منه أو اطلب رمزًا جديدًا.', 'Este código no es correcto o ha caducado. Revísalo o pide uno nuevo.'],
  'Choose a new password': ['Choisissez un nouveau mot de passe', 'اختر كلمة مرور جديدة', 'Elige una nueva contraseña'],
  'Make it one you use nowhere else.': ['Prenez-en un que vous n’utilisez nulle part ailleurs.', 'اختر كلمة لا تستعملها في أي مكان آخر.', 'Que sea una que no uses en ningún otro sitio.'],
  'Long enough': ['Assez long', 'طول كافٍ', 'Suficientemente larga'],
  'Save my password': ['Enregistrer mon mot de passe', 'حفظ كلمة المرور', 'Guardar mi contraseña'],
  'Your password is changed': ['Votre mot de passe est changé', 'تم تغيير كلمة المرور', 'Tu contraseña ha cambiado'],
  'Sign in with it from now on. Your other phones and computers are signed out.': ['Utilisez-le désormais pour vous connecter. Vos autres téléphones et ordinateurs sont déconnectés.', 'استعملها من الآن لتسجيل الدخول. تم تسجيل الخروج من هواتفك وحواسيبك الأخرى.', 'Úsala desde ahora para entrar. Tus otros móviles y ordenadores han cerrado sesión.'],
  'It was used already, or its hour is over. Ask for a new code on WhatsApp.': ['Il a déjà servi, ou son heure est passée. Demandez un nouveau code sur WhatsApp.', 'استُعمل من قبل أو انتهت ساعته. اطلب رمزًا جديدًا على واتساب.', 'Ya se usó o su hora ha pasado. Pide un código nuevo por WhatsApp.'],
  // The partner's door
  'Safar partner': ['Partenaire Safar', 'شريك سفر', 'Socio de Safar'],
  'Your private entrance to Safar': ['Votre entrée privée chez Safar', 'مدخلك الخاص إلى سفر', 'Tu entrada privada a Safar'],
  'Your business': ['Votre activité', 'نشاطك', 'Tu negocio'],
  'Requests, calendar and offer': ['Demandes, calendrier et offre', 'الطلبات والتقويم والعروض', 'Solicitudes, calendario y oferta'],
  'Every request with its dates, guests and price': ['Chaque demande avec ses dates, ses voyageurs et son prix', 'كل طلب مع تواريخه وضيوفه وسعره', 'Cada solicitud con sus fechas, viajeros y precio'],
  'Your answer reaches the traveller at once': ['Votre réponse parvient aussitôt au voyageur', 'يصل ردك إلى المسافر فورًا', 'Tu respuesta llega al viajero al momento'],
  'Your calendar and your offer in one place': ['Votre calendrier et votre offre au même endroit', 'تقويمك وعروضك في مكان واحد', 'Tu calendario y tu oferta en un solo lugar'],
  'Sign in to your partner space': ['Connectez-vous à votre espace partenaire', 'سجّل الدخول إلى فضاء الشركاء', 'Inicia sesión en tu espacio de socio'],
  'Write your email address and your password.': ['Écrivez votre adresse e-mail et votre mot de passe.', 'اكتب بريدك الإلكتروني وكلمة المرور.', 'Escribe tu correo electrónico y tu contraseña.'],
  'Your password': ['Votre mot de passe', 'كلمة المرور', 'Tu contraseña'],
  'Opening your space…': ['Ouverture de votre espace…', 'جارٍ فتح فضائك…', 'Abriendo tu espacio…'],
  'Not a partner yet?': ['Pas encore partenaire ?', 'لست شريكًا بعد؟', '¿Aún no eres socio?'],
  'Become a partner': ['Devenir partenaire', 'كن شريكًا', 'Hazte socio'],
  'Tell us what you offer, step by step': ['Dites-nous ce que vous proposez, étape par étape', 'أخبرنا بما تقدمه خطوة بخطوة', 'Cuéntanos lo que ofreces, paso a paso'],
  'Email or password is incorrect.': ['E-mail ou mot de passe incorrect.', 'البريد الإلكتروني أو كلمة المرور غير صحيحة.', 'El correo o la contraseña no son correctos.'],
  'Too many sign-in attempts. Try again in 15 minutes.': ['Trop de tentatives de connexion. Réessayez dans 15 minutes.', 'محاولات دخول كثيرة. حاول مجددًا بعد 15 دقيقة.', 'Demasiados intentos. Vuelve a intentarlo en 15 minutos.'],
  'This account is blocked. Contact Safar.': ['Ce compte est bloqué. Contactez Safar.', 'هذا الحساب محظور. تواصل مع سفر.', 'Esta cuenta está bloqueada. Contacta con Safar.'],
}

const COLUMN: Record<string, number> = { fr: 0, ar: 1, es: 2 }

/** `si('English text')` in the current language. */
export function useSi() {
  const { locale } = useDash()
  return useCallback((text: string, vars?: Record<string, string | number>) => {
    let out = TEXT[text]?.[COLUMN[locale] ?? -1] ?? moduleWord(locale, text) ?? text
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
    return out
  }, [locale])
}
