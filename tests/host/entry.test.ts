import test from 'node:test'
import assert from 'node:assert/strict'

import { apply, createUsageState, inject, name, type PluginContextLike, type UsageStateDeps } from '../../src/index.ts'
import type { FetchLike } from '../../src/host/read.ts'
import { TYPERT } from '../../src/host/typert.ts'
import type { VolatileLike } from '../../src/host/settings.ts'

const BALANCE_BODY = { is_available: true, balance_infos: [{ currency: 'CNY', total_balance: '66.28' }] }

interface Timer {
  at: number
  every: number | undefined
  fn: () => void
  cancelled: boolean
}

/** A cordis-shaped context that records what the plugin asks the host for. */
function contextStub(options: { settings?: Record<string, unknown>; credentials?: Record<string, string> } = {}) {
  const provided = new Map<string, unknown>()
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
  const cleanups: Array<() => void> = []
  const timers: Timer[] = []
  let now = 0

  // The loader hands the plugin a live reference to its own entry config; other
  // namespaces are read from the entry the config editor addresses.
  const stored = options.settings?.['usage-state'] ?? {}
  const config: VolatileLike<unknown> = { get: () => stored }

  const ctx = {
    get(name: string) {
      if (name === 'credentials') {
        return {
          resolve: async (ref: string) => {
            const value = options.credentials?.[ref]
            return value === undefined ? undefined : { value, source: 'store' }
          },
          describe: async (ref: string) => ({ configured: options.credentials?.[ref] !== undefined, writable: true }),
        }
      }
      if (name === 'configEditor') {
        return {
          entries: () =>
            Object.entries(options.settings ?? {}).map(([id, entryConfig]) => ({
              options: { id },
              fiber: { config: entryConfig },
            })),
        }
      }
      return undefined
    },
    on(event: string, handler: (...args: unknown[]) => void) {
      const list = listeners.get(event) ?? []
      list.push(handler)
      listeners.set(event, list)
      return () => undefined
    },
    effect(callback: () => (() => void) | void) {
      const cleanup = callback()
      if (cleanup !== undefined) cleanups.push(cleanup)
    },
    provide(key: string, value: unknown) {
      provided.set(key, value)
    },
    timeout(fn: () => void, delay: number) {
      const timer: Timer = { at: now + delay, every: undefined, fn, cancelled: false }
      timers.push(timer)
      return () => {
        timer.cancelled = true
      }
    },
    interval(fn: () => void, delay: number) {
      const timer: Timer = { at: now + delay, every: delay, fn, cancelled: false }
      timers.push(timer)
      return () => {
        timer.cancelled = true
      }
    },
  } as unknown as PluginContextLike

  return {
    ctx,
    /** The reference the loader would pass `apply` as its second argument. */
    config,
    provided,
    listeners,
    timers,
    dispose() { for (const cleanup of cleanups.toReversed()) cleanup() },
    /** The stub's clock source, so the plugin's timers and the store agree on "now". */
    time: () => now,
    emit(event: string, ...args: unknown[]) {
      for (const handler of listeners.get(event) ?? []) handler(...args)
    },
    async advance(ms: number) {
      const target = now + ms
      for (;;) {
        const due = timers
          .filter(timer => !timer.cancelled && timer.at <= target)
          .sort((a, b) => a.at - b.at)[0]
        if (due === undefined) break
        now = due.at
        if (due.every === undefined) due.cancelled = true
        else due.at += due.every
        due.fn()
        await new Promise<void>(resolve => setImmediate(resolve))
      }
      now = target
    },
  }
}

/**
 * The deps one test needs: the entry config the loader would pass `apply`, plus the
 * seams (fetch, clock, credential fallback) it overrides.
 */
function deps(host: ReturnType<typeof contextStub>, extra: Partial<UsageStateDeps> = {}): UsageStateDeps {
  return { config: host.config, now: host.time, credentialFallback: false, ...extra }
}

const CONFIGURED = {
  'usage-state': {
    models: [{ provider: 'deepseek-official', model: 'deepseek-flash', sourceId: 'deepseek', mode: 'api' }],
  },
}

function fetchStub(): { fetch: FetchLike; urls: string[] } {
  const urls: string[] = []
  return {
    urls,
    fetch: async url => {
      urls.push(url)
      return { ok: true, status: 200, json: async () => BALANCE_BODY }
    },
  }
}

test('official OpenAI skips HTTP and credential access on startup, force, credential report, turn and interval refreshes', async () => {
  for (const scenario of [
    { provider: 'openai', providerConfig: {}, pluginConfig: {} },
    { provider: 'custom', providerConfig: { baseURL: 'https://api.openai.com/v1', apiKeyEnv: 'OPENAI_API_KEY' }, pluginConfig: {} },
    { provider: 'custom', providerConfig: {}, pluginConfig: { providers: { custom: {
      mode: 'api', sourceId: 'sub2api', baseUrl: 'https://api.openai.com/v1', apiKeyRef: 'OPENAI_API_KEY',
    } } } },
    { provider: 'sub2api-openai', providerConfig: {}, pluginConfig: { sources: { sub2api: { baseUrl: 'https://api.openai.com' } } } },
  ]) {
    const host = contextStub({ settings: {
      'usage-state': scenario.pluginConfig,
      'llm-pi-ai': { providers: { [scenario.provider]: scenario.providerConfig } },
    } })
    let credentialReads = 0
    const get = host.ctx.get.bind(host.ctx)
    host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: scenario.provider }] }
      : name === 'credentials' ? {
        resolve: async () => { credentialReads++; return { value: 'fake-openai-key', source: 'store' } },
        describe: async () => { credentialReads++; return { configured: true, writable: true } },
      } : get(name)
    const http = fetchStub()
    const service = createUsageState(host.ctx, deps(host, { fetch: http.fetch }))
    try {
      for (const force of [false, true]) {
        const state = await service.getState(force)
        assert.deepEqual(state.snapshots, {}, scenario.provider)
        assert.equal(state.sources.find(source => source.id === 'openai')?.unavailable?.reason, 'openai-public-api')
        assert.equal(JSON.stringify(state).includes('fake-openai-key'), false)
      }
      assert.deepEqual(await service.describeCredentials(), { credentials: {} })
      host.emit('session/event', 'fake-session', { type: 'turn/end' })
      await host.advance(60 * 60 * 1_000)
      assert.deepEqual(http.urls, [], scenario.provider)
      assert.equal(credentialReads, 0, scenario.provider)
    } finally { host.dispose() }
  }
})

test('state exposes origin-only hints for providers recognized from their declared endpoint', async () => {
  const host = contextStub({
    settings: { 'llm-pi-ai': { providers: { 'custom-account': {
      baseURL: 'https://url-user:url-secret@api.deepseek.com/v1?key=url-token', apiKeyEnv: 'CUSTOM_KEY',
    } } } },
    credentials: { CUSTOM_KEY: 'custom-test-key' },
  })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: 'custom-account' }] } : get(name)
  const service = createUsageState(host.ctx, deps(host, { fetch: fetchStub().fetch }))

  const state = await service.getState(false)
  const wire = JSON.parse(JSON.stringify(state)) as Record<string, unknown>

  assert.deepEqual(wire.endpointHints, { 'custom-account': 'https://api.deepseek.com' })
  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 66.28, currency: 'CNY' }])
  for (const secret of ['url-secret', 'url-token', 'custom-test-key']) assert.equal(JSON.stringify(wire).includes(secret), false)
})

test('Sub2API discovery and source overrides reuse the provider endpoint and key through RPC', async () => {
  for (const provider of ['sub2api-kimi', 'sub2api-glm', 'my-kimi']) {
    const host = contextStub({
      settings: {
        'usage-state': provider === 'my-kimi' ? { providers: { [provider]: { sourceId: 'sub2api' } } } : {},
        'llm-pi-ai': { providers: { [provider]: {
          name: 'kimi', baseURL: 'https://relay.example/v1', apiKeyEnv: 'RELAY_KEY',
        } } },
      },
      credentials: { RELAY_KEY: 'fake-relay-key' },
    })
    const get = host.ctx.get.bind(host.ctx)
    host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: provider }] } : get(name)
    const requests: Array<{ url: string; authorization: string | undefined }> = []
    const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
      requests.push({ url, authorization: init.headers.authorization })
      return { ok: true, status: 200, json: async () => ({ balance: 12.5 }) }
    } }))
    try {
      const state = await service.getState(false)
      assert.deepEqual(requests, [{ url: 'https://relay.example/v1/usage', authorization: 'Bearer fake-relay-key' }], provider)
      assert.deepEqual(state.snapshots['sub2api:api']?.balances, [{ amount: 12.5, currency: 'USD' }])
      assert.deepEqual(state.endpointHints, { [provider]: 'https://relay.example' })
      assert.equal(state.snapshots['kimi:api'], undefined)
      assert.equal(state.snapshots['zai:coding-plan'], undefined)
      const report = await service.describeCredentials()
      assert.equal(report.credentials['sub2api:api']?.ref, 'RELAY_KEY')
    } finally {
      host.dispose()
    }
  }
})

test('the first displayed provider owns both the endpoint and its credential', async () => {
  const settings = {
    order: ['relay', 'trusted'],
    providers: { relay: { sourceId: 'sub2api', mode: 'api' }, trusted: { sourceId: 'sub2api', mode: 'api' } },
  }
  const host = contextStub({ settings: {
    'usage-state': settings,
    'llm-pi-ai': { providers: {
      trusted: { baseURL: 'https://trusted.example/v1', apiKeyEnv: 'TRUSTED_KEY' },
      relay: { baseURL: 'https://relay.example/v1', apiKeyEnv: 'RELAY_KEY' },
    } },
  }, credentials: { TRUSTED_KEY: 'fake-trusted-key', RELAY_KEY: 'fake-relay-key' } })
  const requests: Array<{ url: string; authorization: string | undefined }> = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
    requests.push({ url, authorization: init.headers.authorization })
    return { ok: true, status: 200, json: async () => ({ balance: 10 }) }
  } }))
  try {
    await service.getState(true)
    assert.deepEqual(requests, [{ url: 'https://relay.example/v1/usage', authorization: 'Bearer fake-relay-key' }])
    assert.equal((await service.describeCredentials()).credentials['sub2api:api']?.ref, 'RELAY_KEY')
    settings.order = ['trusted', 'relay']
    host.emit('loader/volatile-update')
    await service.getState(true)
    assert.deepEqual(requests[1], { url: 'https://trusted.example/v1/usage', authorization: 'Bearer fake-trusted-key' })
  } finally {
    host.dispose()
  }
})

test('a custom-origin owner with a missing key cannot borrow another provider or source default', async () => {
  for (const sourceId of ['sub2api', 'deepseek']) {
    for (const declaredRef of ['MISSING_OWNER_KEY', undefined]) {
      const host = contextStub({ settings: {
        'usage-state': { order: ['owner', 'other'], providers: {
          owner: { sourceId, mode: 'api' }, other: { sourceId, mode: 'api' },
        } },
        'llm-deepseek': { apiKeyEnv: 'DEEPSEEK_NAMESPACE_KEY' },
        'llm-pi-ai': { providers: {
          other: { baseURL: 'https://other.example/v1', apiKeyEnv: 'OTHER_KEY' },
          owner: { baseURL: 'https://owner.example/v1', ...(declaredRef === undefined ? {} : { apiKeyEnv: declaredRef }) },
        } },
      }, credentials: { OTHER_KEY: 'fake-other-key', SUB2API_API_KEY: 'fake-default-key', DEEPSEEK_API_KEY: 'fake-default-key', DEEPSEEK_NAMESPACE_KEY: 'fake-namespace-key' } })
      const { fetch, urls } = fetchStub()
      const service = createUsageState(host.ctx, deps(host, { fetch }))
      try {
        const state = await service.getState(true)
        assert.deepEqual(urls, [], `${sourceId}: ${declaredRef ?? 'no owner ref'}`)
        assert.equal(state.snapshots[`${sourceId}:api`]?.error?.kind, 'config')
        assert.equal((await service.describeCredentials()).credentials[`${sourceId}:api`]?.configured, false)
      } finally {
        host.dispose()
      }
    }
  }
})

test('explicit provider and legacy source credential refs remain valid at custom origins', async () => {
  for (const legacy of [false, true]) {
    const override = { baseUrl: 'https://custom.example', apiKeyRef: 'EXPLICIT_KEY' }
    const host = contextStub({ settings: { 'usage-state': {
      providers: { deepseek: { mode: 'api', ...(legacy ? {} : override) } },
      ...(legacy ? { sources: { deepseek: override } } : {}),
    } }, credentials: { EXPLICIT_KEY: 'fake-explicit-key', DEEPSEEK_API_KEY: 'fake-default-key' } })
    const requests: Array<{ url: string; authorization: string | undefined }> = []
    const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
      requests.push({ url, authorization: init.headers.authorization })
      return { ok: true, status: 200, json: async () => BALANCE_BODY }
    } }))
    try {
      await service.getState(true)
      assert.deepEqual(requests, [{ url: 'https://custom.example/user/balance', authorization: 'Bearer fake-explicit-key' }])
      assert.equal((await service.describeCredentials()).credentials['deepseek:api']?.ref, 'EXPLICIT_KEY')
    } finally {
      host.dispose()
    }
  }
})

test('official defaults work without an owner ref but do not replace a missing declared owner ref', async () => {
  for (const declared of [false, true]) {
    const host = contextStub({ settings: {
      'usage-state': { providers: { 'deepseek-official': { mode: 'api' } } },
      ...(declared ? { 'llm-pi-ai': { providers: { 'deepseek-official': { baseURL: 'https://api.deepseek.com/v1', apiKeyEnv: 'MISSING_OWNER_KEY' } } } } : {}),
    }, credentials: { DEEPSEEK_API_KEY: 'fake-default-key' } })
    const { fetch, urls } = fetchStub()
    const service = createUsageState(host.ctx, deps(host, { fetch }))
    try {
      const state = await service.getState(true)
      assert.deepEqual(urls, declared ? [] : ['https://api.deepseek.com/user/balance'])
      assert.equal(state.snapshots['deepseek:api']?.error?.kind, declared ? 'config' : undefined)
    } finally {
      host.dispose()
    }
  }
})

test('disposing the plugin aborts its pending HTTP request', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'fake-key' } })
  let signal: AbortSignal | undefined
  let release: (() => void) | undefined
  const response = new Promise<void>(resolve => { release = resolve })
  const service = createUsageState(host.ctx, deps(host, { fetch: async (_url, init) => {
    signal = init.signal
    await response
    return { ok: true, status: 200, json: async () => BALANCE_BODY }
  } }))
  const pending = service.getState(true)
  await new Promise<void>(resolve => setImmediate(resolve))
  host.dispose()
  release?.()
  const state = await pending
  assert.equal(signal?.aborted, true)
  assert.deepEqual(state.snapshots, {})
})

test('disposing the plugin prevents mirror requests after a late HTTP failure', async () => {
  const host = contextStub({ settings: { 'usage-state': { providers: { 'glm-coding': {} } } }, credentials: { ZAI_API_KEY: 'fake-key' } })
  let release: (() => void) | undefined
  const response = new Promise<void>(resolve => { release = resolve })
  const urls: string[] = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async url => {
    urls.push(url)
    if (urls.length === 1) await response
    return { ok: false, status: 401, json: async () => ({}) }
  } }))
  const pending = service.getState(true)
  await new Promise<void>(resolve => setImmediate(resolve))
  host.dispose()
  release?.()
  await pending
  assert.deepEqual(urls, ['https://open.bigmodel.cn/api/monitor/usage/quota/limit'])
})

test('a malformed balance response keeps the last successful reading and exposes a parse failure', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  let malformed = false
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async () => ({ ok: true, status: 200, json: async () => malformed
      ? { balance_infos: [{ currency: 'CNY', total_balance: 'bad' }] }
      : BALANCE_BODY }),
  }))
  await service.getState(false)
  malformed = true
  const state = await service.getState(true)

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 66.28, currency: 'CNY' }])
  assert.equal(state.snapshots['deepseek:api']?.stale, true)
  assert.equal(state.snapshots['deepseek:api']?.error?.kind, 'parse')
})

test('rotating a credential at the same ref refreshes the effective account identity', async () => {
  const credentials = { DEEPSEEK_API_KEY: 'first-test-key' }
  const host = contextStub({ settings: CONFIGURED, credentials })
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async (_url, init) => ({ ok: true, status: 200, json: async () => ({ balance_infos: [{
      currency: 'CNY', total_balance: init.headers.authorization === 'Bearer first-test-key' ? '11' : '22',
    }] }) }),
  }))
  await service.getState(false)
  credentials.DEEPSEEK_API_KEY = 'second-test-key'
  const state = await service.getState(false)

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
  assert.equal(JSON.stringify(state).includes('second-test-key'), false)
})

test('a lookup started before an ABA configuration edit is resolved again before querying', async () => {
  const settings = { providers: { deepseek: { mode: 'api', apiKeyRef: 'FIRST_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings } })
  const get = host.ctx.get.bind(host.ctx)
  let release: (() => void) | undefined
  const gate = new Promise<void>(resolve => { release = resolve })
  let lookups = 0
  host.ctx.get = name => name === 'credentials' ? {
    resolve: async () => {
      const first = ++lookups === 1
      if (first) await gate
      return { value: first ? 'old-test-key' : 'new-test-key', source: 'store' }
    },
    describe: async () => ({ configured: true, writable: true }),
  } : get(name)
  const service = createUsageState(host.ctx, deps(host, { fetch: async (_url, init) => ({
    ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY',
      total_balance: init.headers.authorization === 'Bearer old-test-key' ? '11' : '22' }] }),
  }) }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.apiKeyRef = 'SECOND_KEY'
  host.emit('loader/volatile-update')
  settings.providers.deepseek.apiKeyRef = 'FIRST_KEY'
  host.emit('loader/volatile-update')
  release?.()
  const state = await pending

  assert.equal(lookups, 2)
  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
})

test('changing the DSH-declared credential ref invalidates an in-flight account request', async () => {
  const declared = { apiKeyEnv: 'FIRST_KEY' }
  const host = contextStub({ settings: { ...CONFIGURED, 'llm-deepseek': declared },
    credentials: { FIRST_KEY: 'first-test-key', SECOND_KEY: 'second-test-key' } })
  let release: (() => void) | undefined
  const gate = new Promise<void>(resolve => { release = resolve })
  const service = createUsageState(host.ctx, deps(host, { fetch: async (_url, init) => {
    const first = init.headers.authorization === 'Bearer first-test-key'
    if (first) await gate
    return { ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: first ? '11' : '22' }] }) }
  } }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  declared.apiKeyEnv = 'SECOND_KEY'
  host.emit('loader/volatile-update')
  release?.()
  const state = await pending

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
})

test('disposing the plugin prevents a superseded response from starting another account request', async () => {
  const settings = { providers: { deepseek: { mode: 'api', baseUrl: 'https://first.example', apiKeyRef: 'DEEPSEEK_API_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  let release: (() => void) | undefined
  const gate = new Promise<void>(resolve => { release = resolve })
  const urls: string[] = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async url => {
    urls.push(url)
    if (url.startsWith('https://first.example/')) await gate
    return { ok: true, status: 200, json: async () => BALANCE_BODY }
  } }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.baseUrl = 'https://second.example'
  host.emit('loader/volatile-update')
  host.dispose()
  release?.()
  const state = await pending

  assert.deepEqual(urls, ['https://first.example/user/balance'])
  assert.deepEqual(state.snapshots, {})
})

test('deleting the last live provider stops polling its retained configuration', async () => {
  let providers = ['deepseek-official']
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => providers.map(id => ({ id })) } : get(name)
  const { fetch, urls } = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch }))
  await service.getState(false)

  providers = []
  host.emit('loader/volatile-update')
  await host.advance(300_000)
  const state = await service.getState(false)

  assert.equal(urls.length, 1)
  assert.deepEqual(state.snapshots, {})
})

test('provider error details cannot echo the resolved key across RPC', async () => {
  const key = 'echoed-test-secret'
  const host = contextStub({ settings: { 'usage-state': { providers: { zai: { mode: 'coding-plan' } } } },
    credentials: { ZAI_API_KEY: key } })
  const service = createUsageState(host.ctx, deps(host, { fetch: async () => ({
    ok: true, status: 200, json: async () => ({ success: false, code: 1000, msg: `Rejected Authorization: Bearer ${key}` }),
  }) }))

  const state = await service.getState(false)

  assert.equal(state.snapshots['zai:coding-plan']?.error?.kind, 'auth')
  assert.equal(JSON.stringify(state).includes(key), false)
  assert.match(state.snapshots['zai:coding-plan']?.error?.detail ?? '', /Rejected Authorization/)
})

test('the plugin declares its cordis identity', () => {
  assert.equal(name, 'usage-state')
  // The timer service (`timer` → `std:timer` in DSH 0.4) is resolved at runtime:
  // a static declaration could only ever match one host generation.
  assert.equal(inject.includes('timer'), false)
  assert.equal(inject.includes('std:timer'), false)
})

test('applying the plugin provides the service under the name the gateway resolves', () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch } = fetchStub()

  const service = createUsageState(host.ctx, deps(host, { fetch }))

  assert.equal(host.provided.get('usageState'), service)

  // Mirrors dsh-api-gateway's readBinding: `service` is the service OBJECT, and a
  // string there fails every dispatch with gateway/binding-invalid.
  const binding = (service as unknown as { typertRemote?: { service: unknown; serviceKey: string; namespace: string } })
    .typertRemote
  assert.equal(binding?.service, service)
  assert.equal(binding?.serviceKey, 'usageState')
  assert.equal(binding?.namespace, 'usageState')
  assert.equal(Object.keys(service).includes('typertRemote'), false, 'the binding is hidden from enumeration')
})

test('getState reads the configured model and returns its balance', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch, urls } = fetchStub()

  const service = createUsageState(host.ctx, deps(host, { fetch }))
  const state = await service.getState(false)

  assert.deepEqual(urls, ['https://api.deepseek.com/user/balance'])
  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 66.28, currency: 'CNY' }])
  assert.equal(state.sources.length, 9)
  assert.equal(state.sources.find(source => source.id === 'openai')?.unavailable?.reason, 'openai-public-api')
})

const OPENCODE_BODY = {
  usage: {
    rolling: { status: 'ok', percent: 12.5, resetsAt: '2026-09-21T10:08:43.658Z' },
    weekly: { status: 'ok', percent: 6, resetsAt: '2026-09-28T00:00:00.658Z' },
    monthly: { status: 'ok', percent: 2, resetsAt: '2026-10-21T03:42:07.658Z' },
  },
}

test('both OpenCode Go routes share one target, one request and one 5h/7d/30d reading', async () => {
  const host = contextStub({
    settings: { 'usage-state': { providers: { 'opencode-go': {}, 'opencode-go-deepseek': {} } } },
    credentials: { OPENCODE_GO_API_KEY: 'sk-go' },
  })
  const urls: string[] = []
  const fetch: FetchLike = async url => {
    urls.push(url)
    return { ok: true, status: 200, json: async () => OPENCODE_BODY }
  }

  const service = createUsageState(host.ctx, deps(host, { fetch }))
  const state = await service.getState(false)

  assert.deepEqual(urls, ['https://opencode.ai/zen/go/v1/usage'])
  assert.deepEqual(state.snapshots['opencode:coding-plan']?.windows.map(window => window.id), ['5h', '7d', '30d'])
  assert.equal(state.snapshots['opencode:coding-plan']?.windows[0]?.usedPercent, 12.5)
})

test('a model nobody configured produces no poll target at all', async () => {
  const host = contextStub({ settings: {}, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch, urls } = fetchStub()

  const service = createUsageState(host.ctx, deps(host, { fetch }))
  const state = await service.getState(false)

  assert.deepEqual(urls, [])
  assert.deepEqual(state.snapshots, {})
})

test('a missing credential is reported as a configuration problem, not a fake balance', async () => {
  const host = contextStub({ settings: CONFIGURED })
  const { fetch, urls } = fetchStub()

  const service = createUsageState(host.ctx, deps(host, { fetch }))
  const state = await service.getState(false)

  assert.deepEqual(urls, [])
  assert.equal(state.snapshots['deepseek:api']?.error?.kind, 'config')
})

test('describeCredentials reports status for every configured target without a secret', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const service = createUsageState(host.ctx, deps(host, { fetch: fetchStub().fetch }))

  const report = await service.describeCredentials()

  assert.deepEqual(Object.keys(report.credentials), ['deepseek:api'])
  const description = report.credentials['deepseek:api']
  assert.equal(description?.configured, true)
  assert.equal(description?.ref, 'DEEPSEEK_API_KEY')
  assert.equal(JSON.stringify(report).includes('sk-test'), false)
})

test('the provider-configured apiKeyEnv is probed before the built-in ref', async () => {
  const host = contextStub({
    settings: { ...CONFIGURED, 'llm-deepseek': { apiKeyEnv: 'TEAM_KEY' } },
    credentials: { TEAM_KEY: 'sk-team', DEEPSEEK_API_KEY: 'sk-personal' },
  })
  const service = createUsageState(host.ctx, deps(host, { fetch: fetchStub().fetch }))

  const report = await service.describeCredentials()

  assert.equal(report.credentials['deepseek:api']?.ref, 'TEAM_KEY')
})

test('a finished turn schedules a refresh, and the idle timer keeps polling', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch, urls } = fetchStub()

  createUsageState(host.ctx, deps(host, { fetch }))

  host.emit('session/event', { id: 's1' }, { type: 'turn/end' })
  host.emit('session/event', { id: 's1' }, { type: 'tool/call' })
  assert.equal(urls.length, 0, 'the refresh waits for the provider to settle')

  await host.advance(2000)
  assert.equal(urls.length, 1)

  await host.advance(5 * 60_000)
  assert.equal(urls.length, 2, 'the idle timer keeps the reading fresh')
})

test('apply() takes the loader config reference as its second argument', () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })

  assert.doesNotThrow(() => {
    apply(host.ctx, host.config)
  })
  assert.ok(host.provided.get('usageState') !== undefined)
})

test('a provider that declares a base URL is polled at that host', async () => {
  const host = contextStub({
    settings: {
      'usage-state': { providers: { 'zai-coding': { mode: 'coding-plan' } } },
      // Exactly how a DSH provider profile declares its API base.
      'llm-pi-ai': { providers: { 'zai-coding': { apiKeyEnv: 'ZAI_KEY', baseURL: 'https://api.z.ai/api/paas/v4' } } },
    },
    credentials: { ZAI_KEY: 'sk-zai' },
  })
  const urls: string[] = []
  const fetch: FetchLike = async url => {
    urls.push(url)
    return {
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        data: {
          limits: [
            { type: 'TOKENS_LIMIT', unit: 3, number: 5, percentage: 42 },
            { type: 'TOKENS_LIMIT', unit: 6, number: 1, percentage: 18 },
          ],
        },
      }),
    }
  }

  const service = createUsageState(host.ctx, deps(host, { fetch }))
  const state = await service.getState(false)

  assert.deepEqual(urls, ['https://api.z.ai/api/monitor/usage/quota/limit'])
  assert.deepEqual(state.snapshots['zai:coding-plan']?.windows.map(window => window.id), ['5h', '7d'])
})

test('a provider credential override selects the requested account for readings and descriptions', async () => {
  const host = contextStub({
    settings: { 'usage-state': { providers: { deepseek: { mode: 'api', apiKeyRef: 'TEAM_KEY' } } } },
    credentials: { TEAM_KEY: 'team-test-key', DEEPSEEK_API_KEY: 'default-test-key' },
  })
  const headers: string[] = []
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async (_url, init) => {
      headers.push(init.headers.authorization ?? '')
      return { ok: true, status: 200, json: async () => BALANCE_BODY }
    },
  }))

  await service.getState(false)
  const report = await service.describeCredentials()

  assert.deepEqual(headers, ['Bearer team-test-key'])
  assert.equal(report.credentials['deepseek:api']?.ref, 'TEAM_KEY')
  assert.equal(JSON.stringify(report).includes('team-test-key'), false)
})

test('pinning a provider endpoint does not send its key to a regional mirror', async () => {
  const host = contextStub({
    settings: { 'usage-state': { providers: { zai: { mode: 'coding-plan', baseUrl: 'https://api.z.ai' } } } },
    credentials: { ZAI_API_KEY: 'region-test-key' },
  })
  const urls: string[] = []
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async url => {
      urls.push(url)
      return { ok: false, status: 401, json: async () => ({}) }
    },
  }))

  const state = await service.getState(false)

  assert.deepEqual(urls, ['https://api.z.ai/api/monitor/usage/quota/limit'])
  assert.equal(state.snapshots['zai:coding-plan']?.error?.kind, 'auth')
})

test('explicit provider account settings win over legacy source defaults', async () => {
  const host = contextStub({
    settings: { 'usage-state': {
      providers: { deepseek: { mode: 'api', baseUrl: 'https://team.example', apiKeyRef: 'TEAM_KEY' } },
      sources: { deepseek: { baseUrl: 'https://legacy.example', apiKeyRef: 'LEGACY_KEY' } },
    } },
    credentials: { TEAM_KEY: 'team-test-key', LEGACY_KEY: 'legacy-test-key' },
  })
  const requests: Array<{ url: string; authorization: string | undefined }> = []
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async (url, init) => {
      requests.push({ url, authorization: init.headers.authorization })
      return { ok: true, status: 200, json: async () => BALANCE_BODY }
    },
  }))

  await service.getState(false)

  assert.deepEqual(requests, [{ url: 'https://team.example/user/balance', authorization: 'Bearer team-test-key' }])
})

test('changing the provider endpoint does not reuse the previous account reading', async () => {
  const settings = { providers: { deepseek: { mode: 'api', baseUrl: 'https://first.example', apiKeyRef: 'DEEPSEEK_API_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'account-test-key' } })
  const urls: string[] = []
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async url => {
      urls.push(url)
      const total_balance = url.startsWith('https://first.example/') ? '11' : '22'
      return { ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance }] }) }
    },
  }))

  await service.getState(false)
  settings.providers.deepseek.baseUrl = 'https://second.example'
  host.emit('loader/volatile-update')
  const state = await service.getState(false)

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
  assert.deepEqual(urls, ['https://first.example/user/balance', 'https://second.example/user/balance'])
  assert.equal(JSON.stringify(state).includes('account-test-key'), false)
})

test('a late response from the previous endpoint cannot replace the new account reading', async () => {
  const settings = { providers: { deepseek: { mode: 'api', baseUrl: 'https://first.example', apiKeyRef: 'DEEPSEEK_API_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'account-test-key' } })
  let release: (() => void) | undefined
  const firstResponse = new Promise<void>(resolve => { release = resolve })
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async url => {
      const first = url.startsWith('https://first.example/')
      if (first) await firstResponse
      return { ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: first ? '11' : '22' }] }) }
    },
  }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.baseUrl = 'https://second.example'
  host.emit('loader/volatile-update')
  await service.getState(true)
  release?.()
  const state = await pending

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
  assert.deepEqual((await service.getState(false)).snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
})

test('returning to an earlier endpoint still rejects its older in-flight response', async () => {
  const settings = { providers: { deepseek: { mode: 'api', baseUrl: 'https://first.example', apiKeyRef: 'DEEPSEEK_API_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'account-test-key' } })
  let release: (() => void) | undefined
  const firstResponse = new Promise<void>(resolve => { release = resolve })
  let firstRequests = 0
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async url => {
      const first = url.startsWith('https://first.example/')
      let amount = '22'
      if (first) {
        firstRequests++
        amount = firstRequests === 1 ? '11' : '33'
        if (firstRequests === 1) await firstResponse
      }
      return { ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: amount }] }) }
    },
  }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.baseUrl = 'https://second.example'
  host.emit('loader/volatile-update')
  await service.getState(true)
  settings.providers.deepseek.baseUrl = 'https://first.example'
  host.emit('loader/volatile-update')
  await service.getState(true)
  release?.()
  const state = await pending

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 33, currency: 'CNY' }])
})

test('polling state preserves the host idle cadence while explicit refresh remains immediate', async () => {
  const host = contextStub({ settings: CONFIGURED, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch, urls } = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch }))

  await service.getState(false)
  await host.advance(60_000)
  await service.getState(false)
  assert.equal(urls.length, 1, 'a browser state poll does not become an idle API refresh')

  await host.advance(240_000)
  await service.getState(false)
  assert.equal(urls.length, 2, 'the host refreshes at the configured five-minute cadence')

  await service.getState(true)
  assert.equal(urls.length, 3, 'an explicit refresh can bypass the successful minimum interval')
})

test('editing the idle interval reschedules the running host timer', async () => {
  const settings = { ...CONFIGURED['usage-state'], refresh: { intervalMinutes: 5 } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'sk-test' } })
  const { fetch, urls } = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch }))
  await service.getState(false)

  settings.refresh.intervalMinutes = 1
  host.emit('loader/volatile-update')
  await host.advance(59_999)
  assert.equal(urls.length, 1)
  await host.advance(1)
  assert.equal(urls.length, 2, 'the new one-minute interval is effective without remounting')
})

test('a configuration edit invalidates an in-flight response before the next browser poll', async () => {
  const settings = { providers: { deepseek: { mode: 'api', baseUrl: 'https://first.example', apiKeyRef: 'DEEPSEEK_API_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings }, credentials: { DEEPSEEK_API_KEY: 'account-test-key' } })
  let release: (() => void) | undefined
  const firstResponse = new Promise<void>(resolve => { release = resolve })
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async url => {
      const first = url.startsWith('https://first.example/')
      if (first) await firstResponse
      return { ok: true, status: 200, json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: first ? '11' : '22' }] }) }
    },
  }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.baseUrl = 'https://second.example'
  host.emit('loader/volatile-update')
  release?.()
  const state = await pending

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
})

test('a delayed credential lookup cannot restore the previous provider configuration', async () => {
  const settings = { providers: { deepseek: { mode: 'api', apiKeyRef: 'FIRST_KEY' } } }
  const host = contextStub({ settings: { 'usage-state': settings } })
  const get = host.ctx.get.bind(host.ctx)
  let release: (() => void) | undefined
  const lookup = new Promise<void>(resolve => { release = resolve })
  host.ctx.get = name => name === 'credentials' ? {
    resolve: async (ref: string) => {
      if (ref === 'FIRST_KEY') await lookup
      return { value: ref === 'FIRST_KEY' ? 'first-test-key' : 'second-test-key', source: 'store' }
    },
    describe: async () => ({ configured: true, writable: true }),
  } : get(name)
  const service = createUsageState(host.ctx, deps(host, {
    fetch: async (_url, init) => ({
      ok: true, status: 200,
      json: async () => ({ balance_infos: [{ currency: 'CNY', total_balance: init.headers.authorization === 'Bearer first-test-key' ? '11' : '22' }] }),
    }),
  }))

  const pending = service.getState(false)
  await new Promise<void>(resolve => setImmediate(resolve))
  settings.providers.deepseek.apiKeyRef = 'SECOND_KEY'
  host.emit('loader/volatile-update')
  await service.getState(true)
  release?.()
  const state = await pending

  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 22, currency: 'CNY' }])
})

test('Kimi and Moonshot auto discovery reads separate credentials, crosses RPC, and preserves stale quotas', async () => {
  const host = contextStub({ settings: { 'llm-pi-ai': { providers: {
    moonshot: { baseURL: 'https://api.moonshot.ai/v1', apiKeyEnv: 'WALLET_KEY' },
    'custom-code': { baseURL: 'https://api.kimi.ai/coding/v1', apiKeyEnv: 'CODE_KEY' },
  } } }, credentials: { WALLET_KEY: 'fake-wallet', CODE_KEY: 'fake-code' } })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: 'moonshot' }, { id: 'custom-code' }] } : get(name)
  const requests: Array<{ url: string; key: string }> = []
  let failure: 'auth' | 'parse' | undefined
  const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
    requests.push({ url, key: init.headers.authorization! })
    if (url.includes('moonshot')) return { ok: true, status: 200, json: async () => ({ code: 0, data: { available_balance: 100 } }) }
    assert.equal(init.headers['user-agent'], 'KimiCLI/1.6')
    return { ok: failure !== 'auth', status: failure === 'auth' ? 401 : 200, json: async () => failure === 'parse' ? {} : ({
      usages: { limit_5h: { used_ratio: 0.25 }, limit_month_total: { used_ratio: 0.5 } },
    }) }
  } }))
  const state = await service.getState(false)
  assert.deepEqual(requests, [
    { url: 'https://api.moonshot.ai/v1/users/me/balance', key: 'Bearer fake-wallet' },
    { url: 'https://api.kimi.ai/coding/v1/usages', key: 'Bearer fake-code' },
  ])
  // `api.moonshot.ai` is Moonshot's Global host, which settles in USD rather than CNY.
  assert.deepEqual(state.snapshots['kimi:api']?.balances, [{ amount: 100, currency: 'USD' }])
  assert.deepEqual(state.snapshots['kimi:coding-plan']?.windows, [{ id: '5h', usedPercent: 25 }, { id: 'month', usedPercent: 50 }])
  const invocation = TYPERT.invocations.find(invocation => invocation.method === 'getState')!
  const codec = invocation.result.create() as { parse(value: unknown): unknown }
  codec.parse(JSON.parse(JSON.stringify(state)))
  const report = await service.describeCredentials()
  assert.equal(report.credentials['kimi:api']?.ref, 'WALLET_KEY')
  assert.equal(report.credentials['kimi:coding-plan']?.ref, 'CODE_KEY')
  for (const kind of ['auth', 'parse'] as const) {
    failure = kind
    const stale = (await service.getState(true)).snapshots['kimi:coding-plan']!
    assert.deepEqual(stale.windows, state.snapshots['kimi:coding-plan']?.windows)
    assert.equal(stale.error?.kind, kind)
    assert.equal(stale.stale, true)
  }
  for (const secret of ['fake-code', 'fake-wallet']) assert.equal(JSON.stringify({ state, report }).includes(secret), false)
  host.dispose()
})

test('desktop account login reads its wallets without resolving or using an API key', async () => {
  const host = contextStub({ credentials: { DEEPSEEK_API_KEY: 'unrelated-api-key' } })
  const get = host.ctx.get.bind(host.ctx)
  let accountReads = 0
  const account = {
    getPlatformSession: async () => ({ origin: 'https://platform.deepseek.com', token: 'account-token' }),
    getBalance: async () => {
      accountReads++
      return { status: 'ready', value: [{ currency: 'CNY', balance: '12.50' }], bonusWallets: [{ currency: 'CNY', balance: '3.25' }] }
    },
  }
  host.ctx.get = name => name === 'deepseekAccount' ? account
    : name === 'llm' ? { listProviders: () => [{ id: 'deepseek-account' }, { id: 'deepseek-official' }] } : get(name)
  const http = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch: http.fetch }))
  const state = await service.getState(false)
  assert.deepEqual(state.snapshots['deepseek:account']?.balances, [{ amount: 15.75, currency: 'CNY', granted: 3.25, toppedUp: 12.5 }])
  assert.deepEqual(state.snapshots['deepseek:api']?.balances, [{ amount: 66.28, currency: 'CNY' }])
  assert.equal(accountReads, 1)
  assert.deepEqual(http.urls, ['https://api.deepseek.com/user/balance'])
  const report = await service.describeCredentials()
  assert.deepEqual(report.credentials['deepseek:account'], { candidates: [], configured: true, source: 'account', writable: false })
  assert.doesNotMatch(JSON.stringify({ state, report }), /account-token|unrelated-api-key/)
})

function accountHarness(options: { present?: boolean; apiKey?: string } = {}) {
  const host = contextStub({
    // Account mode must ignore both inherited and explicit API credentials/endpoints.
    settings: { 'usage-state': { providers: { 'deepseek-account': {
      mode: 'account', apiKeyRef: 'UNRELATED_KEY', baseUrl: 'https://unrelated.example',
    } } } },
    credentials: { DEEPSEEK_API_KEY: options.apiKey ?? 'other-account-key', UNRELATED_KEY: 'override-key' },
  })
  let token: string | undefined = 'first-login'
  let balance: unknown = { status: 'ready', value: [{ currency: 'CNY', balance: '9' }], bonusWallets: [] }
  let read = async () => balance
  let reads = 0
  const account = {
    getPlatformSession: async () => token === undefined ? null : { token, origin: 'https://platform.deepseek.com' },
    getBalance: async () => { reads++; return read() },
  }
  const get = host.ctx.get.bind(host.ctx)
  const lookedUp: string[] = []
  host.ctx.get = name => name === 'deepseekAccount' ? (options.present === false ? undefined : account)
    : name === 'llm' ? { listProviders: () => [{ id: 'deepseek-account' }] }
    : name === 'credentials' ? { resolve: async (ref: string) => { lookedUp.push(ref); return undefined } } : get(name)
  const http = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch: http.fetch }))
  return { host, service, http, lookedUp, reads: () => reads,
    setToken(value: string | undefined) { token = value },
    setBalance(value: unknown) { balance = value },
    setRead(value: () => Promise<unknown>) { read = value },
  }
}

test('account mode without the host service never falls back to API credentials or endpoint overrides', async () => {
  const h = accountHarness({ present: false })
  const state = await h.service.getState(false)
  assert.deepEqual(h.http.urls, [])
  assert.deepEqual(h.lookedUp, [])
  assert.equal(state.snapshots['deepseek:account']?.error?.kind, 'config')
  assert.deepEqual((await h.service.describeCredentials()).credentials['deepseek:account'], {
    candidates: [], configured: false, source: 'account', writable: false,
  })
})

test('account sign-out and replacement login clear cached balances even during the success throttle', async () => {
  const h = accountHarness()
  assert.equal((await h.service.getState(false)).snapshots['deepseek:account']?.balances[0]?.amount, 9)
  h.setToken(undefined)
  const signedOut = await h.service.getState(false)
  assert.deepEqual(signedOut.snapshots['deepseek:account']?.balances, [])
  assert.equal(signedOut.snapshots['deepseek:account']?.stale, undefined)
  assert.equal(signedOut.snapshots['deepseek:account']?.error?.kind, 'config')
  h.setToken('replacement-login')
  h.setBalance({ status: 'ready', value: [{ currency: 'USD', balance: '0' }], bonusWallets: [] })
  assert.deepEqual((await h.service.getState(false)).snapshots['deepseek:account']?.balances, [
    { amount: 0, currency: 'USD', toppedUp: 0, granted: 0 },
  ])
  assert.equal(h.reads(), 2)
  assert.deepEqual(h.lookedUp, [])
  assert.deepEqual(h.http.urls, [])
})

test('failed or invalid account wallets retain only the same login success as stale', async () => {
  const h = accountHarness()
  await h.service.getState(false)
  for (const [body, kind] of [[{ status: 'failed' }, 'http'], [{ status: 'ready', value: [{ currency: 'CNY', balance: 'NaN' }], bonusWallets: [] }, 'parse']] as const) {
    h.setBalance(body)
    const snapshot = (await h.service.getState(true)).snapshots['deepseek:account']
    assert.equal(snapshot?.balances[0]?.amount, 9)
    assert.equal(snapshot?.stale, true)
    assert.equal(snapshot?.error?.kind, kind)
  }
  h.setToken('new-account')
  const snapshot = (await h.service.getState(false)).snapshots['deepseek:account']
  assert.deepEqual(snapshot?.balances, [])
  assert.equal(snapshot?.stale, undefined)
})

test('late account balance cannot populate the cache after login changes', async () => {
  const h = accountHarness()
  let release!: (value: unknown) => void
  let started!: () => void
  const start = new Promise<void>(resolve => { started = resolve })
  h.setRead(() => { started(); return new Promise(resolve => { release = resolve }) })
  const pending = h.service.getState(false)
  await start
  h.setToken('second-account')
  h.setRead(async () => ({ status: 'ready', value: [{ currency: 'CNY', balance: '22' }], bonusWallets: [] }))
  release({ status: 'ready', value: [{ currency: 'CNY', balance: '999' }], bonusWallets: [] })
  assert.equal((await pending).snapshots['deepseek:account']?.balances[0]?.amount, 22)
  assert.equal((await h.service.getState(false)).snapshots['deepseek:account']?.balances[0]?.amount, 22)
})

test('host sign-out event clears an account read and rejects its late result', async () => {
  const h = accountHarness()
  await h.service.getState(false)
  let release!: (value: unknown) => void
  let started!: () => void
  const start = new Promise<void>(resolve => { started = resolve })
  h.setRead(() => { started(); return new Promise(resolve => { release = resolve }) })
  const pending = h.service.getState(true)
  await start
  h.setToken(undefined)
  h.host.emit('deepseek-account/signed-out')
  release({ status: 'ready', value: [{ currency: 'CNY', balance: '999' }], bonusWallets: [] })
  const snapshot = (await pending).snapshots['deepseek:account']
  assert.deepEqual(snapshot?.balances, [])
  assert.equal(snapshot?.error?.kind, 'config')
})

test('arbitrary account service errors never expose grants in RPC failures', async () => {
  const h = accountHarness()
  h.setRead(async () => { throw new Error('authorization first-login private details') })
  const state = await h.service.getState(false)
  assert.equal(state.snapshots['deepseek:account']?.error?.kind, 'http')
  assert.doesNotMatch(JSON.stringify(state), /first-login|private details/)
})

test('DSH 0.3 built-in Kimi, Moonshot and MiniMax routes work without explicit baseURL', async () => {
  const records: Record<string, unknown> = {
    'llm-pi-ai/kimi-coding': { kind: 'grant', payload: { type: 'oauth', access: 'kimi-oauth-access', refresh: 'refresh-secret', expires: Date.now() + 600_000 } },
  }
  const keys: Record<string, string> = { MOONSHOTAI_API_KEY: 'moonshot-global-key', MINIMAX_CN_API_KEY: 'minimax-cn-key' }
  const host = contextStub({ settings: { 'llm-pi-ai': { providers: {
    'kimi-coding': {},
    moonshotai: { apiKeyEnv: 'MOONSHOTAI_API_KEY' },
    'minimax-cn': { apiKeyEnv: 'MINIMAX_CN_API_KEY' },
  } } } })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm'
    ? {
        listProviders: () => [{ id: 'kimi-coding' }, { id: 'moonshotai' }, { id: 'minimax-cn' }],
        listConfigurableProviders: () => [
          { provider: 'kimi-coding', defaultBaseURL: 'https://api.kimi.com/coding/v1', nativeAuth: { env: ['KIMI_API_KEY'], oauth: true } },
          { provider: 'moonshotai', defaultBaseURL: 'https://api.moonshot.ai/v1', nativeAuth: { env: ['MOONSHOT_API_KEY'], oauth: false } },
          { provider: 'minimax-cn', defaultBaseURL: 'https://api.minimaxi.com/anthropic', nativeAuth: { env: ['MINIMAX_CN_API_KEY'], oauth: false } },
        ],
      }
    : name === 'credentials'
      ? {
          resolve: async (ref: string) => keys[ref] === undefined ? undefined : { value: keys[ref]!, source: 'store' },
          describe: async (ref: string) => ({ configured: keys[ref] !== undefined, writable: true }),
          readRecord: async (key: string) => records[key],
        }
      : get(name)
  const requests: Array<{ url: string; authorization?: string; userAgent?: string }> = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
    requests.push({ url, authorization: init.headers.authorization, userAgent: init.headers['user-agent'] })
    if (url.includes('kimi.com')) return { ok: true, status: 200, json: async () => ({ usages: { limit_5h: { used_ratio: 0.2 }, limit_month_total: { used_ratio: 0.4 } } }) }
    if (url.includes('moonshot.ai')) return { ok: true, status: 200, json: async () => ({ code: 0, data: { available_balance: 49.58 } }) }
    return { ok: true, status: 200, json: async () => ({ model_remains: [{ model_name: 'general', current_interval_used_percent: '8%', current_weekly_used_percent: '19%', end_time: 1796731215319, weekly_end_time: 1797274352477 }], base_resp: { status_code: 0 } }) }
  } }))
  try {
    const state = await service.getState(true)
    assert.deepEqual([...requests].sort((a, b) => a.url.localeCompare(b.url)), [
      { url: 'https://api.kimi.com/coding/v1/usages', authorization: 'Bearer kimi-oauth-access', userAgent: 'KimiCLI/1.6' },
      { url: 'https://api.minimax.cn/backend/account/token_plan/remains_percent', authorization: 'Bearer minimax-cn-key', userAgent: undefined },
      { url: 'https://api.moonshot.ai/v1/users/me/balance', authorization: 'Bearer moonshot-global-key', userAgent: undefined },
    ])
    assert.deepEqual(state.snapshots['kimi:coding-plan']?.windows.map(window => window.id), ['5h', 'month'])
    assert.deepEqual(state.snapshots['kimi:api']?.balances, [{ amount: 49.58, currency: 'USD' }])
    assert.deepEqual(state.snapshots['minimax:coding-plan']?.windows.map(window => window.id), ['5h', '7d'])
    const report = await service.describeCredentials()
    assert.equal(report.credentials['kimi:coding-plan']?.ref, 'llm-pi-ai/kimi-coding')
    assert.equal(report.credentials['minimax:coding-plan']?.ref, 'MINIMAX_CN_API_KEY')
    assert.equal(JSON.stringify({ state, report }).includes('kimi-oauth-access'), false)
    assert.equal(JSON.stringify({ state, report }).includes('refresh-secret'), false)
  } finally { host.dispose() }
})

test('stored pi-ai OAuth logins are never sent to custom origin overrides', async () => {
  const host = contextStub({
    settings: {
      'usage-state': { providers: { 'kimi-coding': { mode: 'coding-plan', baseUrl: 'https://relay.example', apiKeyRef: 'RELAY_KEY' } } },
      'llm-pi-ai': { providers: { 'kimi-coding': {} } },
    },
  })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: 'kimi-coding' }] }
    : name === 'credentials' ? {
        resolve: async (ref: string) => ref === 'RELAY_KEY' ? { value: 'relay-key', source: 'store' } : undefined,
        describe: async (ref: string) => ({ configured: ref === 'RELAY_KEY', writable: true }),
        readRecord: async () => ({ kind: 'grant', payload: { type: 'oauth', access: 'oauth-secret', expires: Date.now() + 60_000 } }),
      } : get(name)
  const seen: string[] = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async (_url, init) => {
    seen.push(init.headers.authorization ?? '')
    return { ok: true, status: 200, json: async () => ({ usages: { limit_5h: { used_ratio: 0.1 } } }) }
  } }))
  try {
    await service.getState(true)
    assert.deepEqual(seen, ['Bearer relay-key'])
  } finally { host.dispose() }
})

test('an explicit owner apiKeyEnv that is unset does not fall back to the stored login record', async () => {
  const host = contextStub({
    settings: { 'llm-pi-ai': { providers: { 'kimi-coding': { apiKeyEnv: 'MISSING_KIMI_KEY' } } } },
  })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: 'kimi-coding' }] }
    : name === 'credentials' ? {
        resolve: async () => undefined,
        describe: async () => ({ configured: false, writable: true }),
        readRecord: async () => ({ kind: 'grant', payload: { type: 'oauth', access: 'oauth-secret', expires: Date.now() + 60_000 } }),
      } : get(name)
  const { fetch, urls } = fetchStub()
  const service = createUsageState(host.ctx, deps(host, { fetch }))
  try {
    const state = await service.getState(true)
    assert.deepEqual(urls, [])
    assert.equal(state.snapshots['kimi:coding-plan']?.error?.kind, 'config')
    const report = await service.describeCredentials()
    assert.equal(report.credentials['kimi:coding-plan']?.configured, false)
    assert.equal(JSON.stringify(report).includes('oauth-secret'), false)
  } finally { host.dispose() }
})

test('custom OpenAI-compatible gateways read RouterHub balance and never poll unknown relays as Sub2API', async () => {
  const keys: Record<string, string> = { ROUTERHUB_API_KEY: 'sk-routerhub-test' }
  const host = contextStub({
    settings: { 'llm-pi-ai': { providers: {
      routerhub: { baseURL: 'https://routerhub.si/v1', apiKeyEnv: 'ROUTERHUB_API_KEY' },
      'plain-relay': { baseURL: 'https://plain-relay.example/v1', apiKeyEnv: 'PLAIN_RELAY_KEY' },
    } } },
  })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: 'routerhub' }, { id: 'plain-relay' }] }
    : name === 'credentials' ? {
        resolve: async (ref: string) => ref === 'ROUTERHUB_API_KEY' ? { value: 'sk-routerhub-test', source: 'store' } : undefined,
        describe: async (ref: string) => ({ configured: ref === 'ROUTERHUB_API_KEY', writable: true }),
      } : get(name)
  const urls: string[] = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async url => {
    urls.push(url)
    return { ok: true, status: 200, json: async () => ({ currency: 'USD', available_cents: 427 }) }
  } }))
  try {
    const state = await service.getState(true)
    assert.deepEqual(urls, ['https://routerhub.si/v1/balance'])
    assert.deepEqual(state.snapshots['routerhub:api']?.balances, [{ amount: 4.27, currency: 'USD' }])
    assert.equal(state.snapshots['sub2api:api'], undefined)
    assert.deepEqual(state.endpointHints, {
      routerhub: 'https://routerhub.si',
      'plain-relay': 'https://plain-relay.example',
    })
    const report = await service.describeCredentials()
    assert.deepEqual(Object.keys(report.credentials), ['routerhub:api'])
    assert.equal(JSON.stringify({ state, report }).includes('sk-routerhub-test'), false)
  } finally { host.dispose() }
})

test('built-in pi-ai route with custom baseURL and no apiKeyEnv never sends official keys to the custom origin', async () => {
  for (const scenario of [
    { provider: 'moonshotai', baseURL: 'https://relay.example/v1', key: 'kimi:api' },
    { provider: 'kimi-coding', baseURL: 'https://relay.example/coding/v1', key: 'kimi:coding-plan' },
    { provider: 'minimax-cn', baseURL: 'https://relay.example/anthropic', key: 'minimax:coding-plan' },
  ]) {
    const keys: Record<string, string> = {
      MOONSHOT_API_KEY: 'fake-moonshot-official',
      MOONSHOTAI_API_KEY: 'fake-moonshot-derived',
      KIMI_API_KEY: 'fake-kimi-official',
      KIMI_CODING_API_KEY: 'fake-kimi-derived',
      MINIMAX_CN_API_KEY: 'fake-minimax-cn-official',
      MINIMAX_API_KEY: 'fake-minimax-official',
    }
    const host = contextStub({
      settings: { 'llm-pi-ai': { providers: { [scenario.provider]: { baseURL: scenario.baseURL } } } },
    })
    const get = host.ctx.get.bind(host.ctx)
    host.ctx.get = name => name === 'llm' ? { listProviders: () => [{ id: scenario.provider }] }
      : name === 'credentials' ? {
          resolve: async (ref: string) => keys[ref] === undefined ? undefined : { value: keys[ref]!, source: 'env' },
          describe: async (ref: string) => ({ configured: keys[ref] !== undefined, source: 'env', writable: false }),
          readRecord: async () => ({ kind: 'api-key', key: 'fake-stored-login-key' }),
        } : get(name)
    const requests: Array<{ url: string; authorization: string | undefined }> = []
    const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
      requests.push({ url, authorization: init.headers.authorization })
      return { ok: true, status: 200, json: async () => ({}) }
    } }))
    try {
      const state = await service.getState(true)
      assert.deepEqual(requests, [], scenario.provider)
      assert.equal(state.snapshots[scenario.key]?.error?.kind, 'config', scenario.provider)
      const report = await service.describeCredentials()
      assert.equal(report.credentials[scenario.key]?.configured, false, scenario.provider)
      for (const secret of [...Object.values(keys), 'fake-stored-login-key']) {
        assert.equal(JSON.stringify({ state, report }).includes(secret), false, `${scenario.provider}: ${secret}`)
      }
    } finally { host.dispose() }
  }
})

test('minimax-cn recognizes api.minimaxi.com as official so managed llm-pi-ai/minimax-cn login works', async () => {
  const host = contextStub({
    settings: { 'llm-pi-ai': { providers: { 'minimax-cn': {} } } },
  })
  const get = host.ctx.get.bind(host.ctx)
  host.ctx.get = name => name === 'llm'
    ? {
        listProviders: () => [{ id: 'minimax-cn' }],
        listConfigurableProviders: () => [
          { provider: 'minimax-cn', defaultBaseURL: 'https://api.minimaxi.com/anthropic', nativeAuth: { env: ['MINIMAX_CN_API_KEY'], oauth: false } },
        ],
      }
    : name === 'credentials'
      ? {
          resolve: async () => undefined,
          describe: async () => ({ configured: false, writable: true }),
          readRecord: async (key: string) => key === 'llm-pi-ai/minimax-cn'
            ? { kind: 'api-key', key: 'fake-minimax-managed-key' }
            : undefined,
        }
      : get(name)
  const requests: Array<{ url: string; authorization: string | undefined }> = []
  const service = createUsageState(host.ctx, deps(host, { fetch: async (url, init) => {
    requests.push({ url, authorization: init.headers.authorization })
    return {
      ok: true,
      status: 200,
      json: async () => ({
        model_remains: [{
          model_name: 'general',
          current_interval_used_percent: '12%',
          current_weekly_used_percent: '34%',
          end_time: 1796731215319,
          weekly_end_time: 1797274352477,
        }],
        base_resp: { status_code: 0 },
      }),
    }
  } }))
  try {
    const state = await service.getState(true)
    assert.deepEqual(requests, [{
      url: 'https://api.minimax.cn/backend/account/token_plan/remains_percent',
      authorization: 'Bearer fake-minimax-managed-key',
    }])
    assert.deepEqual(state.snapshots['minimax:coding-plan']?.windows, [
      { id: '5h', usedPercent: 12, resetsAt: 1796731215319 },
      { id: '7d', usedPercent: 34, resetsAt: 1797274352477 },
    ])
    const report = await service.describeCredentials()
    assert.equal(report.credentials['minimax:coding-plan']?.configured, true)
    assert.equal(report.credentials['minimax:coding-plan']?.ref, 'llm-pi-ai/minimax-cn')
    assert.equal(report.credentials['minimax:coding-plan']?.source, 'login')
    assert.equal(JSON.stringify({ state, report }).includes('fake-minimax-managed-key'), false)
  } finally { host.dispose() }
})
