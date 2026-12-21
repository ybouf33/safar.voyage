import cors from '@fastify/cors'
import type { FastifyInstance } from 'fastify'
import { env } from '../env.js'

export async function corsPlugin(app: FastifyInstance): Promise<void> {
  await app.register(cors, {
    origin: [env.WEB_ORIGIN],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
  })
}
