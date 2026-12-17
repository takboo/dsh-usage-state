import test from 'node:test'
import assert from 'node:assert/strict'

import { createProviderLoginLookup } from '../../src/host/provider-login.ts'

const NOW = 1_800_000_000_000

test('provider login lookup reads pi-ai api-key and unexpired OAuth records', async () => {
  const records: Record<string, unknown> = {
    'llm-pi-ai/kimi-coding': { kind: 'grant', payload: { type: 'oauth', access: 'oauth-access', refresh: 'oauth-refresh', expires: NOW + 60_000 } },
    'llm-pi-ai/minimax-cn': { kind: 'api-key', key: 'stored-key' },
  }
  const lookup = createProviderLoginLookup(() => ({
    readRecord: async (key: string) => records[key],
  }), () => NOW)

  assert.deepEqual(await lookup.resolve('kimi-coding'), {
    apiKey: 'oauth-access', ref: 'llm-pi-ai/kimi-coding', origin: 'oauth',
  })
  assert.deepEqual(await lookup.describe('kimi-coding'), {
    ref: 'llm-pi-ai/kimi-coding', configured: true, source: 'oauth', writable: false,
  })
  assert.equal(JSON.stringify(await lookup.describe('kimi-coding')).includes('oauth-refresh'), false)

  assert.deepEqual(await lookup.resolve('minimax-cn'), {
    apiKey: 'stored-key', ref: 'llm-pi-ai/minimax-cn', origin: 'login',
  })
  assert.deepEqual(await lookup.describe('minimax-cn'), {
    ref: 'llm-pi-ai/minimax-cn', configured: true, source: 'login', writable: false,
  })
})

test('provider login lookup never uses an expired OAuth grant for a reading', async () => {
  const lookup = createProviderLoginLookup(() => ({
    readRecord: async () => ({ kind: 'grant', payload: { type: 'oauth', access: 'expired-access', refresh: 'r', expires: NOW } }),
  }), () => NOW)

  assert.equal(await lookup.resolve('kimi-coding'), undefined)
  assert.deepEqual(await lookup.describe('kimi-coding'), {
    ref: 'llm-pi-ai/kimi-coding', configured: false, source: 'oauth (expired)', writable: false,
  })
})

test('provider login lookup ignores invalid route ids, blank keys, and missing or failing stores', async () => {
  let reads = 0
  const lookup = createProviderLoginLookup(() => ({
    readRecord: async () => { reads++; return { kind: 'api-key', key: '  ' } },
  }), () => NOW)

  for (const provider of ['Kimi-Coding', 'bad_provider', '../escape', '']) {
    assert.equal(await lookup.resolve(provider), undefined)
    assert.equal(await lookup.describe(provider), undefined)
  }
  assert.equal(reads, 0)
  assert.equal(await lookup.resolve('kimi-coding'), undefined)

  const absent = createProviderLoginLookup(() => ({ resolve: async () => undefined }), () => NOW)
  assert.equal(await absent.resolve('kimi-coding'), undefined)
  const throwing = createProviderLoginLookup(() => ({
    readRecord: async () => { throw new Error('boom with secret') },
  }), () => NOW)
  assert.equal(await throwing.resolve('kimi-coding'), undefined)
  assert.equal(await throwing.describe('kimi-coding'), undefined)
})
