export function createError(input: { statusCode: number, statusMessage: string, data?: unknown }): Error & typeof input {
  const error = new Error(input.statusMessage) as Error & typeof input
  Object.assign(error, input)
  return error
}
