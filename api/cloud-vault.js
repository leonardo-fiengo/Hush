import { neon } from '@neondatabase/serverless'
import { readGoogleIdentity } from './google-auth.js'

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/iu
const base64 = /^[A-Za-z0-9+/]+={0,2}$/u
const sizeLimit = 4_000_000
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
const json = (body, status = 200) => Response.json(body, { status, headers })

function exact(value, fields) {
  return value && typeof value === 'object' && Object.keys(value).length === fields.length
    && fields.every((field) => Object.hasOwn(value, field))
}

function bytes(value, minimum, maximum = minimum) {
  if (typeof value !== 'string' || value.length % 4 !== 0 || value.length < Math.ceil(minimum / 3) * 4
    || value.length > Math.ceil(maximum / 3) * 4 || !base64.test(value)) return false
  const length = Buffer.from(value, 'base64').length
  return length >= minimum && length <= maximum
}

function validCipher(value, length, maxLength, payload = false) {
  return exact(value, payload ? ['algorithm', 'schemaVersion', 'iv', 'ciphertext'] : ['algorithm', 'iv', 'ciphertext'])
    && value.algorithm === 'AES-256-GCM' && (!payload || value.schemaVersion === 2)
    && bytes(value.iv, 12) && bytes(value.ciphertext, length, maxLength)
}

function readArchive(serialized) {
  const data = JSON.parse(serialized)
  if (!exact(data, ['transferFormat', 'format', 'encryptionVersion', 'vaultId', 'revision', 'sync', 'kdf', 'wrappedKey', 'recovery', 'payload', 'integrity'])
    || data.transferFormat !== 'hush-device-envelope-v2' || data.format !== 'hush-vault-v2' || data.encryptionVersion !== 2
    || typeof data.vaultId !== 'string' || !uuid.test(data.vaultId) || !Number.isSafeInteger(data.revision) || data.revision < 1
    || !exact(data.sync, ['changeId', 'changedAt']) || typeof data.sync.changeId !== 'string' || !uuid.test(data.sync.changeId)
    || typeof data.sync.changedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(data.sync.changedAt)
    || !exact(data.kdf, ['name', 'version', 'memorySize', 'iterations', 'parallelism', 'hashLength', 'salt'])
    || data.kdf.name !== 'Argon2id' || data.kdf.version !== 19 || data.kdf.hashLength !== 32
    || ![['memorySize', 19456, 262144], ['iterations', 2, 10], ['parallelism', 1, 4]].every(([key, min, max]) =>
      Number.isInteger(data.kdf[key]) && data.kdf[key] >= min && data.kdf[key] <= max)
    || !bytes(data.kdf.salt, 16) || !validCipher(data.wrappedKey, 48, 48)
    || !validCipher(data.payload, 16, 3_000_000, true) || !validCipher(data.integrity, 16, 16)) {
    throw new Error('Unsupported or invalid encrypted vault.')
  }
  if (data.recovery !== null && (!exact(data.recovery, ['kdf', 'wrappedKey'])
    || !exact(data.recovery.kdf, ['name', 'hash', 'salt']) || data.recovery.kdf.name !== 'HKDF'
    || data.recovery.kdf.hash !== 'SHA-256' || !bytes(data.recovery.kdf.salt, 16) || !validCipher(data.recovery.wrappedKey, 48, 48))) {
    throw new Error('Invalid encrypted recovery information.')
  }
  return data
}

export async function handleCloudVault(request, identityFor = readGoogleIdentity, connect = neon) {
  if (!['GET', 'PUT'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405)
  try {
    const identity = await identityFor(request)
    const accountId = identity?.accountId
    if (!accountId) return json({ error: 'Sign in with Google again to use cloud sync.' }, 401)
    if (!process.env.DATABASE_URL) return json({ error: 'Cloud sync is unavailable.' }, 503)
    const sql = connect(process.env.DATABASE_URL)

    if (request.method === 'GET') {
      const [row] = await sql`SELECT archive FROM hush_cloud_vaults WHERE account_id = ${accountId}`
      return json({ accountId, email: identity.user?.email, archive: row?.archive ?? null })
    }

    if (request.headers.get('Origin') !== new URL(request.url).origin
      || request.headers.get('X-Hush-Account') !== accountId) return json({ error: 'The signed-in account changed. Refresh cloud sync.' }, 403)
    const expected = request.headers.get('If-Match')
    const create = request.headers.get('If-None-Match') === '*'
    if (create ? expected !== null : !(expected?.startsWith('"') && expected.endsWith('"') && uuid.test(expected.slice(1, -1)))) {
      return json({ error: 'A current cloud revision is required.' }, 428)
    }
    if (Number(request.headers.get('Content-Length')) > sizeLimit) return json({ error: 'This vault is too large to sync.' }, 413)
    const body = await request.text()
    if (Buffer.byteLength(body) > sizeLimit) return json({ error: 'This vault is too large to sync.' }, 413)
    let data
    try { data = readArchive(body) } catch { return json({ error: 'A valid encrypted Hush vault is required.' }, 400) }
    const archive = JSON.stringify(data)
    const rows = create
      ? await sql`INSERT INTO hush_cloud_vaults (account_id, vault_id, revision, change_id, archive)
          VALUES (${accountId}, ${data.vaultId}, ${data.revision}, ${data.sync.changeId}, ${archive})
          ON CONFLICT (account_id) DO NOTHING RETURNING change_id`
      : await sql`UPDATE hush_cloud_vaults SET revision = ${data.revision}, change_id = ${data.sync.changeId}, archive = ${archive}, updated_at = now()
          WHERE account_id = ${accountId} AND vault_id = ${data.vaultId} AND change_id = ${expected.slice(1, -1)}
            AND revision < ${data.revision} AND change_id <> ${data.sync.changeId} RETURNING change_id`

    if (!rows.length) return json({ error: 'The cloud vault changed. Sync again before saving.' }, 409)
    return json({ changeId: rows[0].change_id })
  } catch {
    return json({ error: 'Cloud sync is unavailable. Your local vault is still on this device.' }, 503)
  }
}

export default { fetch: (request) => handleCloudVault(request) }
