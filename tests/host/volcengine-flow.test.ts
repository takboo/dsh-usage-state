import test from 'node:test'
import assert from 'node:assert/strict'

import { createUsageState, type PluginContextLike } from '../../src/index.ts'
import type { FetchLike } from '../../src/host/read.ts'
import { UsageStateStore } from '../../src/host/refresh.ts'
import { findSource } from '../../src/host/sources/index.ts'
import { signBalanceRequest } from '../../src/host/sources/volcengine.ts'
import { normalizeConfig } from '../../src/shared/config.ts'
import { resolveTargets } from '../../src/host/targets.ts'

const NOW = Date.UTC(2026, 10, 20, 13, 31, 54)
const BALANCE_PAYLOAD = { Result: { AvailableBalance: 128.5, CashBalance: 100, Currency: 'CNY' } }

interface CapturedRequest {
  url: string
  headers: Record<string, string>
  redirect: 'error' | undefined
}

/** A cordis-shaped context with the two services the volcengine path needs: credentials and the LLM runtime. */
function harness(options: {
  providers: string[]
  pluginConfig?: Record<string, unknown>
  otherSettings?: Record<string, unknown>
  credentials?: Record<string, string>
  fetchImpl?: FetchLike
}) {
  const credentialsMap = options.credentials ?? {}
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>()
  const cleanups: Array<() => void> = []
  const settings = { 'usage-state': options.pluginConfig ?? {}, ...(options.otherSettings ?? {}) }

  const ctx = {
    get(name: string) {
      if (name === 'credentials') {
        return {
          resolve: async (ref: string) => (credentialsMap[ref] === undefined ? undefined : { value: credentialsMap[ref]!, source: 'store' }),
          describe: async (ref: string) => ({ configured: credentialsMap[ref] !== undefined, source: 'store', writable: true }),
        }
      }
      if (name === 'llm') return { listProviders: () => options.providers.map(id => ({ id })) }
      if (name === 'configEditor') {
        return {
          entries: () => Object.entries(settings).map(([id, entryConfig]) => ({ options: { id }, fiber: { config: entryConfig } })),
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
      const dispose = callback()
      if (typeof dispose === 'function') cleanups.push(dispose)
    },
    provide() {},
    timeout: () => () => {},
    interval: () => () => {},
  } as unknown as PluginContextLike

  const requests: CapturedRequest[] = []
  const service = createUsageState(ctx, {
    config: { get: () => options.pluginConfig ?? {} },
    now: () => NOW,
    credentialFallback: false,
    fetch: async (url, init) => {
      requests.push({ url, headers: init.headers, redirect: init.redirect })
      return options.fetchImpl
        ? options.fetchImpl(url, init)
        : { ok: true, status: 200, json: async () => BALANCE_PAYLOAD }
    },
  })

  return {
    service,
    requests,
    dispose() { for (const cleanup of cleanups.reverse()) cleanup() },
  }
}

test('volcengine happy path signs only to the official billing host and reports a ready pair', async () => {
  const h = harness({ providers: ['volces'], credentials: { VOLC_ACCESS_KEY: 'AKLT-test', VOLC_SECRET_KEY: 'SK-test' } })
  try {
    const state = await h.service.getState(true)
    assert.equal(h.requests.length, 1)
    assert.equal(h.requests[0]?.url, 'https://billing.volcengineapi.com/?Action=QueryBalanceAcct&Version=2022-01-01')
    assert.equal(h.requests[0]?.redirect, 'error')
    assert.ok(h.requests[0]?.headers.authorization?.includes('Credential=AKLT-test/'))
    assert.deepEqual(state.snapshots['volcengine:api']?.balances, [{ amount: 128.5, currency: 'CNY', toppedUp: 100 }])

    const report = await h.service.describeCredentials()
    assert.equal(report.credentials['volcengine:api']?.configured, true)
    assert.equal(report.credentials['volcengine:api']?.secretMissing, false)
    // The RPC view carries refs and amounts, never either half of the pair.
    const serialized = JSON.stringify({ state, report })
    assert.equal(serialized.includes('SK-test'), false)
    assert.equal(serialized.includes('AKLT-test'), false)
  } finally {
    h.dispose()
  }
})

test('volcengine refuses to call fetch when either AK or SK is missing and reports configured=false', async () => {
  const partialPairs: Record<string, string>[] = [{ VOLC_ACCESS_KEY: 'AK-only' }, { VOLC_SECRET_KEY: 'SK-only' }]
  for (const credentials of partialPairs) {
    const h = harness({ providers: ['volces'], credentials })
    try {
      const state = await h.service.getState(true)
      assert.equal(h.requests.length, 0)
      assert.equal(state.snapshots['volcengine:api']?.error?.kind, 'config')
      const report = await h.service.describeCredentials()
      assert.equal(report.credentials['volcengine:api']?.configured, false)
    } finally {
      h.dispose()
    }
  }
})

test('volcengine secretKeyRef override signs with the chosen SK and skips the inference key', async () => {
  let skUsed = ''
  const h = harness({
    providers: ['volces'],
    credentials: { VOLC_ACCESS_KEY: 'AK-main', CUSTOM_SK_B: 'SK-alt-account-b', VOLC_SECRET_KEY: 'SK-default', VOLCES_API_KEY: 'inference-only' },
    pluginConfig: { providers: { volces: { mode: 'api', apiKeyRef: 'VOLC_ACCESS_KEY', secretKeyRef: 'CUSTOM_SK_B' } } },
    fetchImpl: async (_url, init) => {
      // Verify the signature was derived from SK-alt-account-b, not SK-default or the inference key.
      const expected = signBalanceRequest('AK-main', 'SK-alt-account-b', NOW)
      if (init.headers.authorization !== expected.headers.authorization) throw new Error('wrong SK used for signature')
      skUsed = 'CUSTOM_SK_B'
      return { ok: true, status: 200, json: async () => BALANCE_PAYLOAD }
    },
  })
  try {
    const state = await h.service.getState(true)
    assert.equal(skUsed, 'CUSTOM_SK_B')
    assert.equal(state.snapshots['volcengine:api']?.balances[0]?.amount, 128.5)
    const report = await h.service.describeCredentials()
    assert.equal(report.credentials['volcengine:api']?.secretRef, 'CUSTOM_SK_B')
    assert.equal(JSON.stringify({ state, report }).includes('SK-alt-account-b'), false)
  } finally {
    h.dispose()
  }
})

test('volcengine end-to-end failures never leak SK or AK into the RPC snapshot or credential report', async () => {
  const sk = 'SK-LIVE-LIKE-SECRET-abcdef123456'
  const ak = 'AK-LIVE-LIKE-123456'
  const scenarios: Array<{ name: string; response: { ok: boolean; status: number; body: unknown; bodyText?: string }; kind: string; detailExact?: string }> = [
    {
      name: 'http 200 auth envelope quoting SK',
      response: { ok: true, status: 200, body: { ResponseMetadata: { Error: { Code: 'SignatureDoesNotMatch', Message: `bad signature for ${sk}` } } } },
      kind: 'auth', detailExact: 'volcengine SignatureDoesNotMatch',
    },
    { name: 'http 401', response: { ok: false, status: 401, body: {} }, kind: 'auth', detailExact: 'HTTP 401' },
    { name: 'http 500', response: { ok: false, status: 500, body: {} }, kind: 'http', detailExact: 'HTTP 500' },
    // Upstream surfaces JSON syntax errors with the engine message; keep it parse-class.
    // The body carries no secret: quoting engine messages is the JSON reader's known
    // behavior, owned by the response-handling hardening, not by this adapter.
    { name: 'non-JSON body', response: { ok: true, status: 200, body: undefined, bodyText: '{"broken' }, kind: 'parse' },
  ]

  for (const scenario of scenarios) {
    let calls = 0
    const h = harness({
      providers: ['volces'],
      credentials: { VOLC_ACCESS_KEY: ak, VOLC_SECRET_KEY: sk },
      fetchImpl: async (url, init) => {
        calls += 1
        assert.equal(init.redirect, 'error', `${scenario.name}: redirect must be error`)
        assert.ok(url.startsWith('https://billing.volcengineapi.com/'))
        return {
          ok: scenario.response.ok,
          status: scenario.response.status,
          json: async () => {
            if (scenario.response.bodyText !== undefined) return JSON.parse(scenario.response.bodyText) as unknown
            return scenario.response.body
          },
        }
      },
    })
    try {
      const state = await h.service.getState(true)
      assert.equal(calls, 1, scenario.name)
      const err = state.snapshots['volcengine:api']?.error
      assert.equal(err?.kind, scenario.kind, scenario.name)
      if (scenario.detailExact !== undefined) assert.equal(err?.detail, scenario.detailExact, scenario.name)
      if (scenario.name === 'non-JSON body') assert.ok(err?.detail?.startsWith('invalid JSON: '), scenario.name)
      const report = await h.service.describeCredentials()
      const serialized = JSON.stringify({ state, report })
      assert.equal(serialized.includes(sk), false, `${scenario.name}: leaked full SK`)
      assert.equal(serialized.includes(sk.slice(0, 8)), false, `${scenario.name}: leaked SK prefix`)
      assert.equal(serialized.includes(ak), false, `${scenario.name}: leaked AK`)
    } finally {
      h.dispose()
    }
  }
})

test('volcengine ignores baseUrl overrides for targets and keeps cache identity across endpoint drift', async () => {
  const config = normalizeConfig({ providers: { volces: { mode: 'api', baseUrl: 'https://custom-ark-override.example/v3' } } })
  const targets = resolveTargets(config, { providers: ['volces'], endpointHints: { volces: 'https://ark.cn-beijing.volces.com/api/v3' } })
  assert.equal(targets.length, 1)
  assert.equal(targets[0]?.sourceId, 'volcengine')
  assert.equal(targets[0]?.baseUrl, undefined, 'fixedBaseUrl source target must not carry baseUrl')
  assert.equal(targets[0]?.baseUrlPinned, undefined)

  // Direct store check: credential.baseUrl drift does not change identity for fixedBaseUrl sources.
  const source = findSource('volcengine')
  assert.ok(source)
  let nowMs = 1_000_000
  let reads = 0
  let credentialBaseUrl = 'https://first.example'
  const store = new UsageStateStore({
    clock: { now: () => nowMs, after: () => () => {}, every: () => () => {} },
    policy: () => ({ intervalMinutes: 5, turnEndDelayMs: 2000, minIntervalSeconds: 60 }),
    targets: () => [{ key: 'volcengine:api', sourceId: 'volcengine', mode: 'api' }],
    findSource: () => source,
    credentials: {
      resolve: async () => ({ apiKey: 'AK1', secret: { value: 'SK1', ref: 'VOLC_SECRET_KEY' }, ref: 'VOLC_ACCESS_KEY', origin: 'store', baseUrl: credentialBaseUrl }),
    },
    read: async () => { reads += 1; return { balances: [{ amount: 50, currency: 'CNY' }], windows: [] } },
  })
  await store.refresh('volcengine:api', { force: true })
  assert.equal(reads, 1)
  credentialBaseUrl = 'https://second.example'
  await store.refresh('volcengine:api')
  assert.equal(reads, 1, 'changing baseUrl on a fixed-origin source must not invalidate the cached reading')
  assert.equal(store.snapshot('volcengine:api')?.balances[0]?.amount, 50)
})
