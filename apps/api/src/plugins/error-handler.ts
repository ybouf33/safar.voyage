import type { FastifyInstance } from 'fastify'
import { ZodError } from 'zod'

type HttpError = { statusCode?: number; name?: string; message?: string }

export async function errorHandlerPlugin(app: FastifyInstance): Promise<void> {
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: 'ValidationError',
        message: 'The request is invalid.',
        details: error.flatten(),
      })
    }

    const known = error as HttpError
    const status =
      typeof known.statusCode === 'number' && known.statusCode >= 400 && known.statusCode < 500
        ? known.statusCode
        : 500

    if (status >= 500) app.log.error(error)

    return reply.status(status).send({
      error: known.name || 'Error',
      message: status >= 500 ? 'Internal server error' : known.message || 'Request failed',
    })
  })

  app.setNotFoundHandler((_request, reply) =>
    reply.status(404).send({ error: 'NotFound', message: 'Route not found.' }),
  )
}
