import { DEFAULT_CONFIG, type UsageStateConfig } from '../shared/config.ts'
import { originOf, resolveProvider } from '../shared/providers.ts'
import type { UsageMode } from '../shared/types.ts'
import { toSourceCatalog } from './catalog.ts'

const CATALOG = toSourceCatalog()

/**
 * Catalog defaults for pi-ai's built-in routes (pi-ai 1.9.0, shipped in DSH
 * 0.3.0-rc.2). DSH's Models settings page writes only `{ apiKeyEnv }` unless the
 * user overrides Advanced → baseURL, so without these defaults a global
 * `moonshotai` route would fall back to the China wallet host and `minimax` /
 * `minimax-cn` would have no endpoint hint at all.
 */
const KNOWN_PI_AI_ROUTES: Readonly<Record<string, ProviderCatalogEntry>> = {
  'kimi-coding': { baseUrl: 'https://api.kimi.com/coding/v1', env: ['KIMI_API_KEY'] },
  moonshotai: { baseUrl: 'https://api.moonshot.ai/v1', env: ['MOONSHOT_API_KEY'] },
  'moonshotai-cn': { baseUrl: 'https://api.moonshot.cn/v1', env: ['MOONSHOT_API_KEY'] },
  minimax: { baseUrl: 'https://api.minimax.io/anthropic', env: ['MINIMAX_API_KEY'] },
  'minimax-cn': { baseUrl: 'https://api.minimaxi.com/anthropic', env: ['MINIMAX_CN_API_KEY'] },
  zai: { baseUrl: 'https://api.z.ai/api/coding/paas/v4', env: ['ZAI_API_KEY'] },
  'zai-coding-cn': { baseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4', env: ['ZAI_CODING_CN_API_KEY'] },
}

export interface ProviderCatalogEntry {
  /** Catalog API base URL, e.g. `https://api.moonshot.ai/v1`. */
  baseUrl?: string
  /** Ambient credential refs declared by pi-ai, e.g. `['MOONSHOT_API_KEY']`. */
  env?: readonly string[]
}

/**
 * Inputs for deriving credential refs from the DSH provider configuration.
 * Both namespaces are read as `unknown` because they belong to other plugins.
 */
export interface ProviderCredentialRefsInput {
  sourceId: string
  /** Target owner. Omitting it never searches unrelated provider profiles. */
  provider?: string
  /** Effective request origin; a changed origin needs an explicit credential ref. */
  baseUrl?: string
  mode?: UsageMode
  config?: UsageStateConfig
  /** The `llm-deepseek` settings namespace, when the host has it. */
  deepseekSettings?: unknown
  /** The `llm-pi-ai` settings namespace, when the host has it. */
  piAiSettings?: unknown
  /** Live/built-in pi-ai catalog defaults keyed by route id. */
  catalog?: Readonly<Record<string, ProviderCatalogEntry>>
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/**
 * Merge `llm.listConfigurableProviders()` over the built-in table so newer pi-ai
 * releases can add or move routes without waiting for a plugin release.
 */
export function collectProviderCatalog(configurable?: unknown): Record<string, ProviderCatalogEntry> {
  const catalog: Record<string, ProviderCatalogEntry> = { ...KNOWN_PI_AI_ROUTES }
  if (!Array.isArray(configurable)) return catalog

  for (const raw of configurable) {
    const entry = asRecord(raw)
    if (entry === undefined) continue
    const provider = typeof entry.provider === 'string' ? entry.provider.trim() : ''
    if (provider === '') continue
    const previous = catalog[provider]
    const baseUrl = typeof entry.defaultBaseURL === 'string' && entry.defaultBaseURL.trim() !== ''
      ? entry.defaultBaseURL.trim()
      : previous?.baseUrl
    const nativeAuth = asRecord(entry.nativeAuth)
    const env = Array.isArray(nativeAuth?.env)
      ? [...new Set(nativeAuth.env.filter((ref): ref is string => typeof ref === 'string' && ref.trim() !== '').map(ref => ref.trim()))]
      : [...(previous?.env ?? [])]
    catalog[provider] = {
      ...(baseUrl === undefined ? {} : { baseUrl }),
      ...(env.length === 0 ? {} : { env }),
    }
  }
  return catalog
}

/** Mirror DSH Settings → Models `deriveKeyRef`: `minimax-cn` -> `MINIMAX_CN_API_KEY`. */
export function deriveProviderKeyRef(provider: string): string {
  return `${provider.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_API_KEY`
}

function isOfficialSourceOrigin(sourceId: string, baseUrl: string): boolean {
  const origin = originOf(baseUrl)
  if (origin === undefined) return false
  const source = CATALOG.find(candidate => candidate.id === sourceId)
  if (source === undefined) return false
  try {
    const url = new URL(origin)
    if (url.protocol !== 'https:') return false
    if (Object.values(source.defaultBaseUrl).some(candidate => originOf(candidate) === origin)) return true
    const host = url.hostname
    if (sourceId === 'kimi') return /(^|\.)(api\.kimi\.(com|ai)|api\.moonshot\.(cn|ai))$/.test(host)
    if (sourceId === 'minimax') return /(^|\.)(api\.minimax\.(cn|io)|api\.minimaxi\.com)$/.test(host)
    if (sourceId === 'zai') return host === 'api.z.ai' || host === 'open.bigmodel.cn'
  } catch {
    return false
  }
  return false
}

function allowsCatalogCredentialFallback(
  sourceId: string,
  declaredBaseUrl: string | undefined,
  catalogEntry: ProviderCatalogEntry,
): boolean {
  if (declaredBaseUrl === undefined) return true
  const declaredOrigin = originOf(declaredBaseUrl)
  if (declaredOrigin === undefined) return false
  const catalogOrigin = originOf(catalogEntry.baseUrl)
  if (catalogOrigin !== undefined && declaredOrigin === catalogOrigin) return true
  if (catalogEntry.baseUrl !== undefined && !isOfficialSourceOrigin(sourceId, catalogEntry.baseUrl)) return false
  return isOfficialSourceOrigin(sourceId, declaredBaseUrl)
}

function uniqueRefs(refs: readonly string[]): string[] {
  const out: string[] = []
  for (const ref of refs) {
    const trimmed = ref.trim()
    if (trimmed !== '' && !out.includes(trimmed)) out.push(trimmed)
  }
  return out
}

/** Discover only the target owner's declared ref, never another provider's key. */
export function providerCredentialRefs(input: ProviderCredentialRefsInput): string[] {
  if (input.mode === 'account' || input.mode === 'admin' || input.provider === undefined) return []
  const config = input.config ?? DEFAULT_CONFIG
  const providers = asRecord(asRecord(input.piAiSettings)?.providers)
  const profile = asRecord(providers?.[input.provider])
  const catalogEntry = input.catalog?.[input.provider]

  if (profile === undefined) {
    if (input.sourceId === 'deepseek' && ['deepseek', 'deepseek-official'].includes(input.provider)) {
      // The native DeepSeek plugin owns these ids, not every DeepSeek-like relay.
      if (input.baseUrl !== undefined && originOf(input.baseUrl) !== 'https://api.deepseek.com') return []
      const ref = asRecord(input.deepseekSettings)?.apiKeyEnv
      return typeof ref === 'string' && ref.trim() !== '' ? [ref.trim()] : []
    }
    if (catalogEntry === undefined) return []
    const resolution = resolveProvider({ provider: input.provider, endpointHint: catalogEntry.baseUrl, config, catalog: CATALOG })
    if (resolution.sourceId !== input.sourceId || resolution.mode === null) return []
    if (input.mode !== undefined && resolution.mode !== input.mode) return []
    if (input.baseUrl !== undefined) {
      if (catalogEntry.baseUrl === undefined) {
        if (!isOfficialSourceOrigin(input.sourceId, input.baseUrl)) return []
      } else if (originOf(input.baseUrl) !== originOf(catalogEntry.baseUrl)) {
        return []
      }
    }
    return uniqueRefs([deriveProviderKeyRef(input.provider), ...(catalogEntry.env ?? [])])
  }

  const declaredBaseUrl = typeof profile.baseURL === 'string' && profile.baseURL.trim() !== ''
    ? profile.baseURL.trim()
    : undefined
  const effectiveBaseUrl = declaredBaseUrl ?? catalogEntry?.baseUrl
  const resolution = resolveProvider({ provider: input.provider, endpointHint: effectiveBaseUrl, config, catalog: CATALOG })
  if (resolution.sourceId !== input.sourceId || resolution.mode === null) return []
  if (input.mode !== undefined && resolution.mode !== input.mode) return []
  if (input.baseUrl !== undefined) {
    if (effectiveBaseUrl === undefined) {
      if (!isOfficialSourceOrigin(input.sourceId, input.baseUrl)) return []
    } else if (originOf(input.baseUrl) !== originOf(effectiveBaseUrl)) {
      return []
    }
  }

  // An explicitly declared `apiKeyEnv` is the owner's choice; when it is absent,
  // DSH's Models page conventionally stores typed keys under `<ROUTE>_API_KEY`.
  // Never fall back to catalog/derived official refs when the profile points at
  // a custom origin.
  if (typeof profile.apiKeyEnv === 'string' && profile.apiKeyEnv.trim() !== '') return [profile.apiKeyEnv.trim()]
  if (catalogEntry !== undefined && allowsCatalogCredentialFallback(input.sourceId, declaredBaseUrl, catalogEntry)) {
    return uniqueRefs([deriveProviderKeyRef(input.provider), ...(catalogEntry.env ?? [])])
  }
  return []
}

/**
 * The endpoint each configured DSH provider declares (`llm-pi-ai` profiles carry a
 * `baseURL`). Its origin also supplies the account request endpoint, and a
 * sanitized origin is shared with the browser for consistent resolution.
 *
 * When `catalog` is supplied, built-in pi-ai catalog endpoints fill in for live
 * routes whose profile omits `baseURL`; an explicit `baseURL` always wins.
 */
export function providerEndpointHints(
  piAiSettings: unknown,
  catalog?: Readonly<Record<string, ProviderCatalogEntry>>,
  activeProviders?: readonly string[],
): Record<string, string> {
  const providers = asRecord(asRecord(piAiSettings)?.providers)
  const hints: Record<string, string> = {}

  if (catalog !== undefined) {
    const ids = new Set([...Object.keys(providers ?? {}), ...(activeProviders ?? [])])
    for (const providerId of ids) {
      const baseUrl = catalog[providerId]?.baseUrl
      if (typeof baseUrl === 'string' && baseUrl.trim() !== '') hints[providerId] = baseUrl.trim()
    }
  }

  if (providers === undefined) return hints
  for (const [providerId, raw] of Object.entries(providers)) {
    const profile = asRecord(raw)
    const baseUrl = profile === undefined ? undefined : profile.baseURL
    if (typeof baseUrl !== 'string') continue
    const trimmed = baseUrl.trim()
    if (trimmed !== '') hints[providerId] = trimmed
  }
  return hints
}
