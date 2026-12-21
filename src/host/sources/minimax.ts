import type { QuotaWindow, UsageMode, UsageReading } from '../../shared/types.ts'
import { clampPercent, normalizeBaseUrl, normalizeResetAt, toFiniteNumber } from './normalize.ts'
import { SourceError, type RequestInput, type UsageRequest, type UsageSource } from './types.ts'

/**
 * MiniMax's official CLI selects one usage endpoint from the resolved key:
 * `sk-api-` keys read the pay-as-you-go wallet, every other key reads the
 * M Plan / Token Plan windows. Probing both with one credential is never needed.
 * https://platform.minimax.cn/docs/m-plan/usage-rules
 * https://github.com/MiniMax-AI/cli/blob/main/src/client/endpoints.ts
 */
const CN_BASE_URL = 'https://api.minimax.cn'
const GLOBAL_BASE_URL = 'https://api.minimax.io'
const QUOTA_PATH = '/backend/account/token_plan/remains_percent'
const LEGACY_QUOTA_PATH = '/v1/token_plan/remains'
const BALANCE_PATH = '/account/query_balance'

// 1004: "login fail" returned for missing/rejected keys on live MiniMax endpoints (PR #45).
const AUTH_CODES = new Set([1003, 1004, 1016])
const WINDOW_MAX_SECONDS = { '5h': 5 * 3600, '7d': 7 * 24 * 3600 } as const

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function isPayAsYouGoKey(apiKey: string): boolean {
  return apiKey.trim().startsWith('sk-api-')
}

function isMiniMaxHost(hostname: string): boolean {
  return /(^|\.)(minimax\.(cn|io)|minimaxi\.com)$/i.test(hostname)
}

/**
 * pi-ai's built-in routes declare `https://api.minimax.io/anthropic` and
 * `https://api.minimaxi.com/anthropic`. MiniMax's account endpoints live at the
 * region root, not under the Anthropic protocol prefix.
 */
function regionRoot(baseUrl: string | undefined): string | undefined {
  const normalized = normalizeBaseUrl(baseUrl)
  if (normalized === undefined) return undefined
  const withoutAnthropic = normalized.replace(/\/anthropic$/i, '')
  try {
    const url = new URL(withoutAnthropic)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return withoutAnthropic
    if (url.hostname === 'api.minimaxi.com' || url.hostname === 'www.minimaxi.com') return CN_BASE_URL
    if (/(^|\.)minimax\.io$/i.test(url.hostname)) return GLOBAL_BASE_URL
    if (/(^|\.)minimax\.cn$/i.test(url.hostname)) return CN_BASE_URL
  } catch {
    return withoutAnthropic
  }
  return withoutAnthropic
}

function regionCurrency(baseUrl: string | undefined): 'CNY' | 'USD' {
  try {
    return new URL(baseUrl ?? '').hostname.endsWith('.minimax.io') ? 'USD' : 'CNY'
  } catch {
    return 'CNY'
  }
}

function requestsAt(root: string, apiKey: string): UsageRequest[] {
  const headers = { authorization: `Bearer ${apiKey}`, accept: 'application/json' }
  if (isPayAsYouGoKey(apiKey)) {
    return [{ url: `${root}${BALANCE_PATH}`, headers, redirect: 'error' }]
  }
  return [
    { url: `${root}${QUOTA_PATH}`, headers, redirect: 'error' },
    { url: `${root}${LEGACY_QUOTA_PATH}`, headers, redirect: 'error' },
  ]
}

/** MiniMax percentages are already 0–100 (`"8%"`, `8`, `0.5` = 0.5%), never 0–1 ratios. */
function percentPoints(value: unknown): number | undefined {
  const raw = typeof value === 'string' ? value.trim().replace(/%$/, '').trim() : value
  const parsed = toFiniteNumber(raw)
  return parsed === undefined || parsed < 0 ? undefined : clampPercent(parsed)
}

/**
 * Window end: an absolute `end_time` / `weekly_end_time` when present, else `now`
 * plus `remains_time` / `weekly_remains_time`. Live payloads report milliseconds
 * while older docs/clients use seconds, so a countdown larger than the window
 * itself in seconds is read as milliseconds.
 */
function resetsAtOf(
  row: Record<string, unknown>,
  id: '5h' | '7d',
  now: number | undefined,
): number | undefined {
  const end = normalizeResetAt(row[id === '5h' ? 'end_time' : 'weekly_end_time'])
  if (end !== undefined) return end
  const remains = toFiniteNumber(row[id === '5h' ? 'remains_time' : 'weekly_remains_time'])
  if (remains === undefined || remains <= 0 || now === undefined || !Number.isFinite(now)) return undefined
  return Math.round(now + (remains > WINDOW_MAX_SECONDS[id] ? remains : remains * 1000))
}

function windowFrom(
  row: Record<string, unknown>,
  prefix: 'current_interval' | 'current_weekly',
  id: '5h' | '7d',
  now: number | undefined,
): QuotaWindow | undefined {
  const status = toFiniteNumber(row[`${prefix}_status`])
  // 3 means the tier has no such window (e.g. Scale's missing 5h cap).
  if (status === 3) return undefined

  const used = percentPoints(row[`${prefix}_used_percent`])
  const remaining = percentPoints(row[`${prefix}_remaining_percent`])
  let usedPercent = used ?? (remaining === undefined ? undefined : clampPercent(100 - remaining))

  if (usedPercent === undefined) {
    const total = toFiniteNumber(row[`${prefix}_total_count`])
    const count = toFiniteNumber(row[`${prefix}_usage_count`])
    if (total !== undefined && total > 0 && count !== undefined && count >= 0 && count <= total) {
      // Without an explicit percentage, the official CLI reads legacy counts as remaining.
      usedPercent = clampPercent(((total - count) / total) * 100)
    } else if (status === 2) {
      usedPercent = 100
    }
  }

  if (usedPercent === undefined) return undefined
  const resetsAt = resetsAtOf(row, id, now)
  return resetsAt === undefined ? { id, usedPercent } : { id, usedPercent, resetsAt }
}

function rejectErrorEnvelope(root: Record<string, unknown>): void {
  const baseResp = asRecord(root.base_resp)
  const code = toFiniteNumber(baseResp?.status_code)
  if (code !== undefined && code !== 0) {
    const message = typeof baseResp?.status_msg === 'string' && baseResp.status_msg.trim() !== ''
      ? baseResp.status_msg.trim()
      : `MiniMax error ${code}`
    throw new SourceError(AUTH_CODES.has(code) ? 'auth' : 'http', message)
  }
  const error = asRecord(root.error)
  if (error !== undefined) {
    const errorCode = toFiniteNumber(error.code)
    const message = typeof error.message === 'string' && error.message.trim() !== ''
      ? error.message.trim()
      : `MiniMax error ${errorCode ?? 'unknown'}`
    throw new SourceError(errorCode !== undefined && AUTH_CODES.has(errorCode) ? 'auth' : 'http', message)
  }
}

function parseMiniMax(payload: unknown, input?: RequestInput): UsageReading {
  const root = asRecord(payload)
  if (root === undefined) throw new SourceError('parse', 'MiniMax response is not a JSON object')
  rejectErrorEnvelope(root)

  const data = asRecord(root.data)
  const amount = toFiniteNumber(root.available_amount ?? data?.available_amount)
  if (amount !== undefined) {
    const rawCurrency = root.currency ?? data?.currency
    const currency = typeof rawCurrency === 'string' && rawCurrency.trim() !== ''
      ? rawCurrency.trim().toUpperCase()
      : regionCurrency(input?.baseUrl)
    return { balances: [{ amount, currency }], windows: [] }
  }

  const remains = Array.isArray(root.model_remains)
    ? root.model_remains
    : Array.isArray(data?.model_remains) ? data.model_remains : undefined
  if (remains !== undefined) {
    const rows = remains.map(asRecord).filter((row): row is Record<string, unknown> => row !== undefined)
    // M Plan and Token Plan both publish the shared pool as `general`.
    const row = rows.find(candidate => candidate.model_name === 'general') ?? rows[0]
    if (row !== undefined) {
      const windows = [
        windowFrom(row, 'current_interval', '5h', input?.now),
        windowFrom(row, 'current_weekly', '7d', input?.now),
      ].filter((window): window is QuotaWindow => window !== undefined)
      if (windows.length > 0) return { balances: [], windows }
    }
  }

  throw new SourceError('parse', 'MiniMax response contains no usable balance or quota window')
}

export const minimax: UsageSource = {
  id: 'minimax',
  displayName: 'MiniMax',
  modes: ['coding-plan'],

  credentialRefs: () => ['MINIMAX_CN_API_KEY', 'MINIMAX_API_KEY'],

  defaultBaseUrl: () => CN_BASE_URL,

  request(input: RequestInput): UsageRequest {
    return requestsAt(regionRoot(input.baseUrl) ?? CN_BASE_URL, input.apiKey)[0]!
  },

  fallbackRequests(input: RequestInput): readonly UsageRequest[] {
    const primaryRoot = regionRoot(input.baseUrl) ?? CN_BASE_URL
    const requests = requestsAt(primaryRoot, input.apiKey)
    const sameOrigin = requests.slice(1)
    if (input.pinnedBaseUrl === true) return sameOrigin

    const host = (() => {
      if (input.baseUrl === undefined || input.baseUrl.trim() === '') return undefined
      try { return new URL(input.baseUrl).hostname } catch { return null }
    })()
    // An unparseable or third-party custom endpoint never mirrors to official regions.
    if (host === null || (host !== undefined && !isMiniMaxHost(host))) return []
    // A declared provider endpoint already names its region; only an undeclared
    // endpoint needs the sibling official region as a mirror.
    if (host !== undefined) return sameOrigin

    const mirrorRoot = primaryRoot === GLOBAL_BASE_URL ? CN_BASE_URL : GLOBAL_BASE_URL
    const seen = new Set([requests[0]!.url])
    return [...sameOrigin, ...requestsAt(mirrorRoot, input.apiKey)].filter(request => {
      if (seen.has(request.url)) return false
      seen.add(request.url)
      return true
    })
  },

  parse(payload: unknown, _mode: UsageMode, input?: RequestInput): UsageReading {
    return parseMiniMax(payload, input)
  },
}
