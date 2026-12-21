import assert from 'node:assert/strict'
import test from 'node:test'
import { recordRpcEvidence, waitForEvidence } from '../../scripts/compatibility/browser-acceptance.mjs'

const models = [
  { id: 'deepseek-flash', name: 'Compatibility Flash' },
  { id: 'deepseek-v4-pro', name: 'Compatibility Pro' },
]

function catalogResponse(path, {
  status = 200, type = 'server-response', requestId = 'catalog-1', rpcId = requestId,
  ok = true, groups = [{ id: 'deepseek-official', models }],
} = {}) {
  return {
    url: () => `http://127.0.0.1${path}`,
    status: () => status,
    request: () => ({ postDataJSON: () => ({ rpcId: requestId }) }),
    json: async () => ({ type, rpcId, result: { ok, value: { groups } } }),
  }
}

for (const path of ['/api/session/modelCatalog', '/api/models/catalog']) {
  test(`browser accepts the fixture catalog from ${path}`, async () => {
    const evidence = { catalog: false }
    await recordRpcEvidence(evidence, catalogResponse(path))
    assert.equal(evidence.catalog, true)
  })
}

test('browser rejects unrelated, failed, mismatched or incomplete catalog responses', async () => {
  const path = '/api/models/catalog'
  const unrelated = { catalog: false }
  await recordRpcEvidence(unrelated, catalogResponse(`${path}-preview`))
  assert.equal(unrelated.catalog, false)
  for (const invalid of [
    { status: 500 }, { type: 'event' }, { requestId: null }, { rpcId: 'another-request' }, { ok: false },
    { groups: [{ id: 'another-provider', models }] },
    { groups: [{ id: 'deepseek-official', models: models.slice(0, 1) }] },
  ]) {
    const evidence = { catalog: false }
    await recordRpcEvidence(evidence, catalogResponse(path, invalid))
    assert.equal(evidence.catalog, false, JSON.stringify(invalid))
  }
})

test('browser timeout reports only missing RPC evidence', async () => {
  const evidence = { state: true, credentials: true, catalog: false, selection: true }
  await assert.rejects(waitForEvidence(evidence, Object.keys(evidence), 0), {
    message: 'Missing browser RPC evidence: catalog',
  })
})
