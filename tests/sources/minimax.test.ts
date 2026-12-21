import test from 'node:test'
import assert from 'node:assert/strict'

import { readUsage } from '../../src/host/read.ts'
import { minimax } from '../../src/host/sources/minimax.ts'
import { SourceError } from '../../src/host/sources/types.ts'

const M_PLAN_PAYLOAD = {
  model_remains: [
    {
      model_name: 'general',
      current_interval_used_percent: '8%',
      current_interval_total_percent: '100%',
      current_interval_status: 1,
      end_time: 1796731215319,
      remains_time: 1553506,
      current_weekly_used_percent: '19%',
      current_weekly_total_percent: '100%',
      current_weekly_status: 1,
      weekly_end_time: 1797274352477,
      weekly_remains_time: 544690664,
    },
  ],
  base_resp: { status_code: 0, status_msg: 'success' },
}

test('minimax serves coding-plan auto mode and probes CN before Global keys', () => {
  assert.equal(minimax.id, 'minimax')
  assert.equal(minimax.displayName, 'MiniMax')
  assert.deepEqual([...minimax.modes], ['coding-plan'])
  assert.equal(minimax.defaultBaseUrl('coding-plan'), 'https://api.minimax.cn')
  assert.deepEqual(minimax.credentialRefs('coding-plan'), ['MINIMAX_CN_API_KEY', 'MINIMAX_API_KEY'])
})

test('minimax strips the pi-ai /anthropic suffix and maps regional roots', () => {
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'sub-key', baseUrl: 'https://api.minimaxi.com/anthropic' }).url,
    'https://api.minimax.cn/backend/account/token_plan/remains_percent',
  )
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'sub-key', baseUrl: 'https://api.minimax.io/anthropic' }).url,
    'https://api.minimax.io/backend/account/token_plan/remains_percent',
  )
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'sub-key' }).url,
    'https://api.minimax.cn/backend/account/token_plan/remains_percent',
  )
})

test('minimax routes sk-api- keys to wallet balance and subscription keys to plan quota', () => {
  const balance = minimax.request({ mode: 'coding-plan', apiKey: 'sk-api-test', baseUrl: 'https://api.minimax.io/anthropic' })
  assert.equal(balance.url, 'https://api.minimax.io/account/query_balance')
  assert.equal(balance.headers.authorization, 'Bearer sk-api-test')
  assert.equal(balance.redirect, 'error')
  assert.deepEqual(minimax.fallbackRequests?.({ mode: 'coding-plan', apiKey: 'sk-api-test' })?.map(request => request.url), [
    'https://api.minimax.io/account/query_balance',
  ])
  assert.deepEqual(minimax.fallbackRequests?.({ mode: 'coding-plan', apiKey: 'sk-api-test', baseUrl: 'https://api.minimaxi.com/anthropic' }), [])

  const quota = minimax.request({ mode: 'coding-plan', apiKey: 'sub-key' })
  assert.equal(quota.headers.authorization, 'Bearer sub-key')
  assert.equal(quota.headers.accept, 'application/json')
  assert.equal(quota.redirect, 'error')
})

test('minimax tries the legacy quota path on a pinned origin without crossing origins', () => {
  const fallbacks = minimax.fallbackRequests?.({
    mode: 'coding-plan', apiKey: 'sub-key', baseUrl: 'https://api.minimax.io/anthropic', pinnedBaseUrl: true,
  })
  assert.deepEqual(fallbacks?.map(request => request.url), ['https://api.minimax.io/v1/token_plan/remains'])
  assert.deepEqual(
    minimax.fallbackRequests?.({ mode: 'coding-plan', apiKey: 'sub-key', baseUrl: 'https://relay.example/v1', pinnedBaseUrl: false }),
    [],
  )
})

test('minimax parses the official M Plan remains_percent payload', () => {
  assert.deepEqual(minimax.parse(M_PLAN_PAYLOAD, 'coding-plan'), {
    balances: [],
    windows: [
      { id: '5h', usedPercent: 8, resetsAt: 1796731215319 },
      { id: '7d', usedPercent: 19, resetsAt: 1797274352477 },
    ],
  })
})

test('minimax prefers the general pool and skips unlimited (status 3) windows', () => {
  const reading = minimax.parse({
    model_remains: [
      { model_name: 'video', current_interval_used_percent: '99%' },
      {
        model_name: 'general',
        current_interval_status: 3,
        current_weekly_used_percent: '42.5%',
        weekly_end_time: 1797274352477,
      },
    ],
    base_resp: { status_code: 0 },
  }, 'coding-plan')
  assert.deepEqual(reading.windows, [{ id: '7d', usedPercent: 42.5, resetsAt: 1797274352477 }])
})

test('minimax inverts legacy remaining percentages and count-only payloads without ratio confusion', () => {
  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_remaining_percent: 87,
      current_weekly_remaining_percent: '60%',
      current_interval_status: 1,
      current_weekly_status: 1,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan').windows, [
    { id: '5h', usedPercent: 13 },
    { id: '7d', usedPercent: 40 },
  ])

  // A literal 1% is one percent, never a 0..1 fraction.
  assert.deepEqual(minimax.parse({
    model_remains: [{ model_name: 'general', current_interval_used_percent: 1, current_weekly_used_percent: 0 }],
    base_resp: { status_code: 0 },
  }, 'coding-plan').windows, [
    { id: '5h', usedPercent: 1 },
    { id: '7d', usedPercent: 0 },
  ])

  // Official CLI legacy count interpretation: usage_count is the remaining count.
  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_total_count: 100,
      current_interval_usage_count: 75,
      current_weekly_total_count: 500,
      current_weekly_usage_count: 100,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan').windows, [
    { id: '5h', usedPercent: 25 },
    { id: '7d', usedPercent: 80 },
  ])

  assert.deepEqual(minimax.parse({
    model_remains: [{ model_name: 'general', current_interval_status: 2, current_weekly_status: 2 }],
    base_resp: { status_code: 0 },
  }, 'coding-plan').windows, [
    { id: '5h', usedPercent: 100 },
    { id: '7d', usedPercent: 100 },
  ])
})

test('minimax reads pay-as-you-go wallet balances in regional currency, keeping zero and debt', () => {
  const payload = { available_amount: '152.35', cash_balance: '102.35', voucher_balance: '20.00', base_resp: { status_code: 0 } }
  assert.deepEqual(minimax.parse(payload, 'coding-plan', { mode: 'coding-plan', apiKey: 'sk-api-x', baseUrl: 'https://api.minimax.cn' }), {
    balances: [{ amount: 152.35, currency: 'CNY' }], windows: [],
  })
  assert.deepEqual(minimax.parse(payload, 'coding-plan', { mode: 'coding-plan', apiKey: 'sk-api-x', baseUrl: 'https://api.minimax.io/anthropic' }), {
    balances: [{ amount: 152.35, currency: 'USD' }], windows: [],
  })
  assert.deepEqual(minimax.parse({ ...payload, currency: 'usd' }, 'coding-plan'), {
    balances: [{ amount: 152.35, currency: 'USD' }], windows: [],
  })
  for (const amount of ['0', '-7.30']) {
    assert.deepEqual(minimax.parse({ available_amount: amount, base_resp: { status_code: 0 } }, 'coding-plan').balances, [
      { amount: Number(amount), currency: 'CNY' },
    ])
  }
})

test('minimax classifies base_resp and error envelopes without leaking secrets', () => {
  for (const code of [1003, 1004, 1016]) {
    assert.throws(
      () => minimax.parse({ base_resp: { status_code: code, status_msg: 'invalid key' } }, 'coding-plan'),
      (error: unknown) => error instanceof SourceError && error.kind === 'auth',
    )
  }
  assert.throws(
    () => minimax.parse({
      base_resp: { status_code: 1004, status_msg: "login fail: Please carry the API secret key in the 'Authorization' field" },
    }, 'coding-plan'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth',
  )
  assert.throws(
    () => minimax.parse({ base_resp: { status_code: 1001, status_msg: 'rate limited' } }, 'coding-plan'),
    (error: unknown) => error instanceof SourceError && error.kind === 'http',
  )
  assert.throws(
    () => minimax.parse({ error: { type: 'authentication_error', message: 'bad token' } }, 'coding-plan'),
    (error: unknown) => error instanceof SourceError && error.kind === 'http',
  )
  for (const payload of [null, [], {}, { available_amount: 'nope' }, { model_remains: [] }, { model_remains: [{ model_name: 'general', current_interval_status: 3 }] }]) {
    assert.throws(
      () => minimax.parse(payload, 'coding-plan'),
      (error: unknown) => error instanceof SourceError && error.kind === 'parse',
      JSON.stringify(payload),
    )
  }
})

test('minimax falls back to remains_time (ms or seconds) when end_time is absent', async () => {
  const now = 1_700_000_000_000
  const msInput = { mode: 'coding-plan' as const, apiKey: 'sub-key', now }

  // Live payloads report remains_time in milliseconds (including values under 7d in seconds like 5 min = 300_000 ms for 5h).
  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_used_percent: '15%',
      remains_time: 1_553_506,
      current_weekly_used_percent: '30%',
      weekly_remains_time: 544_690_664,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan', msInput).windows, [
    { id: '5h', usedPercent: 15, resetsAt: now + 1_553_506 },
    { id: '7d', usedPercent: 30, resetsAt: now + 544_690_664 },
  ])

  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_used_percent: '15%',
      remains_time: 300_000,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan', msInput).windows, [
    { id: '5h', usedPercent: 15, resetsAt: now + 300_000 },
  ])

  // Older docs/clients report remains_time in seconds (<= window duration in seconds).
  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_used_percent: '20%',
      remains_time: 3_600,
      current_weekly_used_percent: '40%',
      weekly_remains_time: 86_400,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan', msInput).windows, [
    { id: '5h', usedPercent: 20, resetsAt: now + 3_600_000 },
    { id: '7d', usedPercent: 40, resetsAt: now + 86_400_000 },
  ])

  // Explicit end_time still wins over remains_time; zero/negative remains_time or missing now omits resetsAt.
  assert.deepEqual(minimax.parse({
    model_remains: [{
      model_name: 'general',
      current_interval_used_percent: '10%',
      end_time: 1_796_731_215_319,
      remains_time: 3_600,
      current_weekly_used_percent: '25%',
      weekly_remains_time: -5,
    }],
    base_resp: { status_code: 0 },
  }, 'coding-plan', msInput).windows, [
    { id: '5h', usedPercent: 10, resetsAt: 1_796_731_215_319 },
    { id: '7d', usedPercent: 25 },
  ])
  assert.deepEqual(minimax.parse({
    model_remains: [{ model_name: 'general', current_interval_used_percent: '0%', end_time: 0, remains_time: 0 }],
    base_resp: { status_code: 0 },
  }, 'coding-plan', msInput).windows, [{ id: '5h', usedPercent: 0 }])
  assert.deepEqual(minimax.parse({
    model_remains: [{ model_name: 'general', current_interval_used_percent: '10%', remains_time: 1_553_506 }],
    base_resp: { status_code: 0 },
  }, 'coding-plan').windows, [{ id: '5h', usedPercent: 10 }])

  // End-to-end through readUsage with injected clock.
  const reading = await readUsage(
    { source: minimax, mode: 'coding-plan', apiKey: 'sub-key' },
    {
      now: () => now,
      fetch: async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          model_remains: [{
            model_name: 'general',
            current_interval_used_percent: '5%',
            remains_time: 1_800,
            current_weekly_used_percent: '10%',
            weekly_remains_time: 544_690_664,
          }],
          base_resp: { status_code: 0 },
        }),
      }),
    },
  )
  assert.deepEqual(reading.windows, [
    { id: '5h', usedPercent: 5, resetsAt: now + 1_800_000 },
    { id: '7d', usedPercent: 10, resetsAt: now + 544_690_664 },
  ])
})

test('readUsage tries the legacy quota path and regional mirror only when unpinned', async () => {
  const urls: string[] = []
  const reading = await readUsage(
    { source: minimax, mode: 'coding-plan', apiKey: 'sub-key' },
    {
      fetch: async url => {
        urls.push(url)
        if (url === 'https://api.minimax.cn/backend/account/token_plan/remains_percent') {
          return { ok: false, status: 404, json: async () => ({}) }
        }
        if (url === 'https://api.minimax.cn/v1/token_plan/remains') {
          return { ok: true, status: 200, json: async () => ({ base_resp: { status_code: 1016, status_msg: 'wrong region' } }) }
        }
        return { ok: true, status: 200, json: async () => M_PLAN_PAYLOAD }
      },
    },
  )
  assert.deepEqual(urls, [
    'https://api.minimax.cn/backend/account/token_plan/remains_percent',
    'https://api.minimax.cn/v1/token_plan/remains',
    'https://api.minimax.io/backend/account/token_plan/remains_percent',
  ])
  assert.deepEqual(reading.windows.map(window => window.id), ['5h', '7d'])
})

test('readUsage attributes a currency-less Global mirror balance to USD, not the CN primary', async () => {
  const reading = await readUsage(
    { source: minimax, mode: 'coding-plan', apiKey: 'sk-api-global' },
    {
      fetch: async url => url.startsWith('https://api.minimax.cn')
        ? { ok: false, status: 401, json: async () => ({}) }
        : { ok: true, status: 200, json: async () => ({ available_amount: '25.00', base_resp: { status_code: 0 } }) },
    },
  )
  assert.deepEqual(reading.balances, [{ amount: 25, currency: 'USD' }])
})

test('minimax never silently replaces an unparseable custom endpoint with official regions', () => {
  const input = { mode: 'coding-plan' as const, apiKey: 'sub-key', baseUrl: 'relay.example.com/anthropic' }
  assert.equal(minimax.request(input).url, 'relay.example.com/backend/account/token_plan/remains_percent')
  assert.deepEqual(minimax.fallbackRequests?.(input), [])
})
