import { useState } from 'react'
import { AlertTriangle, ArrowRight, Check, Copy, Eye, EyeOff, FileKey2, Fingerprint, KeyRound, LockKeyhole, LogOut, Mail, Smartphone } from 'lucide-react'
import AccessLayout from './AccessLayout.jsx'
import { useDialogFocus } from './useDialogFocus.js'

const lockedArt = {
  icon: LockKeyhole,
  title: 'Your vault stays locked',
  description: 'Only your master password or recovery key can open the encrypted vault on this device.',
}

export function LockScreen({ onUnlock, onUnlockWithPasskey, onRecover, onLogout, busy, notice, home }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [visible, setVisible] = useState(false)
  async function submit(event) {
    event.preventDefault()
    if (!password || busy) return
    setError('')
    try {
      await onUnlock(password)
    } catch {
      setError('Couldn’t unlock this vault. Check your master password.')
    }
  }
  async function usePasskey() {
    setError('')
    try {
      await onUnlockWithPasskey()
    } catch (failure) {
      setError(failure.name === 'NotAllowedError'
        ? 'The passkey prompt was canceled or unavailable. You can use your master password.'
        : 'Couldn’t open this vault with its passkey. Use your master password.')
    }
  }
  return (
    <AccessLayout icon={LockKeyhole} title="Unlock your vault" description="Enter your master password to open your vault on this device." art={lockedArt} home={busy ? undefined : home}>
      <form className="access-form" onSubmit={submit}>
        {notice && <p className="access-note" role="status"><Smartphone size={16} /> {notice}</p>}
        <label className="access-label" htmlFor="unlock-password">Master password</label>
        <div className="access-field">
          <KeyRound size={18} aria-hidden="true" />
          <input id="unlock-password" autoFocus type={visible ? 'text' : 'password'} value={password} readOnly={busy} onChange={(event) => {
            setPassword(event.target.value)
            setError('')
          }} placeholder="Enter your master password" autoComplete="current-password" aria-describedby={error ? 'unlock-error' : undefined} aria-invalid={Boolean(error)} spellCheck={false} autoCapitalize="none" />
          <button type="button" className="access-field-action" aria-label="Show master password" aria-pressed={visible} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button>
        </div>
        {error && <p className="access-error" id="unlock-error" role="alert"><AlertTriangle size={16} /> {error}</p>}
        <button type="submit" className="access-primary" disabled={!password || busy}>{busy ? 'Unlocking…' : 'Unlock vault'} <ArrowRight size={19} aria-hidden="true" /></button>
      </form>
      {onUnlockWithPasskey && <button className="access-passkey" type="button" disabled={busy} onClick={usePasskey}><Fingerprint size={18} aria-hidden="true" /> Unlock with a passkey</button>}
      <div className="access-links">
        <button type="button" disabled={busy} onClick={() => onRecover('email')}><Mail size={16} /> Recover by email</button>
        <button type="button" disabled={busy} onClick={() => onRecover('offline')}><FileKey2 size={16} /> Recover with saved key</button>
        <button type="button" disabled={busy} onClick={onLogout}><LogOut size={16} /> Use a different vault</button>
      </div>
    </AccessLayout>
  )
}

export function RecoveryKeyDialog({ recoveryKey, onCopy, onClose }) {
  const [confirmed, setConfirmed] = useState(false)
  const dialogRef = useDialogFocus(confirmed ? onClose : undefined)
  return (
    <div className="modal-backdrop">
      <section ref={dialogRef} className="confirm-dialog recovery-key-dialog modal-enter" role="dialog" aria-modal="true" aria-labelledby="recovery-key-title">
        <span className="safe-mark"><FileKey2 size={22} /></span>
        <h2 id="recovery-key-title">Save your recovery key</h2>
        <p>Hush shows this key once. Anyone with the key and your encrypted vault can recover your credentials.</p>
        <code className="recovery-key-value">{recoveryKey}</code>
        <button type="button" className="secondary-button" onClick={() => onCopy('Recovery key', recoveryKey)}><Copy size={16} /> Copy recovery key</button>
        <label className="keep-samples recovery-confirm">
          <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
          <span><Check size={13} /></span>
          <div><strong>I saved the key</strong><small>Keep it somewhere you can access if you forget your master password.</small></div>
        </label>
        <button type="button" className="primary-button full-button" disabled={!confirmed} onClick={onClose}>Continue to my vault <ArrowRight size={16} /></button>
      </section>
    </div>
  )
}

export function RenewRecoveryKeyDialog({ replacing, onClose, onConfirm, busy }) {
  const dialogRef = useDialogFocus(busy ? undefined : onClose)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const action = replacing ? 'Replace recovery key' : 'Create recovery key'

  async function submit(event) {
    event.preventDefault()
    if (!password || busy) return
    setError('')
    try {
      await onConfirm(password)
    } catch (failure) {
      setError(failure.message || 'Could not save a new recovery key.')
    }
  }

  return (
    <div className="modal-backdrop">
      <form ref={dialogRef} className="confirm-dialog credential-dialog modal-enter" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="renew-recovery-title">
        <span className="safe-mark"><FileKey2 size={22} /></span>
        <h2 id="renew-recovery-title">{action}</h2>
        <p>{replacing ? 'The previous key still works with older backups. Download a fresh backup after saving the new key.' : 'Save this key offline so you can recover your vault if you forget the master password.'}</p>
        <label className="input-field">
          <span>Current master password</span>
          <input autoFocus type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
        </label>
        {error && <p className="inline-error" role="alert"><AlertTriangle size={15} /> {error}</p>}
        <div className="confirm-actions">
          <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Cancel</button>
          <button type="submit" className="primary-button" disabled={!password || busy}>{busy ? 'Saving...' : action}</button>
        </div>
      </form>
    </div>
  )
}
