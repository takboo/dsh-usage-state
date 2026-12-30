import { isOfficialOpenAIEndpoint, suggestSourceId, type UsageStateConfig } from './config.ts'
import type { SourceCatalog } from './display.ts'
import type { UsageMode } from './types.ts'

/**
 * Provider-level resolution: which data source and reading mode a DSH
 * provider maps to. A source category does not establish account identity.
 *
 * The readings this plugin shows are **account-level** — every model behind one
 * provider shares the same balance or quota — so the configuration unit is the
 * provider, not the model. Configuration stores only deviations: an absent entry
 * means "figure it out", which is what makes the plugin work with zero setup for
 * a provider whose key DSH already has.
 */

export type ProviderResolutionReason =
  /** Explicitly configured. */
  | 'configured'
  /** Nothing configured; the suggestion was used. */
  | 'auto'
  /** The user hid this provider. */
  | 'hidden'
  /** The provider has no data source the plugin knows. */
  | 'unknown-source'
  /** The data source cannot serve the requested mode. */
  | 'unsupported'
  /** The official service exposes no usable public balance/quota capability. */
  | 'capability-unavailable'
  /** A self-hosted source needs an endpoint before anything can be read. */
  | 'needs-endpoint'

export interface ProviderResolution {
  provider: string
  /** Data source to read, or null when there is nothing to show. */
  sourceId: string | null
  /** Mode to read it in, or null when there is nothing to show. */
  mode: UsageMode | null
  reason: ProviderResolutionReason
  baseUrl?: string
  /** True when the endpoint came from this plugin's own settings (an explicit choice). */
  baseUrlPinned?: boolean
  apiKeyRef?: string
  /** Secret Key ref override for signed AK/SK sources. */
  secretKeyRef?: string
  /** Snapshot key the browser looks up; present only when sourceId and mode are set. */
  key?: string
}

/**
 * The scheme+host of a declared endpoint. A DSH provider profile's `baseURL` is an
 * *API* base (`https://api.z.ai/api/paas/v4`), while every adapter here appends its
 * own path to a bare origin, so only the origin is usable as our endpoint.
 */
export function originOf(url: string | undefined): string | undefined {
  if (url === undefined) return undefined
  try {
    const parsed = new URL(url.trim())
    return parsed.origin === 'null' ? undefined : parsed.origin
  } catch {
    return undefined
  }
}

/** Kimi Code and Moonshot use distinct keys and billing endpoints. */
export function kimiMode(provider: string, endpoint?: string): UsageMode {
  const origin = originOf(endpoint)
  if (origin !== undefined) {
    const host = new URL(origin).hostname
    if (host === 'api.kimi.com' || host === 'api.kimi.ai') return 'coding-plan'
    if (host === 'api.moonshot.cn' || host === 'api.moonshot.ai') return 'api'
  }
  return /(?:^|[^a-z])kimi[-_ ]?(?:for[-_ ]?coding|coding|code)(?:$|[^a-z])/i.test(provider)
    ? 'coding-plan' : 'api'
}

export interface ResolveProviderInput {
  provider: string
  config: UsageStateConfig
  catalog: SourceCatalog
  /** Provider API base: suggests a source and supplies its request origin. */
  endpointHint?: string
}

function withTarget(resolution: ProviderResolution): ProviderResolution {
  if (resolution.sourceId === null || resolution.mode === null) return resolution
  return { ...resolution, key: `${resolution.sourceId}:${resolution.mode}` }
}

/**
 * Resolve one provider. `auto` picks the source the provider id (or its endpoint)
 * suggests and that source's primary mode, so a provider DSH already has a key
 * for starts working without touching the settings page.
 */
export function resolveProvider(input: ResolveProviderInput): ProviderResolution {
  const entry = input.config.providers[input.provider]
  const accountMode = entry?.mode === 'account' || ((entry?.mode ?? 'auto') === 'auto' && input.provider === 'deepseek-account')
  let sourceId = entry?.sourceId ?? suggestSourceId(input.provider, accountMode ? undefined : entry?.baseUrl ?? input.endpointHint) ?? null
  const defaults = sourceId === null ? undefined : input.config.sources[sourceId]
  const declared = originOf(input.endpointHint)
  const explicitBaseUrl = entry?.baseUrl ?? defaults?.baseUrl
  const baseUrl = explicitBaseUrl ?? declared
  const apiKeyRef = entry?.apiKeyRef ?? defaults?.apiKeyRef
  const secretKeyRef = entry?.secretKeyRef ?? defaults?.secretKeyRef
  const base: Pick<ProviderResolution, 'provider' | 'baseUrl' | 'baseUrlPinned' | 'apiKeyRef' | 'secretKeyRef'> = {
    provider: input.provider,
    ...(baseUrl === undefined ? {} : { baseUrl }),
    ...(explicitBaseUrl === undefined ? {} : { baseUrlPinned: true }),
    ...(apiKeyRef === undefined ? {} : { apiKeyRef }),
    ...(secretKeyRef === undefined ? {} : { secretKeyRef }),
  }

  if (entry?.mode === 'hidden') {
    return { ...base, sourceId: null, mode: null, reason: 'hidden' }
  }

  // Even an explicit gateway adapter must never send credentials to a guessed
  // /v1/usage endpoint on official OpenAI. A pinned third-party URL remains a gateway.
  // Account-only DeepSeek reads ignore API endpoints and keys altogether.
  if (!(accountMode && sourceId === 'deepseek') && isOfficialOpenAIEndpoint(baseUrl)) sourceId = 'openai'

  if (sourceId === null) {
    return { ...base, sourceId: null, mode: null, reason: 'unknown-source' }
  }

  const source = input.catalog.find(candidate => candidate.id === sourceId)
  if (source === undefined) {
    return { ...base, sourceId, mode: null, reason: 'unknown-source' }
  }

  // Privileged billing reads are opt-in and use a separate, explicitly chosen
  // credential. Never inherit a provider/source inference key or custom endpoint.
  if (entry?.mode === 'admin' && sourceId === 'openai' && source.modes.includes('admin')) {
    return withTarget({
      provider: input.provider, sourceId, mode: 'admin', reason: 'configured',
      baseUrl: 'https://api.openai.com', baseUrlPinned: true,
      ...(entry.adminKeyRef === undefined ? {} : { apiKeyRef: entry.adminKeyRef }),
    })
  }

  // Admin is a dedicated OpenAI opt-in, never a generic/automatic source mode.
  if (entry?.mode === 'admin') return { ...base, sourceId, mode: null, reason: 'unsupported' }

  if (source.unavailable !== undefined) {
    return { ...base, sourceId, mode: null, reason: 'capability-unavailable' }
  }

  if (entry?.mode === 'api' || entry?.mode === 'account' || entry?.mode === 'coding-plan') {
    if (!source.modes.includes(entry.mode)) {
      return { ...base, sourceId, mode: null, reason: 'unsupported' }
    }
    return withTarget({ ...base, sourceId, mode: entry.mode, reason: 'configured' })
  }

  // Auto: Kimi's endpoint/route distinguishes the subscription from the wallet;
  // other sources use their primary mode.
  if (source.requiresBaseUrl && baseUrl === undefined) {
    return { ...base, sourceId, mode: null, reason: 'needs-endpoint' }
  }
  const mode = sourceId === 'deepseek' && input.provider === 'deepseek-account' ? 'account'
    : sourceId === 'kimi' ? kimiMode(input.provider, baseUrl) : source.modes.find(mode => mode !== 'admin')
  if (mode === undefined || !source.modes.includes(mode)) {
    return { ...base, sourceId, mode: null, reason: 'unsupported' }
  }
  return withTarget({ ...base, sourceId, mode, reason: 'auto' })
}

/**
 * Display order: the configured order first, then any provider the caller knows
 * about that the order does not mention yet (so a newly configured provider never
 * disappears from the page).
 */
export function orderProviders(providers: readonly string[], config: UsageStateConfig): string[] {
  const ordered = config.order.filter(provider => providers.includes(provider))
  const missing = providers.filter(provider => !ordered.includes(provider))
  return [...ordered, ...missing]
}
