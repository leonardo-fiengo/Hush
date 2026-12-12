import { deserializeEnvelope, serializeEnvelope } from './vaultTransfer.js'

const bindingKey = 'hush-cloud-vault'
const accountPattern = /^[a-f0-9]{64}$/u

export function readCloudBinding() {
  try {
    const binding = JSON.parse(localStorage.getItem(bindingKey))
    return accountPattern.test(binding?.accountId || '') && binding.vaultId ? binding : null
  } catch {
    return null
  }
}

export function saveCloudBinding(accountId, envelope, synced) {
  const binding = { accountId, vaultId: envelope.vaultId, changeId: synced ? envelope.sync.changeId : null }
  localStorage.setItem(bindingKey, JSON.stringify(binding))
  return binding
}

export function forgetCloudBinding() {
  localStorage.removeItem(bindingKey)
}

export async function fetchCloudVault() {
  const response = await fetch('/api/cloud-vault', { cache: 'no-store', signal: AbortSignal.timeout(6000) })
  if (response.status === 401) return null
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Cloud sync is unavailable. Try again when you’re online.')
  }
  const { accountId, email, archive } = await response.json()
  if (!accountPattern.test(accountId || '')) throw new Error('Sign in with Google again to use cloud sync.')
  return { accountId, email, envelope: archive ? deserializeEnvelope(archive) : null }
}

export async function uploadCloudVault(accountId, envelope, previous) {
  const response = await fetch('/api/cloud-vault', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'X-Hush-Account': accountId,
      ...(previous ? { 'If-Match': '"' + previous.sync.changeId + '"' } : { 'If-None-Match': '*' }),
    },
    body: serializeEnvelope(envelope),
    signal: AbortSignal.timeout(12_000),
  })
  if (response.status === 409) return false
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error || 'Could not save your encrypted vault to the cloud.')
  }
  const { changeId } = await response.json()
  if (changeId !== envelope.sync.changeId) throw new Error('The saved cloud revision could not be verified.')
  return true
}

export function cloudSyncAction(local, remote, baseChangeId) {
  if (!remote) return baseChangeId ? 'conflict' : 'upload'
  if (local.vaultId !== remote.vaultId) return 'conflict'
  const localId = local.sync.changeId
  const remoteId = remote.sync.changeId
  if (localId === remoteId && local.revision === remote.revision) return 'current'
  if (remoteId === baseChangeId && local.revision > remote.revision) return 'upload'
  if (localId === baseChangeId && remote.revision > local.revision) return 'download'
  return 'conflict'
}
