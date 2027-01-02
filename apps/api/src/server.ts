import { buildApp } from './app.js'
import { env } from './env.js'
import { startDirectSync } from './modules/channels/direct.js'
import { startCalendarSync } from './modules/channels/sync.js'
import { startQuoteRefresh } from './modules/currency/quotes.js'
import { startMornings } from './modules/plans/push.js'
import { expireStaleItems } from './modules/plans/planner.js'
import { startWhatsappKeepAlive } from './modules/whatsapp/openwa.js'
import { startWhatsappOutbox } from './modules/whatsapp/outbox.js'

const app = await buildApp()

// 24-hour target is enforced by a background sweep as well as on read.
const expiryTimer = setInterval(() => {
  void expireStaleItems().catch((error) => app.log.error(error))
}, 60_000)
expiryTimer.unref?.()

try {
  await app.listen({ port: env.API_PORT, host: env.API_HOST })
  // Keep the linked WhatsApp session alive from boot, not only when an admin opens the panel.
  startWhatsappKeepAlive()
  // What partners wrote in their own currency is counted in euros again as the rates move.
  startQuoteRefresh(app.log)
  // What partners sold on Airbnb and Booking.com closes the same nights here.
  startCalendarSync(app.log)
  // Those connected with a login: their reservations come in, free nights and prices go out.
  startDirectSync(app.log)
  // Travellers on their trip read each morning what the day holds.
  startMornings(app.log)
  // Partner requests and other queued messages leave one by one, oldest first.
  startWhatsappOutbox(app.log)
} catch (error) {
  app.log.error(error)
  process.exit(1)
}
