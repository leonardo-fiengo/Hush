import { Auth } from '@auth/core'
import Google from '@auth/core/providers/google'
import { createHash } from 'node:crypto'

const paths = new Set(['csrf', 'session', 'signin/google', 'callback/google', 'signout'])

async function handle(request) {
  const requested = new URL(request.url)
  const basePath = '/api/auth'
  const path = requested.pathname.startsWith(basePath + '/')
    ? requested.pathname.slice(basePath.length + 1)
    : requested.searchParams.get('authPath')
  const noCache = { 'Cache-Control': 'no-store' }
  if (!paths.has(path)) return new Response(null, { status: 404, headers: noCache })

  const { AUTH_URL, AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET } = process.env
  if (!AUTH_URL || (AUTH_SECRET?.length ?? 0) < 32 || !AUTH_GOOGLE_ID || !AUTH_GOOGLE_SECRET) {
    return Response.json({ error: 'Google sign-in is unavailable.' }, { status: 503, headers: noCache })
  }

  const site = new URL(AUTH_URL)
  const localHttp = site.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(site.hostname)
  if (requested.origin !== site.origin || (site.protocol !== 'https:' && !localHttp)) {
    return new Response(null, { status: 404, headers: noCache })
  }

  const authUrl = new URL(basePath + '/' + path, site.origin)
  authUrl.search = requested.search
  authUrl.searchParams.delete('authPath')
  const authRequest = new Request(authUrl, request)
  const response = await Auth(authRequest, {
    basePath,
    secret: AUTH_SECRET,
    trustHost: true,
    useSecureCookies: !localHttp,
    providers: [Google({
      clientId: AUTH_GOOGLE_ID,
      clientSecret: AUTH_GOOGLE_SECRET,
      checks: ['pkce', 'state', 'nonce'],
      authorization: { params: { scope: 'openid email' } },
    })],
    pages: { signIn: '/', error: '/' },
    session: { strategy: 'jwt', maxAge: 8 * 60 * 60 },
    callbacks: {
      signIn: ({ profile }) => profile?.email_verified === true,
      jwt: ({ token, account }) => {
        if (account?.provider === 'google' && account.providerAccountId) {
          token.cloudAccountId = createHash('sha256').update('google:' + account.providerAccountId).digest('hex')
        }
        return token
      },
      session: ({ session, token }) => ({
        user: { email: session.user.email }, expires: session.expires, accountId: token.cloudAccountId,
      }),
      redirect: ({ url, baseUrl }) => {
        const path = ['/vault/', '/vault/?setup=google', '/vault/?sync=account'].find((allowed) => url === allowed || url === new URL(allowed, baseUrl).href)
        return new URL(path || '/', baseUrl).href
      },
    },
  })
  const headers = new Headers(response.headers)
  headers.set('Cache-Control', 'no-store')
  return new Response(response.body, { status: response.status, headers })
}

export async function readGoogleIdentity(request) {
  const response = await handle(new Request(new URL('/api/auth/session', request.url), {
    headers: { cookie: request.headers.get('cookie') || '' },
  }))
  return response.ok ? response.json() : null
}

export default { fetch: handle }
