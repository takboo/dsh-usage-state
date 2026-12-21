import type { UsageMode, UsageReading } from '../../shared/types.ts'
import { normalizeBaseUrl, toFiniteNumber } from './normalize.ts'
import { SourceError, type RequestInput, type UsageRequest, type UsageSource } from './types.ts'

/**
 * RouterHub's documented read-only wallet endpoint:
 * https://routerhub.si/docs#reseller-balance
 * `GET /v1/balance` -> `{ "currency": "USD", "available_cents": 1367 }`
 * `available_cents` is the wallet's spendable balance in whole cents.
 */
const DEFAULT_BASE_URL = 'https://routerhub.si'
const BALANCE_PATH = '/v1/balance'

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function parseRouterHubBalance(payload: unknown): UsageReading {
  const root = asRecord(payload)
  if (root === undefined) throw new SourceError('parse', 'RouterHub balance response is not a JSON object')

  const error = asRecord(root.error)
  if (error !== undefined) {
    const code = typeof error.code === 'string' ? error.code : ''
    const message = typeof error.message === 'string' && error.message.trim() !== ''
      ? error.message.trim()
      : `RouterHub error ${code || 'unknown'}`
    throw new SourceError(code === 'unauthorized' || code === 'invalid_api_key' ? 'auth' : 'http', message)
  }

  const cents = toFiniteNumber(root.available_cents)
  if (cents === undefined || cents < 0) {
    throw new SourceError('parse', 'RouterHub balance response contains no usable available_cents')
  }
  const currency = typeof root.currency === 'string' && root.currency.trim() !== ''
    ? root.currency.trim().toUpperCase()
    : 'USD'
  return { balances: [{ amount: cents / 100, currency }], windows: [] }
}

export const routerhub: UsageSource = {
  id: 'routerhub',
  displayName: 'RouterHub',
  modes: ['api'],

  credentialRefs: () => ['ROUTERHUB_API_KEY'],

  defaultBaseUrl: () => DEFAULT_BASE_URL,

  request(input: RequestInput): UsageRequest {
    const base = normalizeBaseUrl(input.baseUrl) ?? DEFAULT_BASE_URL
    return {
      url: `${base}${BALANCE_PATH}`,
      headers: {
        authorization: `Bearer ${input.apiKey}`,
        accept: 'application/json',
      },
      redirect: 'error',
    }
  },

  parse(payload: unknown, _mode: UsageMode): UsageReading {
    return parseRouterHubBalance(payload)
  },
}
