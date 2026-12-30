import test from 'node:test'
import assert from 'node:assert/strict'

import {
  describeCredentials,
  orderedCredentialRefs,
  resolveApiKey,
  resolveSecret,
  type CredentialLookup,
} from '../../src/host/credentials.ts'
import { deepseek } from '../../src/host/sources/deepseek.ts'
import { kimi } from '../../src/host/sources/kimi.ts'
import { volcengine } from '../../src/host/sources/volcengine.ts'

function lookupFrom(entries: Record<string, string | { value: string; source: string }>): CredentialLookup {
  return {
    async resolve(ref) {
      const hit = entries[ref]
      if (hit === undefined) return undefined
      return typeof hit === 'string' ? { value: hit, source: 'store' } : hit
    },
    async describe(ref) {
      const hit = entries[ref]
      if (hit === undefined) return { configured: false, writable: true }
      return { configured: true, source: typeof hit === 'string' ? 'store' : hit.source, writable: true }
    },
  }
}

test('orderedCredentialRefs prefers the override, then provider env refs, then the source defaults', () => {
  assert.deepEqual(orderedCredentialRefs(deepseek, 'api'), ['DEEPSEEK_API_KEY'])
  assert.deepEqual(orderedCredentialRefs(deepseek, 'api', { preferredRefs: ['MY_DS_KEY'] }), [
    'MY_DS_KEY',
    'DEEPSEEK_API_KEY',
  ])
  assert.deepEqual(
    orderedCredentialRefs(deepseek, 'api', { overrideRef: 'TEAM_KEY', preferredRefs: ['MY_DS_KEY'] }),
    ['TEAM_KEY', 'MY_DS_KEY', 'DEEPSEEK_API_KEY'],
  )
})

test('orderedCredentialRefs drops duplicates and blank refs', () => {
  assert.deepEqual(
    orderedCredentialRefs(deepseek, 'api', { overrideRef: 'DEEPSEEK_API_KEY', preferredRefs: ['  ', 'X', 'X'] }),
    ['DEEPSEEK_API_KEY', 'X'],
  )
})

test('resolveApiKey returns the first ref that resolves, with its origin', async () => {
  const lookup = lookupFrom({ MY_DS_KEY: { value: 'sk-team', source: 'env' } })

  const resolved = await resolveApiKey(deepseek, 'api', { preferredRefs: ['MY_DS_KEY'] }, lookup)

  assert.deepEqual(resolved, { apiKey: 'sk-team', ref: 'MY_DS_KEY', origin: 'env' })
})

test('resolveApiKey lets an explicit override beat a resolvable built-in ref', async () => {
  const lookup = lookupFrom({ TEAM_KEY: 'sk-team', DEEPSEEK_API_KEY: 'sk-personal' })

  const resolved = await resolveApiKey(deepseek, 'api', { overrideRef: 'TEAM_KEY' }, lookup)

  assert.equal(resolved?.apiKey, 'sk-team')
  assert.equal(resolved?.ref, 'TEAM_KEY')
})

test('resolveApiKey follows the mode, so Kimi coding-plan prefers its own key', async () => {
  const lookup = lookupFrom({ KIMI_CODING_API_KEY: 'sk-kimi', MOONSHOT_API_KEY: 'sk-moonshot' })

  const codingPlan = await resolveApiKey(kimi, 'coding-plan', {}, lookup)
  const api = await resolveApiKey(kimi, 'api', {}, lookup)

  assert.equal(codingPlan?.ref, 'KIMI_CODING_API_KEY')
  assert.equal(api?.ref, 'MOONSHOT_API_KEY')
})

test('resolveApiKey reports nothing when no candidate is configured', async () => {
  const resolved = await resolveApiKey(deepseek, 'api', {}, lookupFrom({}))

  assert.equal(resolved, undefined)
})

test('resolveApiKey ignores blank and whitespace-only secrets', async () => {
  const lookup = lookupFrom({ DEEPSEEK_API_KEY: '   ', SECOND: 'sk-real' })

  const resolved = await resolveApiKey(deepseek, 'api', { preferredRefs: ['SECOND'] }, lookup)

  assert.equal(resolved?.apiKey, 'sk-real')
  assert.equal(await resolveApiKey(deepseek, 'api', {}, lookupFrom({ DEEPSEEK_API_KEY: '' })), undefined)
})

test('describeCredentials lists every candidate with its status and never a value', async () => {
  const lookup = lookupFrom({ DEEPSEEK_API_KEY: { value: 'sk-secret', source: 'env' } })

  const described = await describeCredentials(deepseek, 'api', { preferredRefs: ['MY_DS_KEY'] }, lookup)

  assert.deepEqual(described, {
    candidates: [
      { ref: 'MY_DS_KEY', configured: false, writable: true },
      { ref: 'DEEPSEEK_API_KEY', configured: true, source: 'env', writable: true },
    ],
    configured: true,
    ref: 'DEEPSEEK_API_KEY',
    source: 'env',
    writable: true,
  })
  assert.equal(JSON.stringify(described).includes('sk-secret'), false)
})

test('describeCredentials reports an unconfigured target when nothing resolves', async () => {
  const described = await describeCredentials(kimi, 'coding-plan', {}, lookupFrom({}))

  assert.equal(described.configured, false)
  assert.equal(described.ref, undefined)
  assert.deepEqual(
    described.candidates.map(candidate => candidate.ref),
    ['KIMI_CODING_API_KEY', 'KIMI_API_KEY', 'MOONSHOT_API_KEY'],
  )
})

test('an environment-supplied credential is reported as not writable', async () => {
  const lookup: CredentialLookup = {
    resolve: async () => ({ value: 'sk-from-env', source: 'env' }),
    describe: async () => ({ configured: true, source: 'env', writable: false }),
  }

  const described = await describeCredentials(deepseek, 'api', {}, lookup)

  assert.equal(described.writable, false)
  assert.deepEqual(described.candidates, [{ ref: 'DEEPSEEK_API_KEY', configured: true, source: 'env', writable: false }])
})

test('a signed AK/SK source ignores the provider inference key and uses its Access Key ref', async () => {
  const lookup = lookupFrom({
    VOLCES_API_KEY: 'ark-inference-key',
    VOLC_ACCESS_KEY: 'AKLT-example',
    VOLC_SECRET_KEY: 'secret',
  })

  const options = { preferredRefs: ['VOLCES_API_KEY'], allowDefaultRefs: false }
  const refs = orderedCredentialRefs(volcengine, 'api', options)
  const resolved = await resolveApiKey(volcengine, 'api', options, lookup)

  assert.deepEqual(refs, ['VOLC_ACCESS_KEY'])
  assert.equal(resolved?.apiKey, 'AKLT-example')
  assert.equal(resolved?.ref, 'VOLC_ACCESS_KEY')
})

test('resolveSecret skips blank values, returns raw values and honors overrideRef', async () => {
  const lookup = lookupFrom({
    VOLC_SECRET_KEY: '  default-sk  ',
    CUSTOM_SK: '  override-sk \n',
  })

  // Raw values on purpose: trimming is volcengine.request()'s job, not the resolver's.
  const def = await resolveSecret(volcengine, 'api', lookup)
  assert.deepEqual(def, { value: '  default-sk  ', ref: 'VOLC_SECRET_KEY' })

  const over = await resolveSecret(volcengine, 'api', lookup, 'CUSTOM_SK')
  assert.deepEqual(over, { value: '  override-sk \n', ref: 'CUSTOM_SK' })

  // An override ref that resolves to nothing falls through to the next declared secretRef.
  const partialLookup = lookupFrom({ VOLC_SECRET_KEY: 'default-sk' })
  const fallbackSecret = await resolveSecret(volcengine, 'api', partialLookup, 'MISSING_SK')
  assert.deepEqual(fallbackSecret, { value: 'default-sk', ref: 'VOLC_SECRET_KEY' })

  // Whitespace-only values count as unconfigured.
  assert.equal(await resolveSecret(volcengine, 'api', lookupFrom({ VOLC_SECRET_KEY: '   ' }), undefined), undefined)
  assert.equal(await resolveSecret(deepseek, 'api', lookup, 'CUSTOM_SK'), undefined)
})

test('describeCredentials requires both AK and SK for configured=true on signed pairs and reports secret status', async () => {
  const onlyAk = await describeCredentials(volcengine, 'api', {}, lookupFrom({ VOLC_ACCESS_KEY: 'ak-value' }))
  assert.equal(onlyAk.configured, false)
  assert.equal(onlyAk.secretMissing, true)
  assert.equal(onlyAk.secretRef, undefined)
  assert.deepEqual(onlyAk.secretCandidates?.map(c => [c.ref, c.configured]), [['VOLC_SECRET_KEY', false]])

  const both = await describeCredentials(
    volcengine,
    'api',
    {},
    lookupFrom({ VOLC_ACCESS_KEY: 'ak-value', VOLC_SECRET_KEY: 'sk-value' }),
  )
  assert.equal(both.configured, true)
  assert.equal(both.secretMissing, false)
  assert.equal(both.secretRef, 'VOLC_SECRET_KEY')
  assert.equal(JSON.stringify(both).includes('sk-value'), false)

  const customPair = await describeCredentials(
    volcengine,
    'api',
    { overrideRef: 'MY_AK', secretKeyRef: 'MY_SK' },
    lookupFrom({ MY_AK: 'ak1', MY_SK: 'sk2' }),
  )
  assert.equal(customPair.configured, true)
  assert.equal(customPair.ref, 'MY_AK')
  assert.equal(customPair.secretRef, 'MY_SK')
  assert.deepEqual(customPair.secretCandidates?.map(c => c.ref), ['MY_SK', 'VOLC_SECRET_KEY'])

  // No undefined-valued own keys, so schema.parse / JSON round-trips keep deep equality.
  const onlyAkRound = JSON.parse(JSON.stringify(onlyAk)) as typeof onlyAk
  assert.deepEqual(onlyAkRound, onlyAk)
})
