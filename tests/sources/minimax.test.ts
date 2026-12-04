import test from 'node:test'
import assert from 'node:assert/strict'

import { suggestSourceId } from '../../src/shared/config.ts'
import { minimax } from '../../src/host/sources/minimax.ts'
import { SourceError } from '../../src/host/sources/types.ts'

// Field names follow the protocol documented in src/host/sources/minimax.ts; values are
// synthetic and carry no account information.
const NOW = Date.UTC(2026, 11, 4, 12, 0, 0)
const END_5H = NOW + 2 * 3600_000
const WEEK_END = NOW + 3 * 86400_000

const currentPayload = {
  base_resp: { status_code: 0, status_msg: '' },
  current_plan_title: 'Coding Plan Go',
  model_remains: [
    {
      model_name: 'video',
      current_interval_remaining_percent: 10,
      current_weekly_remaining_percent: 5,
      current_interval_status: 1,
      current_weekly_status: 1,
    },
    {
      model_name: 'general',
      current_interval_remaining_percent: 97.5,
      current_weekly_remaining_percent: 61,
      current_interval_status: 1,
      current_weekly_status: 1,
      remains_time: 7200,
      weekly_remains_time: 3 * 86400,
      end_time: END_5H,
      weekly_end_time: WEEK_END,
    },
  ],
}

test('minimax offers coding-plan mode only and defaults to the China quota host', () => {
  assert.deepEqual([...minimax.modes], ['coding-plan'])
  assert.equal(minimax.defaultBaseUrl('coding-plan'), 'https://www.minimax.cn')
})

test('minimax builds an authenticated request to the official quota path', () => {
  const request = minimax.request({ mode: 'coding-plan', apiKey: 'k' })
  assert.equal(request.url, 'https://www.minimax.cn/v1/token_plan/remains')
  assert.equal(request.headers.authorization, 'Bearer k')
  assert.equal(request.redirect, 'error')
})

test('minimax ignores an inference host but honours a pinned quota endpoint', () => {
  // A DSH provider declares the inference base; the key must not travel there uninvited.
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://api.minimaxi.com/anthropic' }).url,
    'https://www.minimax.cn/v1/token_plan/remains',
  )
  // An inference host only picks the region.
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://api.minimax.io/anthropic' }).url,
    'https://www.minimax.io/v1/token_plan/remains',
  )
  // An official quota host the provider declared is used as the primary.
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://www.minimax.io' }).url,
    'https://www.minimax.io/v1/token_plan/remains',
  )
  // An explicit choice is respected even when it is a private proxy.
  assert.equal(
    minimax.request({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://quota.example:8443', pinnedBaseUrl: true }).url,
    'https://quota.example:8443/v1/token_plan/remains',
  )
})

test('minimax falls back to the legacy path and the other official hosts, unless pinned', () => {
  const urls = (input: Parameters<NonNullable<typeof minimax.fallbackRequests>>[0]) =>
    (minimax.fallbackRequests?.(input) ?? []).map(request => request.url)

  assert.deepEqual(urls({ mode: 'coding-plan', apiKey: 'k' }), [
    'https://www.minimax.cn/v1/api/openplatform/coding_plan/remains',
    'https://www.minimaxi.com/v1/token_plan/remains',
    'https://www.minimax.io/v1/token_plan/remains',
  ])
  // The primary is never repeated as a mirror.
  assert.deepEqual(urls({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://www.minimax.io' }), [
    'https://www.minimax.io/v1/api/openplatform/coding_plan/remains',
    'https://www.minimax.cn/v1/token_plan/remains',
    'https://www.minimaxi.com/v1/token_plan/remains',
  ])
  assert.deepEqual(urls({ mode: 'coding-plan', apiKey: 'k', baseUrl: 'https://www.minimax.io', pinnedBaseUrl: true }), [])
})

test('minimax prefers the text-model pool and inverts remaining into used percentages', () => {
  const reading = minimax.parse(currentPayload, 'coding-plan', { mode: 'coding-plan', apiKey: 'k', now: NOW })
  assert.deepEqual(reading.balances, [])
  assert.deepEqual(reading.windows, [
    { id: '5h', usedPercent: 2.5, resetsAt: END_5H },
    { id: '7d', usedPercent: 39, resetsAt: WEEK_END },
  ])
})

test('minimax derives the reset instant from the countdown when the row has no end time', () => {
  const reading = minimax.parse(
    {
      base_resp: { status_code: 0 },
      model_remains: [{ model_name: 'general', current_interval_remaining_percent: '50', remains_time: 1800, weekly_remains_time: 60 }],
    },
    'coding-plan',
    { mode: 'coding-plan', apiKey: 'k', now: NOW },
  )
  assert.deepEqual(reading.windows, [
    { id: '5h', usedPercent: 50, resetsAt: NOW + 1800_000 },
    // No weekly percentage means no weekly window, whatever the countdown says.
  ])
})

test('minimax reads the live Scale-plan payload: 5h window, unlimited week hidden, ms countdown ignored next to end_time', () => {
  // Shape captured from a real account on 2026-12-04; instants and counts are the
  // account's own, nothing in here identifies it.
  const live = {
    base_resp: { status_code: 0, status_msg: 'success' },
    model_remains: [
      {
        model_name: 'general',
        start_time: 1796331600000,
        end_time: 1796349600000,
        remains_time: 3884753,
        current_interval_total_count: 0,
        current_interval_usage_count: 0,
        current_interval_remaining_percent: 99,
        current_interval_status: 1,
        current_weekly_total_count: 0,
        current_weekly_usage_count: 0,
        weekly_end_time: 1796572800000,
        weekly_remains_time: 227084753,
        current_weekly_remaining_percent: 100,
        current_weekly_status: 3,
      },
      {
        model_name: 'video',
        end_time: 1796400000000,
        remains_time: 54284753,
        current_interval_remaining_percent: 100,
        current_weekly_remaining_percent: 100,
        current_weekly_status: 1,
      },
    ],
  }
  const now = 1796345715247
  assert.deepEqual(minimax.parse(live, 'coding-plan', { mode: 'coding-plan', apiKey: 'k', now }), {
    balances: [],
    windows: [{ id: '5h', usedPercent: 1, resetsAt: 1796349600000 }],
  })
  // Without end_time the countdown is 3884753 ms away, matching end_time - now to the second.
  const row = { ...live.model_remains[0], end_time: undefined }
  delete row.end_time
  const withoutEnd = minimax.parse({ model_remains: [row] }, 'coding-plan', { mode: 'coding-plan', apiKey: 'k', now })
  assert.equal(withoutEnd.windows[0]?.resetsAt, now + 3884753)
})

test('minimax reads the legacy request-count protocol and the exhausted status', () => {
  const reading = minimax.parse(
    {
      base_resp: { status_code: 0 },
      model_remains: [
        {
          model_name: 'general',
          current_interval_total_count: 1000,
          current_interval_usage_count: 990,
          current_weekly_total_count: 0,
          current_weekly_usage_count: 0,
          current_weekly_status: 2,
        },
      ],
    },
    'coding-plan',
  )
  assert.deepEqual(reading.windows, [
    { id: '5h', usedPercent: 99 },
    { id: '7d', usedPercent: 100 },
  ])
})

test('minimax never shows an unlimited window as a budget', () => {
  const reading = minimax.parse(
    {
      base_resp: { status_code: 0 },
      model_remains: [{ model_name: 'general', current_interval_remaining_percent: 100, current_weekly_remaining_percent: 100, current_weekly_status: 3 }],
    },
    'coding-plan',
    { mode: 'coding-plan', apiKey: 'k', now: NOW },
  )
  assert.deepEqual(reading.windows.map(window => window.id), ['5h'])
})

test('minimax reports a rejected key as auth, not as a parse failure', () => {
  // The real body for a bad key (unauthenticated probe, 2026-12-04): HTTP 200 with base_resp 1004.
  const rejected = {
    base_resp: {
      status_code: 1004,
      status_msg: "login fail: Please carry the API secret key in the 'Authorization' field of the request header",
    },
  }
  assert.throws(
    () => minimax.parse(rejected, 'coding-plan'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth' && error.message.includes('login fail'),
  )
  assert.throws(
    () => minimax.parse({ base_resp: { status_code: 2013, status_msg: 'invalid parameters' } }, 'coding-plan'),
    (error: unknown) => error instanceof SourceError && error.kind === 'http' && error.message === 'invalid parameters',
  )
})

test('minimax refuses to invent a reading', () => {
  assert.throws(() => minimax.parse('nope', 'coding-plan'), SourceError)
  assert.throws(() => minimax.parse({ base_resp: { status_code: 0 } }, 'coding-plan'), /no model_remains row/)
  assert.throws(
    () => minimax.parse({ base_resp: { status_code: 0 }, model_remains: [{ model_name: 'general' }] }, 'coding-plan'),
    /no usable 5h\/7d window/,
  )
})

test('provider ids and hosts of MiniMax resolve to the minimax source', () => {
  assert.equal(suggestSourceId('minimax-cn'), 'minimax')
  assert.equal(suggestSourceId('minimax'), 'minimax')
  assert.equal(suggestSourceId('minimax-global', 'https://api.minimax.io/anthropic'), 'minimax')
  assert.equal(suggestSourceId('custom', 'https://api.minimaxi.com/anthropic'), 'minimax')
  // Unrelated names are not claimed.
  assert.equal(suggestSourceId('sub2api-minimax'), 'sub2api')
})
