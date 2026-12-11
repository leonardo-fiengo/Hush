import {
  benchmarkArgon2id,
  changeMasterPasswordEnvelope,
  createPasskeyWrap,
  createVaultEnvelope,
  CURRENT_FORMAT,
  DEFAULT_ARGON2_PARAMS,
  LEGACY_FORMAT,
  LEGACY_PBKDF2_ITERATIONS,
  migrateLegacyVaultEnvelope,
  openCurrentVaultEnvelope,
  openVaultWithDataKey,
  openVaultWithPasskey,
  persistVaultEnvelope,
  recoverAndRewrapVaultEnvelope,
  renewRecoveryKeyEnvelope,
} from './vaultCryptoCore.js'
import { createVaultPasskey, getPasskeyWrappingKey } from './passkey.js'

const DB_NAME = 'hush-encrypted-vault'
const STORE_NAME = 'vaults'
const PASSKEY_STORE = 'passkeys'
const RECORD_KEY = 'primary'

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(STORE_NAME)) database.createObjectStore(STORE_NAME)
      if (!database.objectStoreNames.contains(PASSKEY_STORE)) database.createObjectStore(PASSKEY_STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function transact(mode, operation, stores = [STORE_NAME]) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(stores, mode)
    const request = operation(transaction.objectStore(stores[0]), transaction)
    let result
    request.onsuccess = () => { result = request.result }
    transaction.oncomplete = () => {
      database.close()
      resolve(result)
    }
    transaction.onabort = () => {
      const error = transaction.error || request.error || new Error('The vault changed or the storage transaction was aborted. Try again.')
      database.close()
      reject(error)
    }
    transaction.onerror = () => {}
  })
}

async function replaceStoredVault(expectedEnvelope, nextEnvelope) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE_NAME, PASSKEY_STORE], 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    const request = store.get(RECORD_KEY)
    let conflict = false
    request.onsuccess = () => {
      const current = request.result
      if (!current || (current.revision || 0) !== (expectedEnvelope.revision || 0)
        || current.vaultId !== expectedEnvelope.vaultId
        || current.sync?.changeId !== expectedEnvelope.sync?.changeId) {
        conflict = true
        transaction.abort()
        return
      }
      if (current.vaultId !== nextEnvelope.vaultId) transaction.objectStore(PASSKEY_STORE).delete(RECORD_KEY)
      store.put(nextEnvelope, RECORD_KEY)
    }
    transaction.oncomplete = () => {
      database.close()
      resolve()
    }
    transaction.onabort = () => {
      database.close()
      reject(conflict
        ? new Error('This vault changed in another tab. Lock and unlock it before editing again.')
        : transaction.error || request.error || new Error('The vault storage transaction was aborted.'))
    }
    transaction.onerror = () => {}
  })
}

export async function readStoredVault() {
  return transact('readonly', (store) => store.get(RECORD_KEY))
}

export async function hasStoredVault() {
  return Boolean(await readStoredVault())
}

export async function createVault(password, payload, options) {
  if (await readStoredVault()) throw new Error('An encrypted vault already exists in this browser.')
  const created = await createVaultEnvelope(password, payload, options)
  await transact('readwrite', (store) => store.add(created.envelope, RECORD_KEY))
  return created
}

export async function unlockVaultEnvelope(password, envelope) {
  if (envelope?.format === LEGACY_FORMAT) return migrateLegacyVaultEnvelope(password, envelope)
  return openCurrentVaultEnvelope(password, envelope)
}

export async function unlockVault(password) {
  const stored = await readStoredVault()
  const opened = await unlockVaultEnvelope(password, stored)
  if (opened.migrated) await replaceStoredVault(stored, opened.envelope)
  return opened
}

function readPasskey() {
  return transact('readonly', (store) => store.get(RECORD_KEY), [PASSKEY_STORE])
}

export async function hasVaultPasskey() {
  const [record, vault] = await Promise.all([readPasskey(), readStoredVault()])
  return Boolean(record && record.vaultId === vault?.vaultId)
}

async function updateStoredPasskey(expected, record) {
  return transact('readwrite', (store, transaction) => {
    const lookup = store.get(RECORD_KEY)
    lookup.addEventListener('success', () => {
      if (lookup.result?.vaultId !== expected.vaultId || lookup.result.sync?.changeId !== expected.sync?.changeId) {
        transaction.abort()
        return
      }
      const passkeys = transaction.objectStore(PASSKEY_STORE)
      if (record) passkeys.put(record, RECORD_KEY)
      else passkeys.delete(RECORD_KEY)
    })
    return lookup
  }, [STORE_NAME, PASSKEY_STORE])
}

export async function enableVaultPasskey(password, envelope, signal) {
  const record = await createPasskeyWrap(envelope, password, () => createVaultPasskey(signal))
  signal?.throwIfAborted()
  await updateStoredPasskey(envelope, { ...record, id: crypto.randomUUID() })
}

export async function removeVaultPasskey(envelope) {
  await updateStoredPasskey(envelope)
}

export async function unlockVaultWithPasskey() {
  const record = await readPasskey()
  if (!record) throw new Error('Set up a passkey for this browser first.')
  const key = await getPasskeyWrappingKey(record)
  const [current, vault] = await Promise.all([readPasskey(), readStoredVault()])
  if (current?.id !== record.id || vault?.vaultId !== record.vaultId) {
    throw new Error('The passkey or vault changed. Unlock with your master password.')
  }
  return openVaultWithPasskey(vault, record, key)
}

export async function persistVault(dataKey, envelope, payload) {
  const nextEnvelope = await persistVaultEnvelope(dataKey, envelope, payload)
  await replaceStoredVault(envelope, nextEnvelope)
  return nextEnvelope
}

export async function openVaultEnvelope(dataKey, envelope) {
  if (!dataKey || envelope?.format !== CURRENT_FORMAT) throw new Error('Unsupported or missing vault.')
  try {
    return await openVaultWithDataKey(dataKey, envelope)
  } catch {
    throw new Error('The linked device sent a vault that could not be authenticated.')
  }
}

export async function changeMasterPassword(oldPassword, newPassword, envelope = null) {
  const stored = envelope || await readStoredVault()
  const changed = await changeMasterPasswordEnvelope(stored, oldPassword, newPassword)
  await replaceStoredVault(stored, changed.envelope)
  return changed
}

export async function recoverVault(recoveryKey, newPassword, envelope = null) {
  const stored = envelope || await readStoredVault()
  const recovered = await recoverAndRewrapVaultEnvelope(stored, recoveryKey, newPassword)
  await replaceStoredVault(stored, recovered.envelope)
  return recovered
}

export async function renewRecoveryKey(password, envelope) {
  const renewed = await renewRecoveryKeyEnvelope(envelope, password)
  await replaceStoredVault(envelope, renewed.envelope)
  return renewed
}

export async function installTransferredVault(envelope) {
  if (![CURRENT_FORMAT, LEGACY_FORMAT].includes(envelope?.format)) throw new Error('Unsupported or missing vault.')
  await transact('readwrite', (store) => store.add(envelope, RECORD_KEY))
}

export async function applyTransferredVault(currentEnvelope, envelope) {
  if (envelope?.format !== CURRENT_FORMAT) throw new Error('Unsupported or missing vault.')
  await replaceStoredVault(currentEnvelope, envelope)
}

export async function restoreVaultArchive(envelope, { replace = false } = {}) {
  if (![CURRENT_FORMAT, LEGACY_FORMAT].includes(envelope?.format)) throw new Error('Unsupported or missing vault.')
  const current = await readStoredVault()
  if (current && !replace) throw new Error('A local vault already exists. Confirm replacement before restoring.')
  if (current) await replaceStoredVault(current, envelope)
  else await transact('readwrite', (store) => store.add(envelope, RECORD_KEY))
  return envelope
}

export async function deleteStoredVault() {
  return transact('readwrite', (store, transaction) => {
    transaction.objectStore(PASSKEY_STORE).delete(RECORD_KEY)
    return store.delete(RECORD_KEY)
  }, [STORE_NAME, PASSKEY_STORE])
}

export {
  benchmarkArgon2id,
  CURRENT_FORMAT as FORMAT,
  DEFAULT_ARGON2_PARAMS as ARGON2_PARAMS,
  LEGACY_PBKDF2_ITERATIONS as ITERATIONS,
}
