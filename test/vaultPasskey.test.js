import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  changeMasterPassword, createVault, deleteStoredVault, enableVaultPasskey, hasVaultPasskey, readStoredVault,
  removeVaultPasskey, unlockVault, unlockVaultWithPasskey,
} from '../src/lib/vaultCrypto.js'

test('a PRF passkey unlocks its local vault, survives a password change, and can be removed', async (t) => {
  const originalPassword = 'orange quarry vestibule pines'
  const nextPassword = 'meteor canvas bramble puppet'
  const items = [{ id: 'secret-1', password: 'example-secret' }]
  const { envelope } = await createVault(originalPassword, { items })
  t.after(() => deleteStoredVault())

  const credentialId = Uint8Array.of(17, 26, 31)
  let prfSalt
  let requests = 0
  let keyByte = 84
  let prfSupported = false
  const descriptor = Object.getOwnPropertyDescriptor(navigator, 'credentials')
  Object.defineProperty(navigator, 'credentials', { configurable: true, value: {
    async create({ publicKey }) {
      requests += 1
      assert.equal(publicKey.authenticatorSelection.userVerification, 'required')
      assert.equal(publicKey.challenge.byteLength, 32)
      prfSalt = publicKey.extensions.prf.eval.first
      return { rawId: credentialId.buffer, getClientExtensionResults: () => ({ prf: { enabled: prfSupported } }) }
    },
    async get({ publicKey }) {
      assert.equal(publicKey.userVerification, 'required')
      assert.deepEqual(publicKey.extensions.prf.eval.first, prfSalt)
      assert.deepEqual(new Uint8Array(publicKey.allowCredentials[0].id), credentialId)
      return { rawId: credentialId.buffer, getClientExtensionResults: () => ({ prf: { results: { first: new Uint8Array(32).fill(keyByte).buffer } } }) }
    },
  } })
  t.after(() => {
    if (descriptor) Object.defineProperty(navigator, 'credentials', descriptor)
    else delete navigator.credentials
  })

  await assert.rejects(enableVaultPasskey('wrong password', envelope), /current master password/u)
  assert.equal(requests, 0)
  await assert.rejects(enableVaultPasskey(originalPassword, envelope), /does not support/u)
  assert.equal(await hasVaultPasskey(), false)
  prfSupported = true
  await enableVaultPasskey(originalPassword, envelope)
  assert.equal(await hasVaultPasskey(), true)
  assert.deepEqual((await unlockVaultWithPasskey()).payload.items, items)
  assert.deepEqual(await readStoredVault(), envelope)

  const changed = await changeMasterPassword(originalPassword, nextPassword)
  assert.deepEqual((await unlockVaultWithPasskey()).payload.items, items)
  keyByte = 37
  await assert.rejects(unlockVaultWithPasskey())
  await removeVaultPasskey(changed.envelope)
  assert.equal(await hasVaultPasskey(), false)
  await assert.rejects(unlockVaultWithPasskey(), /Set up a passkey/u)
  assert.deepEqual((await unlockVault(nextPassword)).payload.items, items)
})
