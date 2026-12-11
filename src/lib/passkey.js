function randomBytes(length = 32) {
  return crypto.getRandomValues(new Uint8Array(length))
}

export function canUseVaultPasskey() {
  return globalThis.isSecureContext && Boolean(globalThis.PublicKeyCredential)
    && Boolean(globalThis.navigator?.credentials?.create && globalThis.navigator.credentials.get)
}

async function importWrappingKey(result) {
  if (!result || result.byteLength !== 32) {
    throw new Error('This passkey does not support vault encryption. Try another passkey provider.')
  }
  const bytes = new Uint8Array(result)
  try {
    return await crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt'])
  } finally {
    bytes.fill(0)
  }
}

export async function getPasskeyWrappingKey({ credentialId, salt }, signal) {
  const assertion = await navigator.credentials.get({
    signal,
    publicKey: {
      challenge: randomBytes(),
      allowCredentials: [{ id: credentialId, type: 'public-key' }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } },
    },
  })
  const expectedId = new Uint8Array(credentialId)
  const actualId = new Uint8Array(assertion?.rawId)
  if (!assertion || actualId.length !== expectedId.length || !actualId.every((byte, index) => byte === expectedId[index])) {
    throw new Error('The saved vault passkey was unavailable.')
  }
  return importWrappingKey(assertion.getClientExtensionResults()?.prf?.results?.first)
}

export async function createVaultPasskey(signal) {
  const salt = randomBytes()
  const credential = await navigator.credentials.create({
    signal,
    publicKey: {
      rp: { name: 'Hush' },
      user: { id: randomBytes(), name: 'Hush local vault', displayName: 'Hush local vault' },
      challenge: randomBytes(),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      attestation: 'none',
      timeout: 60_000,
      extensions: { prf: { eval: { first: salt } } },
    },
  })
  const prf = credential?.getClientExtensionResults()?.prf
  if (!prf?.enabled) throw new Error('This passkey does not support vault encryption. Try another passkey provider.')

  const record = { credentialId: credential.rawId, salt }
  const key = prf.results?.first ? await importWrappingKey(prf.results.first) : await getPasskeyWrappingKey(record, signal)
  return { ...record, key }
}
