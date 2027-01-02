import Fastify, { type FastifyInstance } from 'fastify'
import { adminHubModule } from './modules/admin/hub.js'
import { adminModule } from './modules/admin/index.js'
import { authModule } from './modules/auth/index.js'
import { channelsModule } from './modules/channels/index.js'
import { catalogModule } from './modules/catalog/index.js'
import { flightsModule } from './modules/flights/index.js'
import { geoModule } from './modules/geo/index.js'
import { healthModule } from './modules/health/index.js'
import { mediaFilesModule, mediaModule } from './modules/media/index.js'
import { meModule } from './modules/me/index.js'
import { partnerAnswerModule } from './modules/partner/answer.js'
import { partnerModule } from './modules/partner/index.js'
import { plansModule } from './modules/plans/index.js'
import { trainsModule } from './modules/trains/index.js'
import { ratesModule } from './modules/rates/index.js'
import { operationsModule } from './modules/operations/index.js'
import { partnersModule } from './modules/partners/index.js'
import { whatsappModule } from './modules/whatsapp/index.js'
import { currencyModule } from './modules/currency/index.js'
import { adminLogPlugin } from './plugins/admin-log.js'
import { corsPlugin } from './plugins/cors.js'
import { markChanged } from './modules/channels/direct.js'
import { csrfPlugin } from './plugins/csrf.js'
import { errorHandlerPlugin } from './plugins/error-handler.js'
import { sessionPlugin } from './plugins/session.js'
import { swaggerPlugin } from './plugins/swagger.js'

/** Builds the Fastify instance without listening. Shared by server.ts and the API tests. */
export async function buildApp(options: { logger?: boolean } = {}): Promise<FastifyInstance> {
  const app = Fastify({ logger: options.logger ?? true, trustProxy: true })

  app.decorateRequest('user', null)
  app.decorateRequest('csrfToken', '')

  await errorHandlerPlugin(app)
  await corsPlugin(app)
  await sessionPlugin(app)
  await csrfPlugin(app)
  await adminLogPlugin(app)
  await swaggerPlugin(app)

  // Whatever was just changed may have sold, freed or repriced a night that other sites show.
  app.addHook('onResponse', async (request, reply) => {
    if (request.method !== 'GET' && request.method !== 'HEAD' && reply.statusCode < 400) markChanged()
  })

  await app.register(healthModule, { prefix: '/v1' })
  await app.register(authModule, { prefix: '/v1' })
  await app.register(meModule, { prefix: '/v1' })
  await app.register(catalogModule, { prefix: '/v1' })
  await app.register(geoModule, { prefix: '/v1' })
  await app.register(flightsModule, { prefix: '/v1' })
  await app.register(trainsModule, { prefix: '/v1' })
  await app.register(ratesModule, { prefix: '/v1' })
  await app.register(currencyModule, { prefix: '/v1' })
  await app.register(mediaModule, { prefix: '/v1' })
  await app.register(mediaFilesModule)
  await app.register(plansModule, { prefix: '/v1' })
  await app.register(partnerModule, { prefix: '/v1' })
  await app.register(channelsModule, { prefix: '/v1' })
  await app.register(partnerAnswerModule, { prefix: '/v1' })
  await app.register(partnersModule, { prefix: '/v1' })
  await app.register(adminModule, { prefix: '/v1' })
  await app.register(adminHubModule, { prefix: '/v1' })
  await app.register(operationsModule, { prefix: '/v1' })
  await app.register(whatsappModule, { prefix: '/v1' })

  return app
}
