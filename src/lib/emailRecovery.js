import { verifyRecoveryKey } from './vaultCryptoCore.js'

const CODE_PREFIX = 'HUSH-EMAIL-1.'
const encoder = new TextEncoder()
const decoder = new TextDecoder()

function deviceKeyRecord(vaultId, candidate) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hush-email-recovery', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('device-keys')
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      const transaction = database.transaction('device-keys', candidate ? 'readwrite' : 'readonly')
      const store = transaction.objectStore('device-keys')
      const get = store.get(vaultId)
      let key
      get.onsuccess = () => {
        key = get.result || candidate
        if (!get.result && candidate) store.add(candidate, vaultId)
      }
      transaction.oncomplete = () => {
        database.close()
        resolve(key)
      }
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  })
}

export async function makeEmailRecoveryCode(envelope, recoveryKey) {
  await verifyRecoveryKey(envelope, recoveryKey)
  const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const deviceKey = await deviceKeyRecord(envelope.vaultId, candidate)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const plaintext = encoder.encode(recoveryKey.trim())
  try {
    const encrypted = new Uint8Array(await crypto.subtle.encrypt({
      name: 'AES-GCM', iv, additionalData: encoder.encode(CODE_PREFIX + envelope.vaultId),
    }, deviceKey, plaintext))
    return CODE_PREFIX + btoa(String.fromCharCode(...iv, ...encrypted)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
  } finally {
    plaintext.fill(0)
  }
}

export async function openEmailRecoveryCode(envelope, code) {
  const normalized = code.replace(/\s/g, '')
  if (!envelope?.vaultId || !/^HUSH-EMAIL-1\.[A-Za-z0-9_-]{80,220}$/.test(normalized)) {
    throw new Error('Paste the complete recovery code from your Hush email.')
  }
  const deviceKey = await deviceKeyRecord(envelope.vaultId)
  if (!deviceKey) throw new Error('Open the browser or extension profile where you set up email recovery.')
  let plaintext
  try {
    const encoded = normalized.slice(CODE_PREFIX.length).replaceAll('-', '+').replaceAll('_', '/')
    const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0))
    plaintext = new Uint8Array(await crypto.subtle.decrypt({
      name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: encoder.encode(CODE_PREFIX + envelope.vaultId),
    }, deviceKey, bytes.subarray(12)))
    return decoder.decode(plaintext)
  } catch {
    throw new Error('This email recovery code could not be opened on this device.')
  } finally {
    plaintext?.fill(0)
  }
}

export async function sendEmailRecoveryCode(runtime, code, setupToken) {
  const path = '/api/recovery-email'
  const endpoint = runtime === 'extension' ? 'https://hush-password-manager.vercel.app' + path : path
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + setupToken },
    body: JSON.stringify({ code }),
    signal: AbortSignal.timeout(15_000),
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
  })
  if (response.status === 401) throw new Error('Check the email recovery setup token.')
  if ([404, 405, 503].includes(response.status)) throw new Error('Email recovery is unavailable until Resend is configured.')
  if (response.status !== 202) throw new Error('The recovery email could not be sent. Try again.')
}
