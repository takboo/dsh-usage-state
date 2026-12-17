import test from 'node:test'
import assert from 'node:assert/strict'

import { readUsage } from '../../src/host/read.ts'
import { routerhub } from '../../src/host/sources/routerhub.ts'
import { SourceError } from '../../src/host/sources/types.ts'

test('routerhub serves API balance mode from its official origin', () => {
  assert.equal(routerhub.id, 'routerhub')
  assert.equal(routerhub.displayName, 'RouterHub')
  assert.deepEqual([...routerhub.modes], ['api'])
  assert.equal(routerhub.defaultBaseUrl('api'), 'https://routerhub.si')
  assert.deepEqual(routerhub.credentialRefs('api'), ['ROUTERHUB_API_KEY'])
})

test('routerhub requests /v1/balance from the origin without duplicating /v1', () => {
  for (const baseUrl of [undefined, 'https://routerhub.si', 'https://routerhub.si/v1', 'https://routerhub.si/v1/']) {
    const request = routerhub.request({ mode: 'api', apiKey: 'sk-rh', ...(baseUrl === undefined ? {} : { baseUrl }) })
    assert.equal(request.url, 'https://routerhub.si/v1/balance')
    assert.equal(request.headers.authorization, 'Bearer sk-rh')
    assert.equal(request.headers.accept, 'application/json')
    assert.equal(request.redirect, 'error')
  }
})

test('routerhub converts available_cents to USD preserving zero and exact cents', () => {
  for (const [cents, amount] of [[427, 4.27], [1367, 13.67], [1, 0.01], [0, 0]] as const) {
    assert.deepEqual(routerhub.parse({ currency: 'USD', available_cents: cents }, 'api'), {
      balances: [{ amount, currency: 'USD' }], windows: [],
    })
  }
  assert.deepEqual(routerhub.parse({ available_cents: '250' }, 'api'), {
    balances: [{ amount: 2.5, currency: 'USD' }], windows: [],
  })
})

test('routerhub classifies error envelopes and rejects unusable payloads', () => {
  assert.throws(
    () => routerhub.parse({ error: { code: 'invalid_api_key', message: 'bad key' } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth',
  )
  assert.throws(
    () => routerhub.parse({ error: { code: 'rate_limited', message: 'slow down' } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'http',
  )
  for (const payload of [null, [], {}, { available_cents: -1 }, { available_cents: 'nope' }]) {
    assert.throws(
      () => routerhub.parse(payload, 'api'),
      (error: unknown) => error instanceof SourceError && error.kind === 'parse',
      JSON.stringify(payload),
    )
  }
})

test('readUsage reads the RouterHub wallet balance end to end', async () => {
  const urls: string[] = []
  const reading = await readUsage(
    { source: routerhub, mode: 'api', apiKey: 'sk-rh', baseUrl: 'https://routerhub.si/v1' },
    {
      fetch: async url => {
        urls.push(url)
        return { ok: true, status: 200, json: async () => ({ currency: 'USD', available_cents: 427 }) }
      },
    },
  )
  assert.deepEqual(urls, ['https://routerhub.si/v1/balance'])
  assert.deepEqual(reading, { balances: [{ amount: 4.27, currency: 'USD' }], windows: [] })

  for (const [status, kind] of [[401, 'auth'], [429, 'http']] as const) {
    await assert.rejects(
      readUsage(
        { source: routerhub, mode: 'api', apiKey: 'sk-rh' },
        { fetch: async () => ({ ok: false, status, json: async () => ({}) }) },
      ),
      (error: unknown) => error instanceof SourceError && error.kind === kind,
    )
  }
})
