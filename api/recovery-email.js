import { createHash, timingSafeEqual } from 'node:crypto'

const digest = (value) => createHash('sha256').update(value).digest()

export async function POST(request) {
  const { RESEND_API_KEY, HUSH_RECOVERY_FROM, HUSH_RECOVERY_TO, HUSH_RECOVERY_SETUP_TOKEN } = process.env
  const reply = (status) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
  if (!RESEND_API_KEY || !HUSH_RECOVERY_FROM || !HUSH_RECOVERY_TO || (HUSH_RECOVERY_SETUP_TOKEN?.length ?? 0) < 32) return reply(503)
  const authorization = request.headers.get('authorization') || ''
  if (authorization.length > 256 || !timingSafeEqual(digest(authorization), digest('Bearer ' + HUSH_RECOVERY_SETUP_TOKEN))) return reply(401)

  const body = await request.json().catch(() => null)
  const code = body?.code
  if (typeof code !== 'string' || !/^HUSH-EMAIL-1\.[A-Za-z0-9_-]{80,220}$/.test(code)) return reply(400)

  try {
    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'hush-recovery/' + digest(code).toString('hex'),
      },
      body: JSON.stringify({
        from: HUSH_RECOVERY_FROM,
        to: [HUSH_RECOVERY_TO],
        subject: 'Your Hush emergency recovery code',
        text: [
          'Save this email in case you forget your Hush master password.',
          'On the browser or extension profile where you enabled email recovery, open Hush and select Recover by email. Paste the code below and choose a new master password.',
          code,
        ].join('\n\n'),
      }),
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    })
    return reply(sent.ok ? 202 : 502)
  } catch {
    return reply(502)
  }
}
