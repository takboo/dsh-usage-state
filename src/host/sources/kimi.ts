import type { QuotaWindow, UsageMode, UsageReading } from '../../shared/types.ts'
import { clampPercent, normalizeBaseUrl, normalizeResetAt, toFiniteNumber } from './normalize.ts'
import { SourceError, type RequestInput, type UsageRequest, type UsageSource } from './types.ts'

const MOONSHOT_BASE_URL = 'https://api.moonshot.cn'
const MOONSHOT_GLOBAL_BASE_URL = 'https://api.moonshot.ai'
const KIMI_CODE_BASE_URL = 'https://api.kimi.com'
const KIMI_CODE_GLOBAL_BASE_URL = 'https://api.kimi.ai'
/** The Kimi Code quota endpoint rejects requests without the CLI user agent. */
const KIMI_CLI_USER_AGENT = 'KimiCLI/1.6'

const WINDOW_RANK: Record<string, number> = { '5h': 0, '1d': 1, '7d': 2, month: 3, 'month-code': 4 }

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function firstFinite(candidates: readonly unknown[]): number | undefined {
  for (const candidate of candidates) {
    const parsed = toFiniteNumber(candidate)
    if (parsed !== undefined) return parsed
  }
  return undefined
}

/**
 * Moonshot's official /v1/users/me/balance fields are already in yuan.
 * https://platform.kimi.com/docs/api/balance
 * Amount size never changes the unit; retain the existing two-decimal rounding.
 */
function moonshotBalanceToYuan(value: number): number {
  return Math.round(value * 100) / 100
}

/** Used percentage from an explicit used/limit pair, or by inverting remaining. */
function percentFrom(record: Record<string, unknown>): number | null {
  const limit = toFiniteNumber(record.limit)
  if (limit === undefined || limit <= 0) return null

  const used = toFiniteNumber(record.used)
  if (used !== undefined && used >= 0) return clampPercent(Math.min(1, used / limit) * 100)

  const remaining = toFiniteNumber(record.remaining)
  if (remaining !== undefined && remaining >= 0 && remaining <= limit) return clampPercent(((limit - remaining) / limit) * 100)
  return null
}

/** `{ duration: 5, timeUnit: 'hour' }` -> `5h`, and weekly variants -> `7d`. */
function windowIdFrom(window: Record<string, unknown> | undefined): string | undefined {
  if (window === undefined) return undefined
  const unit = typeof window.timeUnit === 'string' ? window.timeUnit.trim().toLowerCase().replace(/^time_unit_/, '') : ''
  const duration = toFiniteNumber(window.duration)
  if (unit === '' || duration === undefined || duration <= 0) return undefined

  if (unit.startsWith('hour')) return duration % 24 === 0 ? `${duration / 24}d` : `${duration}h`
  if (unit.startsWith('day')) return duration === 7 ? '7d' : `${duration}d`
  if (unit.startsWith('week')) return duration === 1 ? '7d' : `${duration * 7}d`
  if (unit.startsWith('minute')) return windowIdFrom({ duration: duration / 60, timeUnit: 'hour' })
  if (unit.startsWith('month')) return '30d'
  return `${duration}${unit.slice(0, 4)}`
}

function sortWindows(windows: Iterable<QuotaWindow>): QuotaWindow[] {
  return [...windows].sort((a, b) => (WINDOW_RANK[a.id] ?? 99) - (WINDOW_RANK[b.id] ?? 99))
}

/**
 * `GET /v1/users/me/balance` — pay-as-you-go wallet. China settles in CNY and
 * Global (`api.moonshot.ai`) in USD; an explicit response currency wins.
 */
function parseMoonshotBalance(payload: unknown, input?: RequestInput): UsageReading {
  const root = asRecord(payload)
  rejectErrorEnvelope(root)
  const nested = root === undefined ? undefined : asRecord(root.data)
  const value = firstFinite([
    root?.available_balance,
    root?.balance,
    root?.cash_balance,
    nested?.available_balance,
    nested?.balance,
  ])
  if (value === undefined || value < 0) {
    throw new SourceError('parse', 'Moonshot balance response contains no usable balance field')
  }
  const declared = root?.currency ?? nested?.currency
  const currency = typeof declared === 'string' && declared.trim() !== ''
    ? declared.trim().toUpperCase()
    : (() => {
        try {
          return new URL(input?.baseUrl ?? '').hostname.endsWith('.moonshot.ai') ? 'USD' : 'CNY'
        } catch {
          return 'CNY'
        }
      })()
  return { balances: [{ amount: moonshotBalanceToYuan(value), currency }], windows: [] }
}

function rejectErrorEnvelope(root: Record<string, unknown> | undefined): void {
  if (root?.error != null || root?.status === false || (root?.code !== undefined && root.code !== 0 && root.code !== '0')) {
    throw new SourceError('parse', 'Kimi response contains an API error')
  }
}

/**
 * `GET /coding/v1/usages` — Kimi Code subscription. The top-level `usage` is the
 * weekly quota in legacy responses; `limits[]` carries rolling windows. Current
 * official client reads ratio pools in `usages` (see docs/adapters.md).
 */
function parseKimiCodeUsage(payload: unknown): UsageReading {
  const root = asRecord(payload)
  if (root === undefined) throw new SourceError('parse', 'Kimi Code usage response is not a JSON object')
  rejectErrorEnvelope(root)

  const found = new Map<string, QuotaWindow>()

  // Prefer current ratio pools over legacy counters for the same window.
  const usages = asRecord(root.usages)
  for (const [field, id] of [
    ['limit_5h', '5h'], ['limit_7d', '7d'],
    ['limit_month_total', 'month'], ['limit_month_code', 'month-code'],
  ] as const) {
    const pool = asRecord(usages?.[field])
    const ratio = toFiniteNumber(pool?.used_ratio)
    if (ratio === undefined || ratio < 0) continue
    const usedPercent = clampPercent(Math.min(1, ratio) * 100)
    const resetsAt = normalizeResetAt(pool?.reset_time)
    found.set(id, resetsAt === undefined ? { id, usedPercent } : { id, usedPercent, resetsAt })
  }

  const usage = asRecord(root.usage)
  if (usage !== undefined) {
    const usedPercent = percentFrom(usage)
    if (usedPercent !== null && !found.has('7d')) {
      const resetsAt = normalizeResetAt(usage.resetTime ?? usage.reset_at ?? usage.resetsAt)
      found.set('7d', resetsAt === undefined ? { id: '7d', usedPercent } : { id: '7d', usedPercent, resetsAt })
    }
  }

  const limits = Array.isArray(root.limits) ? root.limits : []
  for (const raw of limits) {
    const row = asRecord(raw)
    const detail = row === undefined ? undefined : asRecord(row.detail)
    if (detail === undefined) continue

    const usedPercent = percentFrom(detail)
    if (usedPercent === null) continue

    const id = windowIdFrom(asRecord(row?.window))
    if (id === undefined || found.has(id)) continue
    const resetsAt = normalizeResetAt(detail.resetTime ?? detail.reset_at ?? detail.resetsAt)
    found.set(id, resetsAt === undefined ? { id, usedPercent } : { id, usedPercent, resetsAt })
  }

  if (found.size === 0) {
    throw new SourceError('parse', 'Kimi Code usage response contains no usable quota window')
  }
  return { balances: [], windows: sortWindows(found.values()) }
}

/**
 * Kimi / Moonshot. One vendor, two very different readings: the pay-as-you-go
 * wallet in API mode (`api.moonshot.cn`) and the Kimi Code subscription windows in
 * coding-plan mode (`api.kimi.com`).
 */
export const kimi: UsageSource = {
  id: 'kimi',
  displayName: 'Kimi / Moonshot',
  modes: ['api', 'coding-plan'],

  credentialRefs(mode: UsageMode): readonly string[] {
    return mode === 'coding-plan'
      ? ['KIMI_CODING_API_KEY', 'KIMI_API_KEY', 'MOONSHOT_API_KEY']
      : ['MOONSHOT_API_KEY', 'MOONSHOTAI_API_KEY', 'MOONSHOTAI_CN_API_KEY', 'KIMI_API_KEY']
  },

  defaultBaseUrl(mode: UsageMode): string {
    return mode === 'coding-plan' ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL
  },

  request(input: RequestInput): UsageRequest {
    const codingPlan = input.mode === 'coding-plan'
    const normalized = normalizeBaseUrl(input.baseUrl) ?? (codingPlan ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL)
    const base = codingPlan ? normalized.replace(/\/coding$/i, '') : normalized
    return {
      url: codingPlan ? `${base}/coding/v1/usages` : `${base}/v1/users/me/balance`,
      headers: {
        authorization: `Bearer ${input.apiKey}`,
        accept: 'application/json',
        ...(codingPlan ? { 'user-agent': KIMI_CLI_USER_AGENT } : {}),
      },
      redirect: 'error',
    }
  },

  /** China and Global keys are not interchangeable; try the sibling official host unless pinned. */
  fallbackRequests(input: RequestInput): readonly UsageRequest[] {
    if (input.pinnedBaseUrl === true) return []
    const codingPlan = input.mode === 'coding-plan'
    const normalized = normalizeBaseUrl(input.baseUrl)
    if (normalized !== undefined) {
      const host = (() => {
        try { return new URL(normalized).hostname } catch { return undefined }
      })()
      if (host === undefined || !/(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai))$/i.test(host)) return []
    }
    const base = normalized === undefined
      ? (codingPlan ? KIMI_CODE_BASE_URL : MOONSHOT_BASE_URL)
      : (codingPlan ? normalized.replace(/\/coding$/i, '') : normalized)
    const mirror = codingPlan
      ? (base === KIMI_CODE_GLOBAL_BASE_URL ? KIMI_CODE_BASE_URL : KIMI_CODE_GLOBAL_BASE_URL)
      : (base === MOONSHOT_GLOBAL_BASE_URL ? MOONSHOT_BASE_URL : MOONSHOT_GLOBAL_BASE_URL)
    if (mirror === base) return []
    return [kimi.request({ ...input, baseUrl: mirror })]
  },

  parse(payload: unknown, mode: UsageMode, input?: RequestInput): UsageReading {
    return mode === 'coding-plan' ? parseKimiCodeUsage(payload) : parseMoonshotBalance(payload, input)
  },
}
