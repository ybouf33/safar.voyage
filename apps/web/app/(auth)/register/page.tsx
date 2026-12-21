import { redirect } from 'next/navigation'

/** Traveller sign-up lives on the traveller login page, with its WhatsApp code step. */
export default function RegisterPage() {
  redirect('/login/traveller?tab=signup')
}
