import { publicLink } from '../../lib/public-link.js'
import { enqueueWhatsapp } from '../whatsapp/outbox.js'
import { blocks, oneLine, type WaLocale } from '../whatsapp/words.js'

export type CodePurpose = 'signup' | 'reset'

type Words = { code: string; for: Record<CodePurpose, string>; keep: string; welcome: string; space: string; changed: string; notYou: string }

const TEXT: Record<WaLocale, Words> = {
  en: {
    code: '*{code}* is your Safar code',
    for: { signup: '👤 To create your account', reset: '🔑 To choose a new password' },
    keep: '⏱️ Valid 10 minutes. Never share it.',
    welcome: '👋 Welcome to Safar, *{name}*!',
    space: 'Your account is open. Your trips are here:',
    changed: '🔒 *Your Safar password was changed*',
    notYou: 'It was not you? Choose a new one now:',
  },
  fr: {
    code: '*{code}* est votre code Safar',
    for: { signup: '👤 Pour créer votre compte', reset: '🔑 Pour choisir un nouveau mot de passe' },
    keep: '⏱️ Valable 10 minutes. Ne le partagez jamais.',
    welcome: '👋 Bienvenue chez Safar, *{name}* !',
    space: 'Votre compte est ouvert. Vos voyages sont ici :',
    changed: '🔒 *Votre mot de passe Safar a été changé*',
    notYou: 'Ce n’était pas vous ? Choisissez-en un nouveau :',
  },
  es: {
    code: '*{code}* es tu código de Safar',
    for: { signup: '👤 Para crear tu cuenta', reset: '🔑 Para elegir una nueva contraseña' },
    keep: '⏱️ Válido 10 minutos. No lo compartas nunca.',
    welcome: '👋 ¡Te damos la bienvenida a Safar, *{name}*!',
    space: 'Tu cuenta está abierta. Tus viajes están aquí:',
    changed: '🔒 *Tu contraseña de Safar ha cambiado*',
    notYou: '¿No has sido tú? Elige una nueva:',
  },
  ar: {
    code: '*{code}* هو رمزك في سفر',
    for: { signup: '👤 لإنشاء حسابك', reset: '🔑 لاختيار كلمة مرور جديدة' },
    keep: '⏱️ صالح لمدة 10 دقائق. لا تشاركه مع أي شخص.',
    welcome: '👋 مرحبًا بك في سفر، *{name}*!',
    space: 'حسابك مفتوح. رحلاتك هنا:',
    changed: '🔒 *تم تغيير كلمة المرور في سفر*',
    notYou: 'لست أنت؟ اختر كلمة مرور جديدة:',
  },
}

/**
 * The code comes first and is the only long number, so the notification shows it whole and phones
 * that find codes by themselves can offer to copy it. The page also takes the whole message when pasted.
 */
export function codeMessage(code: string, purpose: CodePurpose, locale: WaLocale): string {
  const t = TEXT[locale]
  return `${t.code.replace('{code}', code)}\n\n${t.for[purpose]}\n${t.keep}`
}

type Person = { phone: string | null; name: string; role: 'traveller' | 'partner' | 'admin' }

async function tell(person: Person, message: string): Promise<void> {
  if (!person.phone) return
  try {
    await enqueueWhatsapp({ toNumber: person.phone, message, kind: person.role === 'partner' ? 'partner' : 'client' })
  } catch (error) {
    console.error('account message could not be queued', error)
  }
}

export const tellWelcome = (person: Person, locale: WaLocale) =>
  tell(person, blocks(TEXT[locale].welcome.replace('{name}', () => oneLine(person.name, 60)), `${TEXT[locale].space}\n${publicLink('/me')}`))

export const tellPasswordChanged = (person: Person, locale: WaLocale) =>
  tell(person, blocks(TEXT[locale].changed, `${TEXT[locale].notYou}\n${publicLink(`/${locale}/forgot${person.role === 'partner' ? '?for=partner' : ''}`)}`))
