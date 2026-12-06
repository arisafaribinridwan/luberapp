import { beforeEach, describe, expect, it, vi } from 'vitest'

const values = new Map<string, string>()
const counts = new Map<string, number>()
let redisUnavailable = false

class FakeRedis {
  on() { return this }

  async get(key: string) {
    if (redisUnavailable) throw new Error('connect ECONNREFUSED')
    return values.get(key) ?? null
  }

  async set(key: string, value: string, ...args: string[]) {
    if (args.includes('NX') && values.has(key)) {
      return null
    }
    values.set(key, value)
    return 'OK'
  }

  async incr(key: string) {
    const value = (counts.get(key) ?? 0) + 1
    counts.set(key, value)
    return value
  }

  async expire() { return 1 }
  async del(key: string) {
    values.delete(key)
    return 1
  }
}

vi.mock('ioredis', () => ({ default: FakeRedis }))

describe('transaction Redis contract', () => {
  beforeEach(() => {
    values.clear()
    counts.clear()
    redisUnavailable = false
    vi.stubGlobal('useRuntimeConfig', () => ({ redisUrl: 'redis://test' }))
  })

  it('menyimpan hasil idempotensi dan tidak menjalankan operasi kedua kali', async () => {
    const { executeIdempotentTransaction } = await import('../server/services/transaction-redis-service')
    const operation = vi.fn(async () => ({ id: 'tx-1', txType: 'HIBAH_MASUK' as const, amount: 1, txDate: '2026-01-01', description: 'x', createdById: 'u1', attachmentUrl: '/api/attachments/a' }))
    const first = await executeIdempotentTransaction('u1', 'key-a', 'fingerprint-a', operation)
    const second = await executeIdempotentTransaction('u1', 'key-a', 'fingerprint-a', operation)
    expect(second).toEqual(first)
    expect(operation).toHaveBeenCalledTimes(1)
    await expect(executeIdempotentTransaction('u1', 'key-a', 'fingerprint-b', operation)).rejects.toMatchObject({ statusCode: 409 })
  })

  it('membatasi sepuluh request per menit per user', async () => {
    const { enforceTransactionRateLimit } = await import('../server/services/transaction-redis-service')
    for (let index = 0; index < 10; index++) await enforceTransactionRateLimit('u-rate')
    await expect(enforceTransactionRateLimit('u-rate')).rejects.toMatchObject({ statusCode: 429 })
  })

  it('tetap menjalankan transaksi sekali saat Redis tidak tersedia', async () => {
    redisUnavailable = true
    const { executeIdempotentTransaction } = await import('../server/services/transaction-redis-service')
    const operation = vi.fn(async () => 'saved')

    await expect(executeIdempotentTransaction('u1', 'key-unavailable', 'fingerprint', operation)).resolves.toBe('saved')
    expect(operation).toHaveBeenCalledTimes(1)
  })

  it('meneruskan kegagalan penyimpanan tanpa mengubahnya menjadi error Redis', async () => {
    const { executeIdempotentTransaction } = await import('../server/services/transaction-redis-service')
    const operation = vi.fn(async () => {
      throw new Error('database insert failed')
    })

    await expect(executeIdempotentTransaction('u1', 'key-error', 'fingerprint', operation)).rejects.toThrow('database insert failed')
    expect(operation).toHaveBeenCalledTimes(1)
  })
})
