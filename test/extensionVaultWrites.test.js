import test from 'node:test'
import assert from 'node:assert/strict'
import { deserializeEnvelope } from '../src/lib/vaultTransfer.js'

function storageArea() {
  const values = {}
  return {
    async setAccessLevel() {},
    async get(key) {
      return structuredClone(key === null ? values : { [key]: values[key] })
    },
    async set(entries) {
      Object.assign(values, structuredClone(entries))
    },
    async remove(keys) {
      for (const key of [keys].flat()) delete values[key]
    },
  }
}

test('the extension commits one of two concurrent edits from the same vault snapshot', async (t) => {
  const id = 'abcdefghijklmnopabcdefghijklmnop'
  let onMessage
  const ignoredEvent = { addListener() {} }
  globalThis.chrome = {
    storage: { local: storageArea(), session: storageArea() },
    runtime: {
      id,
      getURL: (path) => 'chrome-extension://' + id + path,
      onMessage: { addListener(listener) { onMessage = listener } },
      onMessageExternal: ignoredEvent,
    },
    alarms: { async clear() {}, async create() {}, onAlarm: ignoredEvent },
    idle: { onStateChanged: ignoredEvent },
    tabs: { onRemoved: ignoredEvent, onUpdated: ignoredEvent },
  }
  t.after(() => { delete globalThis.chrome })
  await import('../extension/src/service-worker.js')
  const sender = { id, url: 'chrome-extension://' + id + '/vault.html' }
  const send = (action, data) => new Promise((resolve) => onMessage({ action, ...data }, sender, resolve))
  const password = 'Synthetic Granite Meadow Compass 74'
  const created = await send('create-vault', { password, payload: { schemaVersion: 2, items: [], preferences: {} } })
  assert.equal(created.ok, true, created.error)

  const envelope = deserializeEnvelope(created.archive)
  const expectedVault = { vaultId: envelope.vaultId, revision: envelope.revision, changeId: envelope.sync.changeId }
  const save = (id) => send('replace-payload', {
    expectedVault, payload: { ...created.payload, items: [{ id }] },
  })
  const [first, second] = await Promise.all([save('first edit'), save('second edit')])
  assert.equal(first.ok, true, first.error)
  assert.equal(second.ok, false)
  assert.match(second.error, /vault changed/)

  const saved = await send('resume-vault')
  assert.deepEqual(saved.payload.items, [{ id: 'first edit' }])
  const latest = deserializeEnvelope(saved.archive)
  assert.equal(latest.revision, envelope.revision + 1)

  const renewed = await send('renew-recovery-key', {
    password,
    expectedVault: { vaultId: latest.vaultId, revision: latest.revision, changeId: latest.sync.changeId },
  })
  assert.equal(renewed.ok, true, renewed.error)
  assert.notEqual(renewed.recoveryKey, created.recoveryKey)
  assert.equal((await send('lock')).ok, true)
  assert.equal((await send('status')).unlocked, false)
  assert.deepEqual((await send('unlock', { password })).payload.items, saved.payload.items)
})

