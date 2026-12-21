import test from 'node:test'
import assert from 'node:assert/strict'

import { normalizeConfig } from '../../src/shared/config.ts'
import {
  collectProviderCatalog,
  deriveProviderKeyRef,
  providerCredentialRefs,
  providerEndpointHints,
} from '../../src/host/provider-refs.ts'

const PI_AI = {
  providers: {
    orcarouter: { apiKeyEnv: 'ORCAROUTER_API_KEY', baseURL: 'https://api.orcarouter.ai/v1', models: [] },
    'glm-coding': { apiKeyEnv: 'GLM_KEY', baseURL: 'https://open.bigmodel.cn/api/paas/v4' },
    'kimi-code': { apiKeyEnv: 'KIMI_KEY', baseURL: 'https://api.kimi.com/coding/v1' },
    anonymous: { baseURL: 'https://api.deepseek.com/v1' },
  },
}

test('the native DeepSeek namespace contributes only to its own provider', () => {
  for (const provider of ['deepseek', 'deepseek-official']) {
    assert.deepEqual(providerCredentialRefs({ provider, sourceId: 'deepseek', deepseekSettings: { apiKeyEnv: 'MY_DS_KEY' } }), ['MY_DS_KEY'])
  }
  assert.deepEqual(providerCredentialRefs({ provider: 'relay', sourceId: 'deepseek', deepseekSettings: { apiKeyEnv: 'MY_DS_KEY' } }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'deepseek', sourceId: 'zai', deepseekSettings: { apiKeyEnv: 'MY_DS_KEY' } }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'deepseek', sourceId: 'deepseek', baseUrl: 'https://relay.example', deepseekSettings: { apiKeyEnv: 'MY_DS_KEY' } }), [])
})

test('pi-ai discovery reads only the owner profile and never aggregates by source', () => {
  const gatewayConfig = normalizeConfig({ providers: { orcarouter: { sourceId: 'sub2api' } } })
  assert.deepEqual(providerCredentialRefs({ provider: 'orcarouter', sourceId: 'sub2api', piAiSettings: PI_AI, config: gatewayConfig }), ['ORCAROUTER_API_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'orcarouter', sourceId: 'sub2api', piAiSettings: PI_AI }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'glm-coding', sourceId: 'zai', piAiSettings: PI_AI }), ['GLM_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi-code', sourceId: 'kimi', piAiSettings: PI_AI }), ['KIMI_KEY'])
  assert.deepEqual(providerCredentialRefs({ sourceId: 'sub2api', piAiSettings: PI_AI }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'anonymous', sourceId: 'deepseek', piAiSettings: PI_AI, deepseekSettings: { apiKeyEnv: 'NATIVE_KEY' } }), [])
})

test('two OpenCode routes each discover only their own ref', () => {
  const piAiSettings = { providers: {
    'opencode-go': { apiKeyEnv: 'GO_KEY' },
    'opencode-go-deepseek': { apiKeyEnv: 'OTHER_GO_KEY', baseURL: 'https://opencode.ai/zen/go/v1' },
  } }
  assert.deepEqual(providerCredentialRefs({ provider: 'opencode-go', sourceId: 'opencode', piAiSettings }), ['GO_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'opencode-go-deepseek', sourceId: 'opencode', piAiSettings }), ['OTHER_GO_KEY'])
})

test('refs are trimmed and never invented from blank or non-string values', () => {
  for (const [apiKeyEnv, expected] of [[' MY_DS_KEY ', ['MY_DS_KEY']], ['', []], [42, []]] as const) {
    assert.deepEqual(providerCredentialRefs({ provider: 'deepseek', sourceId: 'deepseek', deepseekSettings: { apiKeyEnv } }), expected)
  }
})

test('malformed settings documents are simply ignored', () => {
  for (const input of [
    { sourceId: 'deepseek' },
    { sourceId: 'deepseek', deepseekSettings: null, piAiSettings: 'nope' },
    { sourceId: 'deepseek', deepseekSettings: [], piAiSettings: { providers: [] } },
    { sourceId: 'deepseek', piAiSettings: { providers: { deepseek: null, other: 'x' } } },
  ]) {
    assert.deepEqual(providerCredentialRefs({ provider: 'deepseek', ...input }), [])
  }
})

test('credential discovery honors explicit source overrides instead of guessing again', () => {
  const piAiSettings = { providers: { 'my-kimi': { apiKeyEnv: 'RELAY_KEY', baseURL: 'https://relay.example/v1' } } }
  const config = normalizeConfig({ providers: { 'my-kimi': { sourceId: 'sub2api' } } })
  assert.deepEqual(providerCredentialRefs({ provider: 'my-kimi', sourceId: 'sub2api', mode: 'api', piAiSettings, config }), ['RELAY_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'my-kimi', sourceId: 'kimi', mode: 'api', piAiSettings, config }), [])
})

test('hidden, unsupported and account-mode providers do not contribute API credentials', () => {
  const piAiSettings = { providers: {
    'sub2api-hidden': { apiKeyEnv: 'HIDDEN_KEY', baseURL: 'https://hidden.example/v1' },
    'sub2api-unsupported': { apiKeyEnv: 'UNSUPPORTED_KEY', baseURL: 'https://unsupported.example/v1' },
  } }
  const config = normalizeConfig({ providers: {
    'sub2api-hidden': { mode: 'hidden' }, 'sub2api-unsupported': { mode: 'account' },
  } })
  for (const provider of Object.keys(piAiSettings.providers)) {
    assert.deepEqual(providerCredentialRefs({ provider, sourceId: 'sub2api', piAiSettings, config }), [])
  }
  assert.deepEqual(providerCredentialRefs({ provider: 'deepseek-official', sourceId: 'deepseek', mode: 'account', deepseekSettings: { apiKeyEnv: 'KEY' } }), [])
})

test('changing a provider origin cannot silently reuse its declared credential', () => {
  const config = normalizeConfig({ providers: { orcarouter: { sourceId: 'sub2api' } } })
  assert.deepEqual(providerCredentialRefs({ provider: 'orcarouter', sourceId: 'sub2api', baseUrl: 'https://different.example', piAiSettings: PI_AI, config }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'orcarouter', sourceId: 'sub2api', baseUrl: 'https://api.orcarouter.ai', piAiSettings: PI_AI, config }), ['ORCAROUTER_API_KEY'])
})

test('providerEndpointHints reports each configured endpoint, trimmed', () => {
  assert.deepEqual(providerEndpointHints(PI_AI), {
    orcarouter: 'https://api.orcarouter.ai/v1',
    'glm-coding': 'https://open.bigmodel.cn/api/paas/v4',
    'kimi-code': 'https://api.kimi.com/coding/v1',
    anonymous: 'https://api.deepseek.com/v1',
  })
  assert.deepEqual(providerEndpointHints({ providers: { a: { baseURL: '  ' }, b: 'x' } }), {})
  assert.deepEqual(providerEndpointHints(undefined), {})
})

test('Moonshot and Kimi Code owner refs stay within their billing mode', () => {
  const piAiSettings = { providers: {
    moonshot: { apiKeyEnv: 'WALLET_KEY', baseURL: 'https://api.moonshot.cn/v1' },
    kimi: { apiKeyEnv: 'CODE_KEY', baseURL: 'https://api.kimi.ai/coding/v1' },
  } }
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshot', sourceId: 'kimi', mode: 'api', piAiSettings }), ['WALLET_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi', sourceId: 'kimi', mode: 'coding-plan', piAiSettings }), ['CODE_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshot', sourceId: 'kimi', mode: 'coding-plan', piAiSettings }), [])
})

test('Kimi ref filtering honors explicit modes, endpoint pins and hidden routes', () => {
  const piAiSettings = { providers: {
    'kimi-code': { apiKeyEnv: 'OVERRIDE_KEY' }, 'kimi-coding': { apiKeyEnv: 'HIDDEN_KEY' },
    kimi: { apiKeyEnv: 'PINNED_KEY', baseURL: 'https://api.kimi.ai/coding/v1' },
  } }
  const config = normalizeConfig({ providers: {
    'kimi-code': { mode: 'api' }, 'kimi-coding': { mode: 'hidden' }, kimi: { baseUrl: 'https://api.kimi.ai' },
  } })
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi-code', sourceId: 'kimi', mode: 'api', piAiSettings, config }), ['OVERRIDE_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi-coding', sourceId: 'kimi', mode: 'coding-plan', piAiSettings, config }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi', sourceId: 'kimi', mode: 'coding-plan', piAiSettings, config }), ['PINNED_KEY'])
})

test('pi-ai catalog defaults resolve DSH 0.3 routes whose profiles omit baseURL', () => {
  const catalog = collectProviderCatalog()
  const piAiSettings = { providers: {
    'kimi-coding': { apiKeyEnv: 'KIMI_CODING_API_KEY' },
    moonshotai: { apiKeyEnv: 'MOONSHOTAI_API_KEY' },
    'moonshotai-cn': { apiKeyEnv: 'MOONSHOTAI_CN_API_KEY' },
    minimax: { apiKeyEnv: 'MINIMAX_API_KEY' },
    'minimax-cn': {},
  } }
  const hints = providerEndpointHints(piAiSettings, catalog, Object.keys(piAiSettings.providers))
  assert.deepEqual(hints, {
    'kimi-coding': 'https://api.kimi.com/coding/v1',
    moonshotai: 'https://api.moonshot.ai/v1',
    'moonshotai-cn': 'https://api.moonshot.cn/v1',
    minimax: 'https://api.minimax.io/anthropic',
    'minimax-cn': 'https://api.minimaxi.com/anthropic',
  })
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi-coding', sourceId: 'kimi', mode: 'coding-plan', baseUrl: hints['kimi-coding'], piAiSettings, catalog }), ['KIMI_CODING_API_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai', sourceId: 'kimi', mode: 'api', baseUrl: hints.moonshotai, piAiSettings, catalog }), ['MOONSHOTAI_API_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai-cn', sourceId: 'kimi', mode: 'api', baseUrl: hints['moonshotai-cn'], piAiSettings, catalog }), ['MOONSHOTAI_CN_API_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'minimax', sourceId: 'minimax', mode: 'coding-plan', baseUrl: hints.minimax, piAiSettings, catalog }), ['MINIMAX_API_KEY'])
  assert.deepEqual(providerCredentialRefs({ provider: 'minimax-cn', sourceId: 'minimax', mode: 'coding-plan', baseUrl: hints['minimax-cn'], piAiSettings, catalog }), ['MINIMAX_CN_API_KEY'])
  // A custom endpoint override never borrows the built-in route's credentials.
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai', sourceId: 'kimi', mode: 'api', baseUrl: 'https://relay.example/v1', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'minimax-cn', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'https://relay.example/anthropic', piAiSettings, catalog }), [])
})

test('live listConfigurableProviders entries extend and override the built-in pi-ai catalog', () => {
  const catalog = collectProviderCatalog([
    { provider: 'moonshotai', defaultBaseURL: 'https://api.moonshot.ai/custom-v1', nativeAuth: { env: ['MOONSHOT_API_KEY'], oauth: false } },
    { provider: 'kimi-next', defaultBaseURL: 'https://api.kimi.com/coding/v2', nativeAuth: { env: ['KIMI_NEXT_KEY', ' '] } },
    null,
    { provider: '' },
  ])
  assert.equal(catalog.moonshotai?.baseUrl, 'https://api.moonshot.ai/custom-v1')
  assert.deepEqual(catalog['kimi-next'], { baseUrl: 'https://api.kimi.com/coding/v2', env: ['KIMI_NEXT_KEY'] })
  assert.equal(catalog['minimax-cn']?.baseUrl, 'https://api.minimaxi.com/anthropic')
  assert.equal(deriveProviderKeyRef('minimax-cn'), 'MINIMAX_CN_API_KEY')
})

test('blank profile baseURL keeps catalog routing and http origins are never official', () => {
  const catalog = collectProviderCatalog()
  const piAiSettings = { providers: { 'minimax-cn': { baseURL: '  ', apiKeyEnv: 'MINIMAX_CN_API_KEY' } } }
  assert.deepEqual(
    providerCredentialRefs({ provider: 'minimax-cn', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'https://api.minimaxi.com/anthropic', piAiSettings, catalog }),
    ['MINIMAX_CN_API_KEY'],
  )
  assert.deepEqual(
    providerCredentialRefs({ provider: 'minimax', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'http://api.minimax.io', piAiSettings: { providers: { minimax: {} } }, catalog }),
    [],
  )
})

test('built-in pi-ai routes with a custom baseURL and no apiKeyEnv never fall back to official refs', () => {
  const catalog = collectProviderCatalog()
  const piAiSettings = { providers: {
    moonshotai: { baseURL: 'https://relay.example/v1' },
    'kimi-coding': { baseURL: 'https://relay.example/coding/v1' },
    'minimax-cn': { baseURL: 'https://relay.example/anthropic' },
    zai: { baseURL: 'http://api.z.ai/api/coding/paas/v4' },
    'moonshotai-cn': { baseURL: 'not-a-url' },
    minimax: { baseURL: 'https://relay.example/anthropic', apiKeyEnv: 'RELAY_MINIMAX_KEY' },
  } }

  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai', sourceId: 'kimi', mode: 'api', baseUrl: 'https://relay.example', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai', sourceId: 'kimi', mode: 'api', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'kimi-coding', sourceId: 'kimi', mode: 'coding-plan', baseUrl: 'https://relay.example', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'minimax-cn', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'https://relay.example', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'zai', sourceId: 'zai', mode: 'coding-plan', baseUrl: 'http://api.z.ai', piAiSettings, catalog }), [])
  assert.deepEqual(providerCredentialRefs({ provider: 'moonshotai-cn', sourceId: 'kimi', mode: 'api', piAiSettings, catalog }), [])
  // Explicit apiKeyEnv on a custom baseURL remains the owner's declared credential.
  assert.deepEqual(providerCredentialRefs({ provider: 'minimax', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'https://relay.example', piAiSettings, catalog }), ['RELAY_MINIMAX_KEY'])

  // Official origins (matching catalog origin or official vendor mirror) still allow catalog fallback.
  const officialSettings = { providers: {
    moonshotai: { baseURL: 'https://api.moonshot.ai/custom-v1' },
    'minimax-cn': { baseURL: 'https://api.minimax.cn/anthropic' },
    'kimi-coding': { baseURL: '   ' },
  } }
  assert.deepEqual(
    providerCredentialRefs({ provider: 'moonshotai', sourceId: 'kimi', mode: 'api', baseUrl: 'https://api.moonshot.ai', piAiSettings: officialSettings, catalog }),
    ['MOONSHOTAI_API_KEY', 'MOONSHOT_API_KEY'],
  )
  assert.deepEqual(
    providerCredentialRefs({ provider: 'minimax-cn', sourceId: 'minimax', mode: 'coding-plan', baseUrl: 'https://api.minimax.cn', piAiSettings: officialSettings, catalog }),
    ['MINIMAX_CN_API_KEY'],
  )
  assert.deepEqual(
    providerCredentialRefs({ provider: 'kimi-coding', sourceId: 'kimi', mode: 'coding-plan', baseUrl: 'https://api.kimi.com', piAiSettings: officialSettings, catalog }),
    ['KIMI_CODING_API_KEY', 'KIMI_API_KEY'],
  )

  // Repointing a built-in route to another source's official origin never leaks the original vendor's catalog key.
  const crossSourceConfig = normalizeConfig({ providers: { moonshotai: { sourceId: 'routerhub' } } })
  const crossSourceSettings = { providers: { moonshotai: { baseURL: 'https://routerhub.si/v1' } } }
  assert.deepEqual(
    providerCredentialRefs({ provider: 'moonshotai', sourceId: 'routerhub', mode: 'api', baseUrl: 'https://routerhub.si', piAiSettings: crossSourceSettings, config: crossSourceConfig, catalog }),
    [],
  )

  // A catalog entry without baseUrl only falls back when the profile declares an official origin for that source.
  const noBaseCatalog = { 'kimi-custom': { env: ['KIMI_API_KEY'] } }
  assert.deepEqual(
    providerCredentialRefs({ provider: 'kimi-custom', sourceId: 'kimi', mode: 'api', baseUrl: 'https://relay.example', piAiSettings: { providers: { 'kimi-custom': { baseURL: 'https://relay.example/v1' } } }, catalog: noBaseCatalog }),
    [],
  )
  assert.deepEqual(
    providerCredentialRefs({ provider: 'kimi-custom', sourceId: 'kimi', mode: 'api', baseUrl: 'https://api.moonshot.cn', piAiSettings: { providers: { 'kimi-custom': { baseURL: 'https://api.moonshot.cn/v1' } } }, catalog: noBaseCatalog }),
    ['KIMI_CUSTOM_API_KEY', 'KIMI_API_KEY'],
  )
})
