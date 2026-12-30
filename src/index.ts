import { describeAccount, readAccountBalance, resolveAccountCredential, type DeepSeekAccountLike } from './host/deepseek-account.ts'
import { DEFAULT_CONFIG, type UsageStateConfig } from './shared/config.ts'
import { originOf } from './shared/providers.ts'
import { toSourceCatalog } from './host/catalog.ts'
import { withCredentialFallback, type FallbackDeps } from './host/credential-fallback.ts'
import { describeCredentials, resolveApiKey, resolveSecret, type CredentialLookup } from './host/credentials.ts'
import { collectProviderCatalog, providerCredentialRefs, providerEndpointHints, type ProviderCatalogEntry } from './host/provider-refs.ts'
import { createProviderLoginLookup } from './host/provider-login.ts'
import { createTargetReader, type FetchLike } from './host/read.ts'
import { UsageStateStore } from './host/refresh.ts'
import { UsageStateService, USAGE_STATE_RPC_NAMESPACE, USAGE_STATE_SERVICE } from './host/service.ts'
import { installUsageStateSettings, type VolatileLike } from './host/settings.ts'
import { ALL_SOURCES, findSource } from './host/sources/index.ts'
import { resolveTargets, type UsageTarget } from './host/targets.ts'

/**
 * The cordis members this plugin touches, typed structurally so the host half
 * depends on no platform *types*. (`@deepseek-ai/schemastery` is the one platform
 * package it imports at runtime, because the loader validates the exported
 * `Config` through it.)
 */
export interface PluginContextLike {
  get(name: string): unknown
  on(event: string, handler: (...args: unknown[]) => void): () => void
  effect(callback: () => (() => void) | void, label?: string): void
  provide(name: string, value: unknown): void
}

/** The slice of the cordis timer service the refresh clock needs. */
interface PluginTimerLike {
  timeout(callback: () => void, delay: number): unknown
  interval(callback: () => void, delay: number): unknown
}

export interface UsageStateDeps {
  /** Overridden in tests; production uses the global fetch. */
  fetch?: FetchLike
  now?: () => number
  /**
   * Direct credential fallbacks (environment, credentials file). Tests pass
   * `false` so a unit test can never pick up the developer's real key.
   */
  credentialFallback?: FallbackDeps | false
  /**
   * The live config reference the loader passes `apply` as its second argument.
   * Absent in tests that do not care about stored configuration.
   */
  config?: VolatileLike<unknown>
}

export const name = 'usage-state'
/**
 * No static `inject`: the cordis timer service was renamed `timer` → `std:timer`
 * in DSH 0.4, and a static declaration can only ever match one generation (the
 * fiber waits for the named service instead of activating). The clock resolves
 * the service at runtime and falls back to global timers, so one build serves
 * DSH 0.2 / 0.3 / 0.4 hosts. See `timerService()` below.
 */
export const inject: string[] = []
/**
 * The plugin's configuration schema. The loader resolves it from this module
 * export (`entry.fiber.runtime.Config`) and validates the row's `config` through
 * it, so it must be re-exported from the entry point — see `host/settings.ts` for
 * why it is a volatile `any`.
 */
export { Config } from './host/settings.ts'

interface LlmRuntimeLike {
  listProviders?(): ReadonlyArray<{ id?: unknown }>
  listConfigurableProviders?(): ReadonlyArray<unknown>
}

interface CredentialsProviderLike {
  resolve(ref: string): Promise<{ value: string; source: string } | undefined>
  describe(ref: string): Promise<{ configured: boolean; source?: string; writable: boolean }>
}

/** One profile entry as the config editor addresses it. */
interface ConfigEntryLike {
  options?: { id?: string }
  fiber?: { config?: unknown }
}

/** The shared volatile-reference protocol (`cosmokit.volatile.write`). */
const VOLATILE_WRITE = Symbol.for('cosmokit.volatile.write')

/** Whether a loader config value is a live volatile reference rather than data. */
export function isVolatileRef(value: unknown): value is VolatileLike<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    VOLATILE_WRITE in value &&
    typeof (value as { get?: unknown }).get === 'function'
  )
}

/**
 * Detach a loader config: volatile fields are live references, and a snapshot is
 * only useful once they are read out. Mirrors the platform's own `plainConfig`,
 * including its refusal to guard against cycles (config cannot contain one).
 */
export function plainConfig(value: unknown): unknown {
  if (isVolatileRef(value)) return plainConfig(value.get())
  if (Array.isArray(value)) return value.map(item => plainConfig(item))
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, plainConfig(item)]))
  }
  return value
}

/**
 * Another plugin's resolved config, by profile entry id.
 *
 * DSH 0.1 answered this from `settings.get(namespace)`; 0.2 derives every
 * namespace from the entry that owns it, so the resolved value lives on that
 * entry's fiber (the same place the platform's settings service reads it).
 * A host without a config editor degrades to `undefined`, which is what this
 * plugin's provider refinement has always done when a namespace was absent.
 */
function readNamespace(ctx: PluginContextLike, namespace: string): unknown {
  const editor = ctx.get('configEditor') as { entries?(): ReadonlyArray<ConfigEntryLike> } | undefined
  if (typeof editor?.entries !== 'function') return undefined
  try {
    const entry = editor.entries().find(candidate => candidate.options?.id === namespace)
    return entry?.fiber?.config === undefined ? undefined : plainConfig(entry.fiber.config)
  } catch {
    return undefined
  }
}

/**
 * Credential access through the host's credential provider. A provider that is
 * absent or throws must degrade to "not configured" — never to a crash inside a
 * refresh loop.
 */
export function createCredentialLookup(
  ctx: PluginContextLike,
  fallback: FallbackDeps | false = {},
): CredentialLookup {
  const platform: CredentialLookup = {
    resolve: async ref => {
      try {
        // Credentials may activate after this timer-only plugin, or be replaced
        // during reload. Resolve the current service instead of caching absence.
        const provider = ctx.get('credentials') as CredentialsProviderLike | undefined
        if (provider === undefined) return undefined
        return await provider.resolve(ref)
      } catch {
        return undefined
      }
    },
    describe: async ref => {
      try {
        const provider = ctx.get('credentials') as CredentialsProviderLike | undefined
        if (provider === undefined) return { configured: false, writable: false }
        return await provider.describe(ref)
      } catch {
        return { configured: false, writable: false }
      }
    },
  }

  return fallback === false ? platform : withCredentialFallback(platform, fallback)
}

/**
 * Publish the service under the name the RPC gateway resolves.
 *
 * The binding shape is exact and unforgiving (`dsh-api-gateway`'s `readBinding`):
 *   - `service` must be the service OBJECT itself, not its name;
 *   - `serviceKey` must be the registered name;
 *   - `namespace` must equal the RPC namespace.
 * A mismatch fails every dispatch with `gateway/binding-invalid` — which looks
 * like "the plugin silently returns nothing" from the browser. Non-enumerable so
 * it stays out of any serialization of the service.
 */
export function provideUsageState(
  ctx: Pick<PluginContextLike, 'provide'>,
  service: UsageStateService,
): UsageStateService {
  Object.defineProperty(service, 'typertRemote', {
    configurable: false,
    enumerable: false,
    writable: false,
    value: {
      service,
      serviceKey: USAGE_STATE_SERVICE,
      namespace: USAGE_STATE_RPC_NAMESPACE,
    },
  })
  ctx.provide(USAGE_STATE_SERVICE, service)
  return service
}

function isTurnEnd(event: unknown): boolean {
  return event !== null && typeof event === 'object' && (event as { type?: unknown }).type === 'turn/end'
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

/** Wire the whole host half; exported so tests can drive it with a fake context. */
export function createUsageState(ctx: PluginContextLike, deps: UsageStateDeps = {}): UsageStateService {
  const now = deps.now ?? ((): number => Date.now())
  const fetchImpl = deps.fetch ?? (globalThis.fetch as unknown as FetchLike)
  const catalog = toSourceCatalog(ALL_SOURCES)
  const lookup = createCredentialLookup(ctx, deps.credentialFallback ?? {})
  const loginLookup = createProviderLoginLookup(() => ctx.get('credentials'), now)

  let config: UsageStateConfig = DEFAULT_CONFIG
  let reconfigure = (): void => {}
  installUsageStateSettings(ctx, deps.config, next => {
    config = next
    reconfigure()
  })

  /**
   * The plugin's own configuration says nothing about which providers exist, so
   * ask the host's LLM runtime. This is what makes zero configuration work: a
   * provider nobody configured still resolves to its suggested source.
   */
  const providerCatalog = (): Record<string, ProviderCatalogEntry> => {
    try {
      const llm = ctx.get('llm') as LlmRuntimeLike | undefined
      return collectProviderCatalog(typeof llm?.listConfigurableProviders === 'function' ? llm.listConfigurableProviders() : undefined)
    } catch {
      return collectProviderCatalog()
    }
  }

  const providerFacts = (): { ids: string[] | undefined; hints: Record<string, string> } => {
    let ids: string[] | undefined
    try {
      const llm = ctx.get('llm') as LlmRuntimeLike | undefined
      if (typeof llm?.listProviders === 'function') {
        ids = []
        for (const provider of llm.listProviders()) {
          if (typeof provider?.id === 'string' && provider.id !== '') ids.push(provider.id)
        }
      }
    } catch {
      ids = undefined
      // The LLM runtime may not be ready on the first ticks; the next one retries.
    }
    return { ids, hints: providerEndpointHints(readNamespace(ctx, 'llm-pi-ai'), providerCatalog(), ids) }
  }

  /**
   * 0.4 renamed the cordis timer service `timer` → `std:timer`; resolve at
   * runtime so a single build serves every declared host generation.
   */
  const timerService = (): PluginTimerLike | undefined => {
    for (const name of ['std:timer', 'timer']) {
      const service = ctx.get(name) as PluginTimerLike | undefined
      if (service !== undefined && typeof service.timeout === 'function' && typeof service.interval === 'function') {
        return service
      }
    }
    // Test doubles expose the mixin methods as context members (the real hosts
    // serve them through `ctx.get` above; property reads are inject-guarded
    // there, hence the try).
    try {
      const mixin = ctx as { timeout?: unknown; interval?: unknown }
      if (typeof mixin.timeout === 'function' && typeof mixin.interval === 'function') {
        const timeout = mixin.timeout as (callback: () => void, delay: number) => unknown
        const interval = mixin.interval as (callback: () => void, delay: number) => unknown
        return {
          timeout: (callback: () => void, delay: number) => timeout(callback, delay),
          interval: (callback: () => void, delay: number) => interval(callback, delay),
        }
      }
    } catch {
      // cordis rejects undeclared property reads on real contexts.
    }
    return undefined
  }

  const targets = (): UsageTarget[] => {
    const { ids, hints } = providerFacts()
    const piAiSettings = readNamespace(ctx, 'llm-pi-ai')
    const providerRoutes = providerCatalog()
    return resolveTargets(config, { providers: ids, endpointHints: hints }).map(target => ({
      ...target,
      preferredRefs: providerCredentialRefs({
        sourceId: target.sourceId,
        provider: target.provider,
        baseUrl: target.baseUrl,
        mode: target.mode,
        config,
        deepseekSettings: readNamespace(ctx, 'llm-deepseek') ?? readNamespace(ctx, 'llm-deepseek-api-key'),
        piAiSettings,
        catalog: providerRoutes,
      }),
    }))
  }
  const hasExplicitCredentialRef = (target: UsageTarget): boolean => {
    if (target.apiKeyRef !== undefined) return true
    if (target.provider === undefined) return false
    const profile = asRecord(asRecord(readNamespace(ctx, 'llm-pi-ai'))?.providers)?.[target.provider]
    const declared = asRecord(profile)?.apiKeyEnv
    return typeof declared === 'string' && declared.trim() !== ''
  }
  const optionsFor = (target: UsageTarget) => {
    const overrideRef = target.apiKeyRef
    if (target.mode === 'admin') return {
      ...(overrideRef === undefined ? {} : { overrideRef }),
      preferredRefs: [],
      allowDefaultRefs: false,
    }
    const source = findSource(target.sourceId)
    const origin = originOf(target.baseUrl)
    // Default ref names identify a vendor, not a custom endpoint's account.
    // Only built-in origins (including declared regional mirrors) may use them.
    const defaultOrigins = source === undefined ? [] : [
      originOf(source.defaultBaseUrl(target.mode)),
      ...(source.fallbackRequests?.({ mode: target.mode, apiKey: '' }) ?? []).map(request => originOf(request.url)),
      // pi-ai's built-in `minimax-cn` route declares `https://api.minimaxi.com/anthropic`,
      // which maps to the China official region root at request time.
      ...(source.id === 'minimax' ? ['https://api.minimaxi.com'] : []),
    ]
    const officialOrigin = target.baseUrl === undefined || (origin !== undefined && defaultOrigins.includes(origin))
    // A signed AK/SK pair never takes the route's inference login or key as its
    // Access Key: those belong to Ark model calls, not the billing account.
    const signed = (source?.secretRefs?.(target.mode)?.length ?? 0) > 0
    return {
      ...(overrideRef === undefined ? {} : { overrideRef }),
      ...(target.secretKeyRef === undefined ? {} : { secretKeyRef: target.secretKeyRef }),
      preferredRefs: target.preferredRefs ?? [],
      allowDefaultRefs: (target.preferredRefs?.length ?? 0) === 0 && officialOrigin,
      // Stored pi-ai logins (API key or OAuth grant) belong to this route and
      // are only ever sent to official vendor origins, never custom gateways.
      // Like pi-ai itself, an explicit credential ref that is unset does not
      // silently fall back to another credential.
      ...(!signed && target.mode !== 'account' && target.provider !== undefined && officialOrigin && !hasExplicitCredentialRef(target)
        ? { loginProvider: target.provider, loginLookup }
        : {}),
    }
  }

  const account = () => ctx.get('deepseekAccount') as DeepSeekAccountLike | undefined
  const httpReader = createTargetReader({ fetch: fetchImpl, now })
  const store = new UsageStateStore({
    clock: {
      now,
      after: (ms, fn) => {
        const timer = timerService()
        if (timer !== undefined) return timer.timeout(fn, ms) as () => void
        const handle = setTimeout(fn, ms)
        return () => clearTimeout(handle)
      },
      every: (ms, fn) => {
        const timer = timerService()
        if (timer !== undefined) return timer.interval(fn, ms) as () => void
        const handle = setInterval(fn, ms)
        return () => clearInterval(handle)
      },
    },
    policy: () => config.refresh,
    targets,
    findSource,
    credentials: {
      resolve: async target => {
        if (target.sourceId === 'deepseek' && target.mode === 'account') return resolveAccountCredential(account())
        const source = findSource(target.sourceId)
        if (source === undefined) return undefined
        const resolved = await resolveApiKey(source, target.mode, optionsFor(target), lookup)
        if (resolved === undefined) return undefined
        // A signed source needs both halves; one half cannot produce a signature,
        // so report "not configured" instead of signing with an empty secret.
        const needsSecret = (source.secretRefs?.(target.mode)?.length ?? 0) > 0
        const secret = needsSecret ? await resolveSecret(source, target.mode, lookup, target.secretKeyRef) : undefined
        if (needsSecret && secret === undefined) return undefined
        const withSecret = secret === undefined ? resolved : { ...resolved, secret }
        if (target.baseUrl === undefined || source.fixedBaseUrl === true) return withSecret
        return {
          ...withSecret,
          baseUrl: target.baseUrl,
          ...(target.baseUrlPinned === true ? { baseUrlPinned: true } : {}),
        }
      },
    },
    read: (target, credential, source, signal) => target.sourceId === 'deepseek' && target.mode === 'account'
      ? readAccountBalance(account(), credential, () => store.clear(target.key))
      : httpReader(target, credential, source, signal),
  })

  reconfigure = () => store.reconfigure()
  ctx.on('deepseek-account/signed-out', () => store.clear('deepseek:account'))

  const service = new UsageStateService({
    store,
    targets,
    catalog: () => catalog,
    endpointHints: () => Object.fromEntries(
      Object.entries(providerFacts().hints).flatMap(([provider, endpoint]) => {
        const origin = originOf(endpoint)
        return origin === undefined ? [] : [[provider, origin]]
      }),
    ),
    describe: async target => {
      if (target.sourceId === 'deepseek' && target.mode === 'account') return describeAccount(account())
      const source = findSource(target.sourceId)
      if (source === undefined) return { candidates: [], configured: false }
      return describeCredentials(source, target.mode, optionsFor(target), lookup)
    },
    now,
  })

  // A finished turn is when provider-side settlement has just happened, so this
  // is the most accurate moment to re-read; the store delays and coalesces.
  ctx.on('session/event', (...args) => {
    if (isTurnEnd(args[1])) store.onTurnEnd()
  })
  ctx.effect(() => store.start(), 'dsh-usage-state: refresh scheduling')

  return provideUsageState(ctx, service)
}

/**
 * Cordis entry point. The second argument is the loader's resolved config for this
 * entry — a live reference, because the exported schema is a volatile root.
 */
export function apply(ctx: PluginContextLike, config?: VolatileLike<unknown>): void {
  createUsageState(ctx, { config })
}
