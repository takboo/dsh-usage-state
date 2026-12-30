import { createHash, createHmac } from 'node:crypto'

import type { BalanceAmount, UsageMode, UsageReading } from '../../shared/types.ts'
import { toFiniteNumber } from './normalize.ts'
import { SourceError, type RequestInput, type UsageRequest, type UsageSource } from './types.ts'

/**
 * Volcengine (火山引擎) account balance, read from the Billing OpenAPI.
 *
 * This vendor is the odd one out among our sources: it authenticates with a
 * signed **Access Key / Secret Key pair**, not a bearer token, because its
 * OpenAPI predates the token convention the model vendors use. The pair is
 * declared as `credentialRefs` + `secretRefs` so the generic credential
 * pipeline resolves both halves.
 *
 * The API key that Ark inference uses (`VOLCES_API_KEY`) cannot read a balance —
 * it is scoped to model calls. A balance read needs the AK/SK from the console's
 * 「访问控制 → 密钥管理」.
 *
 * Signing is Volcengine's V4 (an AWS-SigV4-shaped scheme), verified against the
 * documented request shape for `QueryBalanceAcct`:
 *
 *   GET https://billing.volcengineapi.com/?Action=QueryBalanceAcct&Version=2022-01-01
 *   -> Result.{AvailableBalance, CashBalance, ArrearsBalance, FreezeAmount, Currency}
 *
 * Two details are easy to get wrong and both are load-bearing: the signed header
 * set for a GET omits `content-type` (there is no body), and the canonical query
 * must be sorted by key and RFC 3986 encoded — the exact string used for signing
 * is the one sent on the wire.
 */
const HOST = 'billing.volcengineapi.com'
const SERVICE = 'billing'
const REGION = 'cn-north-1'
const VERSION = '2022-01-01'
const ACTION = 'QueryBalanceAcct'
/** A GET carries no body, so `content-type` is not part of the signature. */
const SIGNED_HEADERS = 'host;x-content-sha256;x-date'

function hmacSha256(key: Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest()
}

function sha256Hex(data: string): string {
  return createHash('sha256').update(data, 'utf8').digest('hex')
}

/** RFC 3986 unreserved-only percent encoding over UTF-8 bytes. Exported for direct vector tests. */
export function uriEncode(input: string): string {
  let out = ''
  for (const byte of Buffer.from(input, 'utf8')) {
    const unreserved =
      (byte >= 0x41 && byte <= 0x5a) ||
      (byte >= 0x61 && byte <= 0x7a) ||
      (byte >= 0x30 && byte <= 0x39) ||
      byte === 0x2d || byte === 0x5f || byte === 0x2e || byte === 0x7e
    out += unreserved ? String.fromCharCode(byte) : `%${byte.toString(16).toUpperCase().padStart(2, '0')}`
  }
  return out
}

/** `2026-11-20T13:31:54.000Z` -> `20261120T133154Z` */
function xDateOf(now: number): string {
  return `${new Date(now).toISOString().replace(/[:-]/g, '').slice(0, 15)}Z`
}

export interface SignedBalanceRequest {
  /** Canonical query string; sent in the URL and used verbatim for signing. */
  query: string
  headers: Record<string, string>
}

/**
 * Build the signed GET for `QueryBalanceAcct`.
 *
 * `now` is injected rather than read from the clock so tests pin the signature
 * output; the request would otherwise differ on every run.
 */
export function signBalanceRequest(accessKey: string, secretKey: string, now: number): SignedBalanceRequest {
  const xDate = xDateOf(now)
  const shortDate = xDate.slice(0, 8)
  const payloadHash = sha256Hex('')
  const params: Array<[string, string]> = [
    ['Action', ACTION],
    ['Version', VERSION],
  ]
  const query = params
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${uriEncode(key)}=${uriEncode(value)}`)
    .join('&')
  const canonicalHeaders = `host:${HOST}\nx-content-sha256:${payloadHash}\nx-date:${xDate}\n`
  const canonicalRequest = ['GET', '/', query, canonicalHeaders, SIGNED_HEADERS, payloadHash].join('\n')
  const credentialScope = `${shortDate}/${REGION}/${SERVICE}/request`
  const stringToSign = ['HMAC-SHA256', xDate, credentialScope, sha256Hex(canonicalRequest)].join('\n')
  const kDate = hmacSha256(Buffer.from(secretKey, 'utf8'), shortDate)
  const kRegion = hmacSha256(kDate, REGION)
  const kService = hmacSha256(kRegion, SERVICE)
  const kSigning = hmacSha256(kService, 'request')
  const signature = hmacSha256(kSigning, stringToSign).toString('hex')
  return {
    query,
    headers: {
      host: HOST,
      'x-date': xDate,
      'x-content-sha256': payloadHash,
      authorization: `HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${SIGNED_HEADERS}, Signature=${signature}`,
    },
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/** Error codes that mean "this AK/SK pair is wrong", not "the endpoint failed". */
const AUTH_CODES = /auth|signature|accessdenied|forbidden|credential|accesskey|skewed|expired/i

export const volcengine: UsageSource = {
  id: 'volcengine',
  displayName: 'Volcengine 火山引擎',
  modes: ['api'],
  /** The Access Key is the primary half; the Secret Key arrives via `secretRefs`. */
  credentialRefs: () => ['VOLC_ACCESS_KEY'],
  secretRefs: () => ['VOLC_SECRET_KEY'],
  defaultBaseUrl: () => `https://${HOST}`,
  /** Signing is bound to the official billing host; user `baseUrl` is ignored. */
  fixedBaseUrl: true,

  request(input: RequestInput): UsageRequest {
    const accessKey = input.apiKey.trim()
    const secretKey = (input.secret ?? '').trim()
    if (accessKey === '' || secretKey === '') {
      throw new SourceError('config', 'volcengine needs an Access Key and Secret Key pair (VOLC_ACCESS_KEY / VOLC_SECRET_KEY)')
    }
    const signed = signBalanceRequest(accessKey, secretKey, input.now ?? Date.now())
    return { url: `https://${HOST}/?${signed.query}`, headers: signed.headers, redirect: 'error' }
  },

  parse(payload: unknown, _mode: UsageMode): UsageReading {
    const root = asRecord(payload)
    if (root === undefined) throw new SourceError('parse', 'volcengine balance response is not a JSON object')

    // This API reports failures inside an HTTP 200 body, so the envelope has to be
    // inspected before any field is read; otherwise a bad key reads as "no balance".
    const envelope = asRecord(asRecord(root.ResponseMetadata)?.Error)
    const rawCode = envelope?.Code
    if (envelope !== undefined && typeof rawCode === 'string' && rawCode.trim() !== '') {
      // Never echo server `Message` into RPC errors: it can quote request fields.
      // Only carry a bounded, whitelist-validated error code.
      const code = /^[A-Za-z0-9._-]{1,64}$/.test(rawCode.trim()) ? rawCode.trim() : 'Error'
      const kind = AUTH_CODES.test(code) ? 'auth' : 'http'
      throw new SourceError(kind, `volcengine ${code}`)
    }

    const result = asRecord(root.Result) ?? root
    const available = toFiniteNumber(result.AvailableBalance)
    const cash = toFiniteNumber(result.CashBalance)
    const amount = available ?? cash
    if (amount === undefined) {
      throw new SourceError('parse', 'volcengine balance response contains no Result.AvailableBalance')
    }
    const currency = typeof result.Currency === 'string' && result.Currency.trim() !== '' ? result.Currency.trim() : 'CNY'
    const balance: BalanceAmount = { amount, currency }
    // CashBalance is the real-money portion; it is only a meaningful split when it
    // differs from the usable total (the rest is granted credit minus freezes).
    if (cash !== undefined && cash !== amount) balance.toppedUp = cash
    return { balances: [balance], windows: [] }
  },
}
