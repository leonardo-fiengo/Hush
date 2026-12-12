import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import googleAuth from '../api/google-auth.js'

test('Google OAuth uses a CSRF check, a bound callback, and a private web session', async (t) => {
  const origin = 'https://hush.example.test'
  const issuer = 'https://accounts.google.com'
  const tokenUrl = 'https://oauth2.googleapis.com/token'
  const clientId = 'example-client'
  const clientSecret = 'example-google-secret'
  const config = {
    AUTH_URL: origin,
    AUTH_SECRET: 'example-server-session-secret-for-test',
    AUTH_GOOGLE_ID: clientId,
    AUTH_GOOGLE_SECRET: clientSecret,
  }
  for (const [name, value] of Object.entries(config)) {
    const previous = process.env[name]
    delete process.env[name]
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }
  const request = (path, options) => googleAuth.fetch(new Request(origin + path, options))

  assert.equal((await request('/api/auth/session')).status, 503)
  Object.assign(process.env, config)
  assert.equal((await googleAuth.fetch(new Request('https://unexpected.example.test/api/auth/session'))).status, 404)
  assert.deepEqual(await (await request('/api/auth/session')).json(), null)

  const cookies = new Map()
  function readCookies(response) {
    for (const line of response.headers.getSetCookie()) {
      const [pair] = line.split(';')
      const delimiter = pair.indexOf('=')
      cookies.set(pair.slice(0, delimiter), pair.slice(delimiter + 1))
      assert.match(line, /; HttpOnly/i)
      assert.match(line, /; Secure/i)
    }
  }
  const cookieHeader = () => [...cookies].map(([key, value]) => key + '=' + value).join('; ')
  const csrf = await request('/api/google-auth?authPath=csrf')
  assert.equal(csrf.headers.get('Cache-Control'), 'no-store')
  readCookies(csrf)
  const { csrfToken } = await csrf.json()

  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const publicJwk = { ...publicKey.export({ format: 'jwk' }), kid: 'mock-key', alg: 'RS256', use: 'sig' }
  let googleRedirect
  let exchanges = 0
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const url = new URL(input)
    if (url.pathname === '/.well-known/openid-configuration') {
      assert.equal(url.origin, issuer)
      return Response.json({
        issuer,
        authorization_endpoint: issuer + '/o/oauth2/v2/auth',
        token_endpoint: tokenUrl,
        jwks_uri: 'https://www.googleapis.com/oauth2/v3/certs',
        userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
        id_token_signing_alg_values_supported: ['RS256'],
        response_types_supported: ['code'],
        subject_types_supported: ['public'],
        code_challenge_methods_supported: ['S256'],
      })
    }
    if (url.pathname === '/oauth2/v3/certs') return Response.json({ keys: [publicJwk] })
    if (url.href !== tokenUrl) throw new Error('Unexpected mocked Google request')
    exchanges += 1
    const form = new URLSearchParams(options.body)
    assert.equal(form.get('redirect_uri'), origin + '/api/auth/callback/google')
    assert.equal(form.get('code'), 'mock-google-code')
    assert.ok(form.get('code_verifier'))
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
    const now = Math.floor(Date.now() / 1000)
    const payload = {
      iss: issuer, sub: 'account-1', aud: clientId, iat: now, exp: now + 300,
      nonce: googleRedirect.searchParams.get('nonce'), email: 'member@example.test', email_verified: true,
    }
    const unsigned = encode({ alg: 'RS256', kid: 'mock-key' }) + '.' + encode(payload)
    const idToken = unsigned + '.' + sign('sha256', Buffer.from(unsigned), privateKey).toString('base64url')
    return Response.json({ access_token: 'mock-access-token', token_type: 'Bearer', id_token: idToken, expires_in: 300 })
  })

  const signIn = await request('/api/google-auth?authPath=signin%2Fgoogle', {
    method: 'POST',
    headers: { Cookie: cookieHeader(), 'X-Auth-Return-Redirect': '1' },
    body: new URLSearchParams({ csrfToken, callbackUrl: origin + '/vault/?setup=google' }),
  })
  readCookies(signIn)
  googleRedirect = new URL((await signIn.json()).url)
  assert.equal(googleRedirect.origin, issuer)
  assert.equal(googleRedirect.searchParams.get('scope'), 'openid email')
  assert.equal(googleRedirect.searchParams.get('code_challenge_method'), 'S256')
  assert.ok(googleRedirect.searchParams.get('state'))
  assert.ok(googleRedirect.searchParams.get('nonce'))

  const callback = await request('/api/google-auth?authPath=callback%2Fgoogle&' + new URLSearchParams({
    code: 'mock-google-code',
    state: googleRedirect.searchParams.get('state'),
  }), { headers: { Cookie: cookieHeader() } })
  assert.equal(callback.headers.get('Location'), origin + '/vault/?setup=google')
  assert.equal(exchanges, 1)
  readCookies(callback)
  const session = await request('/api/auth/session', { headers: { Cookie: cookieHeader() } })
  const identity = await session.json()
  assert.deepEqual(identity.user, { email: 'member@example.test' })
  assert.match(identity.accountId, /^[a-f0-9]{64}$/u)
  assert.equal(session.headers.get('Cache-Control'), 'no-store')
  readCookies(session)

  const signOut = await request('/api/auth/signout', {
    method: 'POST',
    headers: { Cookie: cookieHeader(), 'X-Auth-Return-Redirect': '1' },
    body: new URLSearchParams({ csrfToken, callbackUrl: origin + '/' }),
  })
  assert.equal((await signOut.json()).url, origin + '/')
  readCookies(signOut)
  const cleared = await request('/api/auth/session', { headers: { Cookie: cookieHeader() } })
  assert.deepEqual(await cleared.json(), null)
})
