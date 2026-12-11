import { useState } from 'react'
import { AlertTriangle, ArrowRight, Check, Copy, FileKey2, LockKeyhole, LogOut, Mail, Shield, Smartphone } from 'lucide-react'
import { useDialogFocus } from './useDialogFocus.js'

export function LockScreen({ onUnlock, onRecover, onLogout, busy, notice }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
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
  return (
    <main className="lock-screen">
      <aside className="lock-art" aria-hidden="true"><img src="/hush-app-icon.svg" alt="" /><span>Encrypted on this device</span></aside>
      <div className="lock-brand"><span className="lock-seal"><img className="brand-mark-image" src="/hush-app-icon.svg" alt="Hush" /></span><strong>hush.</strong><small>PRIVATE VAULT</small></div>
      <form className="unlock-card" onSubmit={submit}>
        {notice && <p className="lock-notice"><Smartphone size={15} /> {notice}</p>}
        <p className="eyebrow"><span className="live-pip" /> Vault sealed</p>
        <h1>Unlock your vault.</h1>
        <div className="unlock-field"><label htmlFor="unlock-password">Master password</label><div className="unlock-input"><LockKeyhole size={18} /><input id="unlock-password" autoFocus type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" aria-describedby={error ? 'unlock-note unlock-error' : 'unlock-note'} aria-invalid={Boolean(error)} /><button type="submit" disabled={!password || busy} aria-label="Unlock vault"><ArrowRight size={19} /></button></div></div>
        {error && <p className="unlock-error" id="unlock-error" role="alert"><AlertTriangle size={15} /> {error}</p>}
        <p className="unlock-note" id="unlock-note"><Shield size={15} /> Decryption happens only in this browser.</p>
        <button type="button" className="lock-switch-vault" onClick={() => onRecover('email')}><Mail size={16} /> Recover by email</button>
        <button type="button" className="lock-switch-vault" onClick={() => onRecover('offline')}><FileKey2 size={16} /> Recover with saved key</button>
        <button type="button" className="lock-switch-vault" onClick={onLogout}><LogOut size={14} /> Use a different vault</button>
      </form>
      <div className="lock-footer"><span>ARGON2ID · AES-256-GCM</span></div>
    </main>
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
