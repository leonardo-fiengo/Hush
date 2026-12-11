import { useEffect, useRef, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import { useDialogFocus } from './useDialogFocus.js'

export default function PasskeySetup({ onClose, onEnable, busy }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const request = useRef(null)
  const dialogRef = useDialogFocus(busy ? undefined : onClose)

  useEffect(() => () => request.current?.abort(), [])

  async function submit(event) {
    event.preventDefault()
    if (busy || request.current || !password) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    try {
      await onEnable(password, controller.signal)
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure.name === 'NotAllowedError' ? 'Passkey setup was canceled or unavailable. You can try again.' : failure.message)
      }
    } finally {
      request.current = null
    }
  }

  return (
    <div className="modal-backdrop">
      <form className="confirm-dialog credential-dialog" ref={dialogRef} onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="passkey-title">
        <span className="safe-mark"><Fingerprint size={22} /></span>
        <h2 id="passkey-title">Set up passkey unlock</h2>
        <p>Confirm your master password, then follow your device’s passkey prompt. Your master password and recovery key still work.</p>
        <label className="input-field"><span>Current master password</span><input type="password" autoComplete="current-password" value={password} readOnly={busy} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="confirm-actions">
          <button type="button" className="secondary-button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="primary-button" disabled={busy || !password}>{busy ? 'Setting up…' : 'Create passkey'}</button>
        </div>
      </form>
    </div>
  )
}
