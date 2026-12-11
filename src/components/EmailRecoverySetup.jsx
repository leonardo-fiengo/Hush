import { useRef, useState } from 'react'
import { Mail } from 'lucide-react'
import { makeEmailRecoveryCode, sendEmailRecoveryCode } from '../lib/emailRecovery.js'
import { useDialogFocus } from './useDialogFocus.js'

export default function EmailRecoverySetup({ envelope, runtime, onClose }) {
  const [recoveryKey, setRecoveryKey] = useState('')
  const [setupToken, setSetupToken] = useState('')
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const attempt = useRef(null)
  const sending = state === 'sending'
  const sent = state === 'sent'
  const dialogRef = useDialogFocus(sending ? undefined : onClose)

  async function submit(event) {
    event.preventDefault()
    if (sending || sent) return
    setState('sending')
    setError('')
    try {
      attempt.current ??= await makeEmailRecoveryCode(envelope, recoveryKey)
      await sendEmailRecoveryCode(runtime, attempt.current, setupToken.trim())
      setRecoveryKey('')
      setSetupToken('')
      setState('sent')
    } catch (failure) {
      setError(failure.message)
      setState('idle')
    }
  }

  return (
    <div className="modal-backdrop">
      <form ref={dialogRef} className="confirm-dialog credential-dialog" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="email-setup-title">
        <span className="safe-mark"><Mail size={22} /></span>
        <h2 id="email-setup-title">Set up email recovery</h2>
        {sent ? <p role="status">Resend accepted your email. Check the configured inbox and keep the code for this browser or extension profile.</p> : <>
          <p>Hush emails an encrypted copy of your recovery key to the configured mailbox. The code works with this browser or extension profile.</p>
          <label className="input-field">
            <span>Saved recovery key</span>
            <textarea autoFocus rows="3" required autoComplete="off" spellCheck={false} readOnly={sending} value={recoveryKey} onChange={(event) => {
              attempt.current = null
              setRecoveryKey(event.target.value)
            }} />
          </label>
          <label className="input-field">
            <span>Email recovery setup token</span>
            <input type="password" autoComplete="off" required readOnly={sending} value={setupToken} onChange={(event) => setSetupToken(event.target.value)} />
          </label>
        </>}
        {error && <p className="inline-error" role="alert">{error}</p>}
        <div className="confirm-actions">
          <button type="button" className="secondary-button" disabled={sending} onClick={onClose}>{sent ? 'Done' : 'Cancel'}</button>
          {!sent && <button type="submit" className="primary-button" disabled={sending || !recoveryKey.trim() || !setupToken.trim()}>{sending ? 'Sending…' : 'Send recovery code'}</button>}
        </div>
      </form>
    </div>
  )
}
