/** Public identity of the site, in one place so copy never drifts between domains. */
export const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://safar.paloza.shop').replace(/\/$/, '')

/** Where travellers write to a human. Override per deployment; defaults to the live domain. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? 'hello@safar.paloza.shop'
