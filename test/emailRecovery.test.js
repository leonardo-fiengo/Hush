import assert from 'node:assert/strict'
import { test } from 'node:test'
import 'fake-indexeddb/auto'
import { POST } from '../api/recovery-email.js'
import { makeEmailRecoveryCode, openEmailRecoveryCode, sendEmailRecoveryCode } from '../src/lib/emailRecovery.js'
import { createVaultEnvelope, openCurrentVaultEnvelope, recoverAndRewrapVaultEnvelope } from '../src/lib/vaultCryptoCore.js'

test('emails a device-bound recovery code and resets the master password locally', async (t) => {
  const originalPassword = 'orange quarry vestibule pines'
  const replacementPassword = 'meteor canvas bramble puppet'
  const setupToken = 'test-token-for-mocked-resend-only-42'
  const from = 'Hush <recovery@example.test>'
  const to = 'vault-owner@example.test'
  const items = ['password', 'passcode', 'api-key', 'secret'].map((type) => ({ id: type, type, password: 'example-' + type }))
  const { envelope, recoveryKey } = await createVaultEnvelope(originalPassword, { items })
  const code = await makeEmailRecoveryCode(envelope, recoveryKey)
  await assert.rejects(makeEmailRecoveryCode(envelope, 'invalid key'))
  await assert.rejects(openEmailRecoveryCode({ ...envelope, vaultId: 'other-vault' }, code), /where you set up/u)
  const tampered = code.slice(0, 20) + (code[20] === 'A' ? 'B' : 'A') + code.slice(21)
  await assert.rejects(openEmailRecoveryCode(envelope, tampered), /could not be opened/u)

  const environment = {
    RESEND_API_KEY: 'test-sending-key',
    HUSH_RECOVERY_FROM: from,
    HUSH_RECOVERY_TO: to,
    HUSH_RECOVERY_SETUP_TOKEN: setupToken,
  }
  for (const [name, value] of Object.entries(environment)) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }

  let outbound
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === '/api/recovery-email') return POST(new Request('https://hush.example.test' + url, options))
    assert.equal(url, 'https://api.resend.com/emails')
    assert.equal(options.headers.Authorization, 'Bearer ' + environment.RESEND_API_KEY)
    outbound = JSON.parse(options.body)
    return Response.json({ id: 'mock-email-id' })
  })

  await assert.rejects(sendEmailRecoveryCode('web', code, 'wrong-token'), /setup token/u)
  assert.equal(outbound, undefined)
  await sendEmailRecoveryCode('web', code, setupToken)
  assert.deepEqual(outbound.to, [to])
  assert.equal(outbound.from, from)
  assert.equal(outbound.text.includes(recoveryKey), false)
  assert.equal(outbound.text.includes(originalPassword), false)
  assert.equal(outbound.text.includes('example-api-key'), false)

  const deliveredCode = outbound.text.split('\n\n').at(-1)
  const unlockedKey = await openEmailRecoveryCode(envelope, deliveredCode)
  const recovered = await recoverAndRewrapVaultEnvelope(envelope, unlockedKey, replacementPassword)
  await assert.rejects(openCurrentVaultEnvelope(originalPassword, recovered.envelope))
  const reopened = await openCurrentVaultEnvelope(replacementPassword, recovered.envelope)
  assert.deepEqual(reopened.payload.items, items)
})
