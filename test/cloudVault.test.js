import test from 'node:test'
import assert from 'node:assert/strict'
import { handleCloudVault } from '../api/cloud-vault.js'
import { cloudSyncAction } from '../src/lib/cloudVault.js'
import { createVaultEnvelope, openCurrentVaultEnvelope, persistVaultEnvelope } from '../src/lib/vaultCryptoCore.js'
import { deserializeEnvelope, serializeEnvelope } from '../src/lib/vaultTransfer.js'

test('only sync changes that descend from the last shared version', () => {
  const first = { vaultId: 'vault-1', revision: 1, sync: { changeId: 'first' } }
  const local = { ...first, revision: 2, sync: { changeId: 'local' } }
  const remote = { ...first, revision: 3, sync: { changeId: 'remote' } }
  assert.equal(cloudSyncAction(first, null, null), 'upload')
  assert.equal(cloudSyncAction(local, first, 'first'), 'upload')
  assert.equal(cloudSyncAction(first, remote, 'first'), 'download')
  assert.equal(cloudSyncAction(local, remote, 'first'), 'conflict')
  assert.equal(cloudSyncAction(local, first, 'local'), 'conflict')
  assert.equal(cloudSyncAction(local, local, null), 'current')
  assert.equal(cloudSyncAction(local, { ...local, vaultId: 'different' }, 'first'), 'conflict')
})

test('cloud API stores authenticatable ciphertext and rejects mismatched accounts and stale writes', async (t) => {
  const origin = 'https://hush.example'
  const owner = '1'.repeat(64)
  let identity = { accountId: owner }
  const records = new Map()
  const previous = process.env.DATABASE_URL
  process.env.DATABASE_URL = 'postgresql://test:test@db.example/test'
  t.after(() => {
    if (previous === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = previous
  })

  const connect = () => async (strings, ...values) => {
    const statement = strings.join('?')
    if (statement.startsWith('SELECT')) return records.has(values[0]) ? [records.get(values[0])] : []
    if (statement.startsWith('INSERT')) {
      const [id, vaultId, revision, change_id, archive] = values
      if (records.has(id)) return []
      records.set(id, { vaultId, revision, change_id, archive })
      return [{ change_id }]
    }
    const [revision, change_id, archive, id, vaultId, expected] = values
    const old = records.get(id)
    if (old?.vaultId !== vaultId || old.change_id !== expected || old.revision >= revision) return []
    records.set(id, { vaultId, revision, change_id, archive })
    return [{ change_id }]
  }
  const request = (options) => handleCloudVault(new Request(origin + '/api/cloud-vault', options), () => identity, connect)
  const put = (body, previousId, account = owner) => request({
    method: 'PUT',
    headers: {
      Origin: origin,
      'X-Hush-Account': account,
      ...(previousId ? { 'If-Match': '"' + previousId + '"' } : { 'If-None-Match': '*' }),
    },
    body,
  })

  const password = 'Lantern orchard valley blanket 42'
  const { envelope, dataKey, payload } = await createVaultEnvelope(password, { items: [{ id: 'secret', password: 'sample value' }] })
  const archive = serializeEnvelope(envelope)
  assert.equal(archive.includes('sample value'), false)
  assert.equal((await put(archive, null, '2'.repeat(64))).status, 403)
  assert.equal((await put(JSON.stringify({ ...JSON.parse(archive), plaintext: 'must never be saved' }))).status, 400)
  assert.equal((await put(archive)).status, 200)
  assert.equal((await put(archive)).status, 409)

  const next = await persistVaultEnvelope(dataKey, envelope, payload)
  assert.equal((await put(serializeEnvelope(next), envelope.sync.changeId)).status, 200)
  assert.equal((await put(serializeEnvelope(next), envelope.sync.changeId)).status, 409)
  const response = await request()
  assert.match(response.headers.get('Cache-Control'), /no-store/u)
  const restored = deserializeEnvelope((await response.json()).archive)
  assert.equal((await openCurrentVaultEnvelope(password, restored)).payload.items[0].password, 'sample value')

  identity = { accountId: '2'.repeat(64) }
  assert.equal((await (await request()).json()).archive, null)
  identity = null
  assert.equal((await request()).status, 401)
})
