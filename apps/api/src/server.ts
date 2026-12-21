import { buildApp } from './app.js'
import { env } from './env.js'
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
  // Partner requests and other queued messages leave one by one, oldest first.
  startWhatsappOutbox(app.log)
} catch (error) {
  app.log.error(error)
  process.exit(1)
}
