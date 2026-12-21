export function httpError(statusCode: number, name: string, message: string): Error {
  const error = new Error(message) as Error & { statusCode: number }
  error.statusCode = statusCode
  error.name = name
  return error
}
