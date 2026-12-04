import type { QuotaWindow, UsageMode, UsageReading } from '../../shared/types.ts'
import { clampPercent, normalizeBaseUrl, normalizeResetAt, toFiniteNumber } from './normalize.ts'
import { SourceError, type RequestInput, type UsageRequest, type UsageSource } from './types.ts'

/**
 * MiniMax M Plan (Token Plan / Coding Plan) remaining quota.
 *
 * Official contract (platform.minimax.cn/docs/m-plan/faq, checked 2026-12-04):
 *   GET https://www.minimax.cn/v1/token_plan/remains   Authorization: Bearer <订阅 Key>
 * The same document is served on the international site with host www.minimax.io; the
 * older mainland host www.minimaxi.com and the legacy path
 * `/v1/api/openplatform/coding_plan/remains` are kept as fallbacks because several
 * community clients (CodexBar, openclaw, dsh-cost-meter) still read them.
 *
 * Unlike z.ai, the quota hosts are NOT the inference hosts a DSH provider declares
 * (api.minimaxi.com / api.minimax.io / …/anthropic). A provider endpoint is therefore
 * ignored unless the user pinned a quota host on purpose, and the key is only ever sent
 * to the official quota hosts.
 *
 * Payload shape (field names verified against CodexBar's MiniMaxTokenPlanModels and the
 * MiniMax usage skill; see docs/adapters.md):
 *   { base_resp: { status_code: 0 }, model_remains: [ {
 *       model_name: 'general',                 // text models; 'video' etc. are other pools
 *       current_interval_remaining_percent,    // 0..100 REMAINING (current protocol)
 *       current_weekly_remaining_percent,
 *       remains_time, weekly_remains_time,     // countdown until the window resets; ms in the live payload
 *       end_time, weekly_end_time,             // epoch ms of the window end
 *       current_interval_status, current_weekly_status,  // 0 inactive 1 active 2 exhausted 3 unlimited
 *       current_interval_total_count, current_interval_usage_count,  // legacy counts
 *   } ] }
 * Failures arrive as HTTP 200 with base_resp.status_code != 0; 1004 is "login fail"
 * for a missing or rejected key (probe without credentials, 2026-12-04).
 */

const CN_BASE_URL = 'https://www.minimax.cn'
const LEGACY_CN_BASE_URL = 'https://www.minimaxi.com'
const GLOBAL_BASE_URL = 'https://www.minimax.io'
const QUOTA_PATH = '/v1/token_plan/remains'
const LEGACY_QUOTA_PATH = '/v1/api/openplatform/coding_plan/remains'

/** Only these origins receive the key unless the user pinned an endpoint themselves. */
const QUOTA_HOSTS = new Set([CN_BASE_URL, LEGACY_CN_BASE_URL, GLOBAL_BASE_URL])

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/**
 * The quota host for a provider-declared endpoint: an official quota host is used as
 * is; an inference host only picks the region (minimax.io is the international site,
 * minimaxi.com the mainland one) so a regional key is not tried on the wrong site first.
 */
function quotaHostOf(declared: string): string | undefined {
  if (QUOTA_HOSTS.has(declared)) return declared
  let hostname: string
  try {
    hostname = new URL(declared).hostname
  } catch {
    return undefined
  }
  if (/(^|\.)minimax\.io$/.test(hostname)) return GLOBAL_BASE_URL
  if (/(^|\.)minimaxi?\.(com|cn)$/.test(hostname)) return CN_BASE_URL
  return undefined
}

/** The endpoint to ask: an explicit choice wins, then the region the provider declared, then China. */
function quotaBaseUrl(input: RequestInput): string {
  const declared = normalizeBaseUrl(input.baseUrl)
  if (input.pinnedBaseUrl === true && declared !== undefined) return declared
  return (declared === undefined ? undefined : quotaHostOf(declared)) ?? CN_BASE_URL
}

function quotaRequest(baseUrl: string, path: string, apiKey: string): UsageRequest {
  return {
    url: `${baseUrl}${path}`,
    headers: {
      authorization: `Bearer ${apiKey}`,
      accept: 'application/json',
      'content-type': 'application/json',
    },
    redirect: 'error',
  }
}

/**
 * `base_resp`: 0 is success. MiniMax reports a rejected key inside an HTTP 200 body,
 * so it has to be classified here or the status line would claim "could not be parsed".
 */
function throwOnBaseResp(root: Record<string, unknown>): void {
  const base = asRecord(root.base_resp)
  if (base === undefined) return
  const code = toFiniteNumber(base.status_code)
  if (code === undefined || code === 0) return
  const message = typeof base.status_msg === 'string' ? base.status_msg.trim() : ''
  // 1004: "login fail: Please carry the API secret key in the 'Authorization' field"
  if (code === 1004 || /login|auth|api secret key|unauthori[sz]ed/i.test(message)) {
    throw new SourceError('auth', message === '' ? `MiniMax base_resp ${code}` : message)
  }
  throw new SourceError('http', message === '' ? `MiniMax base_resp ${code}` : message)
}

/**
 * Used percentage of one window. The current protocol reports how much REMAINS as a
 * plain 0..100 number (a literal 1 means 1% left, not a fraction), the legacy protocol
 * reports request counts; the status field settles the cases where neither is present.
 */
function usedPercentOf(row: Record<string, unknown>, prefix: 'current_interval' | 'current_weekly'): number | undefined {
  const status = toFiniteNumber(row[`${prefix}_status`])
  const remaining = toFiniteNumber(row[`${prefix}_remaining_percent`])
  if (remaining !== undefined) {
    // Status 3 is "unlimited": whatever percentage is printed next to it is not a budget.
    if (status === 3) return undefined
    return clampPercent(100 - remaining)
  }
  const total = toFiniteNumber(row[`${prefix}_total_count`])
  const used = toFiniteNumber(row[`${prefix}_usage_count`])
  if (total !== undefined && total > 0 && used !== undefined) return clampPercent((used / total) * 100)
  if (status === 2) return 100
  return undefined
}

/** The longest window MiniMax reports is 7 days; a countdown larger than that in seconds is milliseconds. */
const MAX_WINDOW_SECONDS = 7 * 24 * 3600

/**
 * Window end: an absolute instant when the row has one, else `now` plus the countdown.
 * The live payload (2026-12-04, M Plan Scale) reports `remains_time` in milliseconds
 * (3884753 for an `end_time` 3.9e6 ms away); older clients document seconds, so a
 * value that cannot be seconds for a <=7-day window is read as milliseconds.
 */
function resetsAtOf(row: Record<string, unknown>, endTimeKey: string, remainsKey: string, now: number | undefined): number | undefined {
  const end = normalizeResetAt(row[endTimeKey])
  if (end !== undefined) return end
  const remains = toFiniteNumber(row[remainsKey])
  if (remains === undefined || remains < 0 || now === undefined) return undefined
  return Math.round(now + (remains > MAX_WINDOW_SECONDS ? remains : remains * 1000))
}

/** The text-model pool is the one a coding session draws from; other pools are informational. */
function pickRow(root: Record<string, unknown>): Record<string, unknown> | undefined {
  const rows = root.model_remains
  if (!Array.isArray(rows)) return undefined
  const records = rows.filter(asRecord)
  return records.find(row => row.model_name === 'general') ?? records[0]
}

function parseRemains(root: Record<string, unknown>, input?: RequestInput): UsageReading {
  throwOnBaseResp(root)
  const row = pickRow(root)
  if (row === undefined) throw new SourceError('parse', 'MiniMax quota response has no model_remains row')

  const now = input?.now
  const windows: QuotaWindow[] = []
  const used5h = usedPercentOf(row, 'current_interval')
  if (used5h !== undefined) {
    const resetsAt = resetsAtOf(row, 'end_time', 'remains_time', now)
    windows.push(resetsAt === undefined ? { id: '5h', usedPercent: used5h } : { id: '5h', usedPercent: used5h, resetsAt })
  }
  const usedWeekly = usedPercentOf(row, 'current_weekly')
  if (usedWeekly !== undefined) {
    const resetsAt = resetsAtOf(row, 'weekly_end_time', 'weekly_remains_time', now)
    windows.push(resetsAt === undefined ? { id: '7d', usedPercent: usedWeekly } : { id: '7d', usedPercent: usedWeekly, resetsAt })
  }
  if (windows.length === 0) throw new SourceError('parse', 'MiniMax quota response carries no usable 5h/7d window')
  return { balances: [], windows }
}

export const minimax: UsageSource = {
  id: 'minimax',
  displayName: 'MiniMax M Plan',
  modes: ['coding-plan'],

  // Probed after the provider's own apiKeyEnv (e.g. MINIMAX_CN_API_KEY / MINIMAX_API_KEY).
  credentialRefs: () => ['MINIMAX_API_KEY', 'MINIMAX_TOKEN_PLAN_API_KEY'],

  defaultBaseUrl: () => CN_BASE_URL,

  request(input: RequestInput): UsageRequest {
    return quotaRequest(quotaBaseUrl(input), QUOTA_PATH, input.apiKey)
  },

  /**
   * Mirrors, in order: the legacy path on the chosen host, then the other official
   * quota hosts. Skipped entirely when the user pinned an endpoint.
   */
  fallbackRequests(input: RequestInput): readonly UsageRequest[] {
    if (input.pinnedBaseUrl === true) return []
    const primary = quotaBaseUrl(input)
    const mirrors = [LEGACY_CN_BASE_URL, GLOBAL_BASE_URL].filter(host => host !== primary)
    if (primary === GLOBAL_BASE_URL) mirrors.unshift(CN_BASE_URL)
    return [
      quotaRequest(primary, LEGACY_QUOTA_PATH, input.apiKey),
      ...mirrors.map(host => quotaRequest(host, QUOTA_PATH, input.apiKey)),
    ]
  },

  parse(payload: unknown, _mode: UsageMode, input?: RequestInput): UsageReading {
    const root = asRecord(payload)
    if (root === undefined) throw new SourceError('parse', 'MiniMax quota response is not a JSON object')
    return parseRemains(root, input)
  },
}
