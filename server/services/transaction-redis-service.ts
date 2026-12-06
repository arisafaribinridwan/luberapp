import Redis from 'ioredis'
import { createHash } from 'node:crypto'
import { createError } from 'h3'

const RESULT_TTL_SECONDS = 24 * 60 * 60
const LOCK_TTL_SECONDS = 60
const RATE_LIMIT = 10
const RATE_WINDOW_SECONDS = 60
let client: Redis | undefined

function redisUnavailableError(code: 'REDIS_NOT_CONFIGURED' | 'REDIS_UNAVAILABLE'): ReturnType<typeof createError> {
  return createError({
    statusCode: 503,
    statusMessage: code === 'REDIS_NOT_CONFIGURED'
      ? 'Idempotensi transaksi belum dikonfigurasi'
      : 'Layanan idempotensi transaksi tidak tersedia',
    data: { code }
  })
}

function redisClient(): Redis {
  const url = String(useRuntimeConfig().redisUrl || '').trim()
  if (!url) throw redisUnavailableError('REDIS_NOT_CONFIGURED')
  if (!client) {
    client = new Redis(url, { maxRetriesPerRequest: 1, enableOfflineQueue: false })
    client.on('error', () => console.error('[transaction] Redis unavailable'))
  }
  return client
}

async function redisCall<T>(operation: (redis: Redis) => Promise<T>): Promise<T> {
  try {
    return await operation(redisClient())
  } catch (error) {
    if (error && typeof error === 'object' && ('statusCode' in error || 'data' in error)) throw error
    client = undefined
    throw redisUnavailableError('REDIS_UNAVAILABLE')
  }
}

function isRedisUnavailable(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false
  const value = error as { data?: { code?: unknown } }
  return value.data?.code === 'REDIS_NOT_CONFIGURED' || value.data?.code === 'REDIS_UNAVAILABLE'
}

export function transactionFingerprint(input: unknown): string {
  return createHash('sha256').update(JSON.stringify(input)).digest('hex')
}

type StoredResult<T> = { fingerprint: string, result: T }

export async function enforceTransactionRateLimit(actorId: string): Promise<void> {
  const key = `luber:transaction:rate:${actorId}`
  let count: number
  try {
    count = await redisCall(async (redis) => {
      const value = await redis.incr(key)
      if (value === 1) await redis.expire(key, RATE_WINDOW_SECONDS)
      return value
    })
  } catch (error) {
    if (isRedisUnavailable(error)) return
    throw error
  }
  if (count > RATE_LIMIT) throw createError({ statusCode: 429, statusMessage: 'Batas transaksi 10 request per menit telah tercapai', data: { code: 'TRANSACTION_RATE_LIMITED' } })
}

export async function executeIdempotentTransaction<T>(actorId: string, key: string, fingerprint: string, operation: () => Promise<T>): Promise<T> {
  const resultKey = `luber:transaction:result:${actorId}:${key}`
  const lockKey = `luber:transaction:lock:${actorId}:${key}`
  let redis: Redis

  try {
    redis = redisClient()
    const stored = await redisCall(current => current.get(resultKey))
    if (stored) {
      const value = JSON.parse(stored) as StoredResult<T>
      if (value.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
      return value.result as T
    }

    const locked = await redisCall(current => current.set(lockKey, fingerprint, 'EX', LOCK_TTL_SECONDS, 'NX'))
    if (locked !== 'OK') {
      for (let attempt = 0; attempt < 20; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 50))
        const completed = await redisCall(current => current.get(resultKey))
        if (completed) {
          const value = JSON.parse(completed) as StoredResult<T>
          if (value.fingerprint !== fingerprint) throw createError({ statusCode: 409, statusMessage: 'Idempotency-Key sudah digunakan untuk payload berbeda', data: { code: 'IDEMPOTENCY_KEY_REUSED' } })
          return value.result as T
        }
      }
      throw createError({ statusCode: 409, statusMessage: 'Permintaan dengan Idempotency-Key yang sama sedang diproses', data: { code: 'IDEMPOTENCY_IN_PROGRESS' } })
    }
  } catch (error) {
    // The database repository also reserves the idempotency key atomically.
    // Redis is an optimization for rate limiting and fast duplicate responses.
    if (isRedisUnavailable(error)) return operation()
    throw error
  }

  try {
    const result = await operation()
    try {
      await redis.set(resultKey, JSON.stringify({ fingerprint, result } satisfies StoredResult<T>), 'EX', RESULT_TTL_SECONDS)
    } catch (error) {
      console.error('[transaction] idempotency result cache failed after commit', error instanceof Error ? error.message : 'unknown error')
    }
    return result
  } finally {
    try {
      await redis.del(lockKey)
    } catch (error) {
      console.error('[transaction] idempotency lock cleanup failed', error instanceof Error ? error.message : 'unknown error')
    }
  }
}
