import cors from '@fastify/cors'
import type { FastifyInstance } from 'fastify'
import { env } from '../env.js'
import { publicWebOrigin } from '../lib/public-link.js'

export async function corsPlugin(app: FastifyInstance): Promise<void> {
  await app.register(cors, {
    // The site, plus the address used in WhatsApp links (this PC on the Wi-Fi in development).
    origin: [...new Set([env.WEB_ORIGIN, publicWebOrigin()])],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
}
