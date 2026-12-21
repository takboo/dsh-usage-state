import test from 'node:test'
import assert from 'node:assert/strict'

import { apply } from '../../src/client/index.tsx'
import { en } from '../../src/client/locales.ts'
import type { ClientContextLike, ModelCatalogLike } from '../../src/client/context.ts'
import type { UsageStateClientStore } from '../../src/client/store.ts'

const CATALOG: ModelCatalogLike = {
  groups: [{ id: 'kimi-coding', name: 'Kimi For Coding', models: [{ id: 'kimi-for-coding', name: 'Kimi For Coding' }] }],
  routableProviders: ['kimi-coding'],
  failures: [],
}

function clientHarness(remotes: Record<string, unknown>): { store: UsageStateClientStore; cleanup(): void } {
  let store: UsageStateClientStore | undefined
  const effects: Array<() => void> = []
  const form = {
    getSnapshot: () => ({ status: 'ready' as const, value: {}, revision: 1, writable: true, mode: 'host' as const }),
    subscribe: () => () => {}, set: async () => true, unset: async () => true, mutate: async () => true,
  }
  const ctx = {
    effect: (callback: () => (() => void) | void) => {
      const cleanup = callback()
      if (cleanup !== undefined) effects.push(cleanup)
    },
    on: () => () => {},
    get: (name: string) => remotes[name],
    locale: { register: () => () => {}, bind: () => (key: string) => (en as Record<string, string>)[key] ?? key },
    slots: {
      inject: (_name: string, callback: () => unknown) => { callback(); return () => {} },
      register: (options: Record<string, unknown>) => {
        if (options.name === 'plugins.row.config') {
          store = (options.inject as () => { usageState: UsageStateClientStore })().usageState
        }
        return () => {}
      },
    },
    configForms: { get: () => form },
    remote: { $mount: async () => () => {} },
  }
  apply(ctx as unknown as ClientContextLike)
  if (store === undefined) throw new Error('settings slot did not expose the client store')
  return { store, cleanup: () => { for (const dispose of effects.toReversed()) dispose() } }
}

test('client model catalog prefers DSH 0.2.3+/0.3 remote.models.catalog()', async () => {
  let modern = 0
  let legacy = 0
  const harness = clientHarness({
    'remote.models': { catalog: async () => { modern++; return { ok: true, value: CATALOG } } },
    'remote.session': { modelCatalog: async () => { legacy++; return { ok: true, value: { groups: [] } } } },
  })
  try {
    // Let `apply`'s initial post-mount `refreshModels()` settle before counting.
    await new Promise(resolve => setImmediate(resolve))
    modern = 0
    legacy = 0
    await harness.store.refreshModels()
    assert.equal(modern, 1)
    assert.equal(legacy, 0)
    assert.deepEqual(harness.store.getSnapshot().models, [
      { provider: 'kimi-coding', providerName: 'Kimi For Coding', model: 'kimi-for-coding', name: 'Kimi For Coding' },
    ])
    assert.deepEqual(harness.store.getSnapshot().modelRegistry, { routable: ['kimi-coding'], failed: [] })
  } finally {
    harness.cleanup()
  }
})

test('client model catalog falls back to remote.session.modelCatalog() on DSH 0.2.2 hosts', async () => {
  let legacy = 0
  const harness = clientHarness({
    'remote.session': { modelCatalog: async () => { legacy++; return { ok: true, value: CATALOG } } },
  })
  try {
    await new Promise(resolve => setImmediate(resolve))
    legacy = 0
    await harness.store.refreshModels()
    assert.equal(legacy, 1)
    assert.equal(harness.store.getSnapshot().models.length, 1)
    assert.equal(harness.store.getSnapshot().modelsError, undefined)
  } finally {
    harness.cleanup()
  }
})
