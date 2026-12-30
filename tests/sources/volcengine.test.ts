import test from 'node:test'
import assert from 'node:assert/strict'

import { SourceError } from '../../src/host/sources/types.ts'
import { signBalanceRequest, uriEncode, volcengine } from '../../src/host/sources/volcengine.ts'

/** A fixed instant so the signature is reproducible run to run. */
const NOW = Date.UTC(2026, 10, 20, 13, 31, 54)

test('volcengine signing produces a deterministic canonical request', () => {
  const signed = signBalanceRequest('AKLTMOCKACCESSKEY0001', 'mock-secret-key', NOW)
  // Sorted by key: Action sorts before Version; both encodings are pass-through.
  assert.equal(signed.query, 'Action=QueryBalanceAcct&Version=2022-01-01')
  assert.equal(signed.headers['x-date'], '20261120T133154Z')
  // The payload hash of an empty body is a constant; a GET signs no body.
  assert.equal(signed.headers['x-content-sha256'], 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
  const authorization = signed.headers.authorization
  assert.ok(authorization)
  assert.match(
    authorization,
    /^HMAC-SHA256 Credential=AKLTMOCKACCESSKEY0001\/20261120\/cn-north-1\/billing\/request, SignedHeaders=host;x-content-sha256;x-date, Signature=[0-9a-f]{64}$/,
  )
})

test('volcengine signature changes with the secret key but not the access key alone', () => {
  const signatureOf = (ak: string, sk: string): string => {
    const authorization = signBalanceRequest(ak, sk, NOW).headers.authorization
    assert.ok(authorization)
    return authorization.split('Signature=')[1] ?? ''
  }
  assert.notEqual(signatureOf('AKLTMOCKACCESSKEY0001', 'secret-a'), signatureOf('AKLTMOCKACCESSKEY0001', 'secret-b'))
  // The access key is an identity, not signing material: same secret, same signature.
  assert.equal(signatureOf('AKLTMOCKACCESSKEY0001', 'secret-a'), signatureOf('AKLTMOCKACCESSKEY0002', 'secret-a'))
})

test('volcengine parsing reads the usable balance and the cash split', () => {
  const reading = volcengine.parse(
    {
      ResponseMetadata: { RequestId: 'req-1', Action: 'QueryBalanceAcct', Version: '2022-01-01' },
      Result: { AvailableBalance: 128.5, CashBalance: 100, ArrearsBalance: 0, FreezeAmount: 0, Currency: 'CNY', AccountID: 2100000000 },
    },
    'api',
  )
  assert.equal(reading.balances.length, 1)
  const balance = reading.balances[0]
  assert.ok(balance)
  assert.equal(balance.amount, 128.5)
  assert.equal(balance.currency, 'CNY')
  assert.equal(balance.toppedUp, 100)
  assert.deepEqual(reading.windows, [])
})

test('volcengine parsing accepts string-encoded amounts', () => {
  const reading = volcengine.parse({ Result: { AvailableBalance: '88.25', CashBalance: '88.25', Currency: 'CNY' } }, 'api')
  const balance = reading.balances[0]
  assert.ok(balance)
  assert.equal(balance.amount, 88.25)
  // Equal split carries no extra information, so no `toppedUp` is emitted.
  assert.equal(balance.toppedUp, undefined)
})

test('volcengine parsing falls back to cash when no usable balance is reported', () => {
  const reading = volcengine.parse({ Result: { CashBalance: 42 } }, 'api')
  const balance = reading.balances[0]
  assert.ok(balance)
  assert.equal(balance.amount, 42)
})

test('volcengine reports an auth failure carried inside an HTTP 200 body', () => {
  assert.throws(
    () => volcengine.parse({ ResponseMetadata: { Error: { Code: 'SignatureDoesNotMatch', Message: 'signature mismatch' } } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth' && /SignatureDoesNotMatch/.test(error.message),
  )
})

test('volcengine treats a non-authentication envelope error as an http failure', () => {
  assert.throws(
    () => volcengine.parse({ ResponseMetadata: { Error: { Code: 'InternalError', Message: 'boom' } } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'http',
  )
})

test('volcengine classifies clock-skew envelope errors as authentication failures', () => {
  assert.throws(
    () => volcengine.parse({ ResponseMetadata: { Error: { Code: 'RequestTimeTooSkewed', Message: 'clock skew too great' } } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth',
  )
})

test('volcengine rejects a payload with no balance field', () => {
  assert.throws(
    () => volcengine.parse({ Result: {} }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'parse',
  )
  assert.throws(
    () => volcengine.parse(null, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'parse',
  )
})

test('volcengine refuses to sign without both halves of the pair', () => {
  const input = { mode: 'api' as const, apiKey: 'AKLTMOCKACCESSKEY0001', now: NOW }
  assert.throws(
    () => volcengine.request(input),
    (error: unknown) => error instanceof SourceError && error.kind === 'config',
  )
  assert.throws(
    () => volcengine.request({ ...input, secret: '   ' }),
    (error: unknown) => error instanceof SourceError && error.kind === 'config',
  )
  const request = volcengine.request({ ...input, secret: 'mock-secret-key' })
  assert.equal(request.url, 'https://billing.volcengineapi.com/?Action=QueryBalanceAcct&Version=2022-01-01')
})

test('volcengine declares an AK/SK pair on a fixed official host', () => {
  assert.deepEqual(volcengine.credentialRefs('api'), ['VOLC_ACCESS_KEY'])
  assert.deepEqual(volcengine.secretRefs?.('api'), ['VOLC_SECRET_KEY'])
  assert.equal(volcengine.fixedBaseUrl, true)
})

test('volcengine signing matches hardcoded known-answer signatures (independently computed reference)', () => {
  // Vectors computed by an independent reference implementation of Volcengine V4
  // (canonicalRequest -> stringToSign -> HMAC chain) written outside this module.
  // Expected hex values are literals on purpose: never derive them via signBalanceRequest.
  const first = signBalanceRequest('AKLTMOCKACCESSKEY0001', 'mock-secret-key', Date.UTC(2026, 10, 20, 13, 31, 54))
  assert.ok(
    first.headers.authorization?.endsWith('Signature=061176b6e13c455783e738a3bf821b02aaf0277acc71a0585d75077903345cde'),
    first.headers.authorization,
  )

  // Fixed X-Date 20250329T180937Z (same X-Date shape as the official signature guide example).
  const second = signBalanceRequest('AKLTTESTACCESSKEY20250329', 'TEST_SECRET_KEY_FOR_KAT_20250329', Date.UTC(2025, 2, 29, 18, 9, 37))
  assert.equal(second.headers['x-date'], '20250329T180937Z')
  assert.ok(
    second.headers.authorization?.endsWith('Signature=fe8f2f20aaca4943545e9d01a6c61dffd95fb1c5f7a08b4a4464f612e0d53213'),
    second.headers.authorization,
  )
})

test('uriEncode encodes per RFC 3986 unreserved set (%20 not +, UTF-8 bytes, reserved chars)', () => {
  assert.equal(uriEncode('a b'), 'a%20b')
  assert.equal(uriEncode('中文'), '%E4%B8%AD%E6%96%87')
  assert.equal(uriEncode("!*'()+/="), '%21%2A%27%28%29%2B%2F%3D')
  assert.equal(uriEncode('AZaz09-_.~'), 'AZaz09-_.~')
})

test('volcengine request trims AK/SK, checks non-blank AK, and refuses redirects', () => {
  const trimmed = volcengine.request({ mode: 'api', apiKey: '  AKLTTRIMMED  \n', secret: '\t SKTRIMMED \n', now: NOW })
  assert.ok(trimmed.headers.authorization?.includes('Credential=AKLTTRIMMED/'))
  assert.equal(trimmed.redirect, 'error')

  assert.throws(
    () => volcengine.request({ mode: 'api', apiKey: '   ', secret: 'mock-secret-key', now: NOW }),
    (error: unknown) => error instanceof SourceError && error.kind === 'config',
  )
})

test('volcengine error envelope requires a non-blank Code and never echoes Message or bad Code characters', () => {
  // Empty Error object or Message-only object is not a failure envelope.
  const withEmptyError = volcengine.parse({ ResponseMetadata: { Error: {} }, Result: { AvailableBalance: 12 } }, 'api')
  assert.equal(withEmptyError.balances[0]?.amount, 12)
  const withMessageOnly = volcengine.parse({ ResponseMetadata: { Error: { Message: 'not an error code' } }, Result: { AvailableBalance: 15 } }, 'api')
  assert.equal(withMessageOnly.balances[0]?.amount, 15)

  const secretEcho = 'sk-secret-that-must-never-appear'
  assert.throws(
    () => volcengine.parse({ ResponseMetadata: { Error: { Code: 'AccessDenied', Message: `denied key ${secretEcho}` } } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.kind === 'auth' && error.message === 'volcengine AccessDenied' && !error.message.includes(secretEcho),
  )
  // Injection characters in Code fall back to the generic literal code name.
  assert.throws(
    () => volcengine.parse({ ResponseMetadata: { Error: { Code: 'Bad"; injection\\n' } } }, 'api'),
    (error: unknown) => error instanceof SourceError && error.message === 'volcengine Error',
  )
})
