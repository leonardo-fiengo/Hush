import { useEffect, useRef, useState } from 'react'

async function authRequest(path, options) {
  const response = await fetch('/api/auth/' + path, { cache: 'no-store', ...options })
  if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
    throw new Error('Google sign-in is unavailable on this deployment.')
  }
  return response.json()
}

export default function LandingGoogleAccount({ callbackPath = '/' }) {
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(() => new URLSearchParams(location.search).has('error')
    ? 'Google sign-in did not finish. You can try again or open your local vault.'
    : '')
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    authRequest('session', { signal: controller.signal })
      .then((session) => setEmail(session?.accountId ? session.user?.email || '' : ''))
      .catch(() => {})
    return () => controller.abort()
  }, [])

  async function submit(signOut = false) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setNotice('')
    try {
      const { csrfToken } = await authRequest('csrf')
      if (!csrfToken) throw new Error('Could not start Google sign-in. Please try again.')
      const { url } = await authRequest(signOut ? 'signout' : 'signin/google', {
        method: 'POST',
        headers: { 'X-Auth-Return-Redirect': '1' },
        body: new URLSearchParams({ csrfToken, callbackUrl: location.origin + (signOut ? '/' : callbackPath) }),
      })
      const destination = new URL(url, location.origin)
      if (signOut && destination.origin === location.origin && !destination.search) {
        setEmail('')
        setNotice('Signed out of your Hush account.')
      } else if (!signOut && destination.origin === 'https://accounts.google.com') {
        location.assign(destination)
        return
      } else {
        throw new Error('Google sign-in could not be completed. Please try again.')
      }
    } catch (error) {
      setNotice(error.message)
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  return (
    <div className="landing-account">
      {email ? <div className="landing-account-session"><span>Signed in as <strong>{email}</strong></span><a href={callbackPath}>Continue to vault</a><button type="button" onClick={() => submit(true)} disabled={busy}>Sign out</button></div>
        : <button className="landing-google" type="button" onClick={() => submit()} disabled={busy}><img src="/google-g.png" width="18" height="18" alt="" />{busy ? 'Connecting…' : 'Continue with Google'}</button>}
      {notice && <p className="landing-notice" role="status">{notice}</p>}
    </div>
  )
}
