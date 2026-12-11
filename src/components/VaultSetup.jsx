import { useState } from 'react'
import { AlertTriangle, ArrowRight, KeyRound, Link2, LockKeyhole, ShieldCheck } from 'lucide-react'
import AccessLayout, { VaultPrivacyNote } from './AccessLayout.jsx'
import { masterPasswordHealth } from '../lib/passwordRisk.js'

const art = {
  icon: ShieldCheck,
  title: 'One private vault',
  description: 'Keep passwords, API keys, access codes, and private values together on this device.',
}

export default function VaultSetup({ onExplore, onCreate, onLink, busy, sampleCount, home }) {
  const [keepSamples, setKeepSamples] = useState(true)
  const [issue, setIssue] = useState(null)
  const [health, setHealth] = useState(null)
  const canEncrypt = window.isSecureContext && Boolean(globalThis.crypto?.subtle)

  async function submit(event) {
    event.preventDefault()
    if (busy || !canEncrypt) return
    const fields = event.currentTarget.elements
    const passwordInput = fields.namedItem('new-master-password')
    const confirmationInput = fields.namedItem('confirm-master-password')
    const password = passwordInput.value
    const result = masterPasswordHealth(password)
    if (!result.acceptable) {
      setIssue({ field: 'password', message: password.length >= 14
        ? 'This password is too predictable. Try four or more unrelated words.'
        : 'Enter a master password with at least 14 characters.' })
      passwordInput.focus()
      return
    }
    if (password !== confirmationInput.value) {
      setIssue({ field: 'confirmation', message: 'Enter the same master password in both fields.' })
      confirmationInput.focus()
      return
    }

    setIssue(null)
    try {
      await onCreate(password, keepSamples)
    } catch (error) {
      setIssue({ message: error.message || 'This browser could not create the encrypted vault.' })
    }
  }

  return (
    <AccessLayout icon={LockKeyhole} title="Set up your vault" description="Choose a master password to protect the secrets you save on this device." art={art} home={busy ? undefined : home}
      headerAction={<button className="access-header-action" type="button" onClick={onExplore} disabled={busy}>Explore sample</button>}>
      <form className="access-form" onSubmit={submit}>
        <label className="access-label" htmlFor="new-master-password">Master password</label>
        <div className="access-field"><KeyRound size={18} aria-hidden="true" /><input name="new-master-password" id="new-master-password" type="password" autoComplete="new-password" placeholder="Create a master password" readOnly={busy} required
          aria-describedby={issue?.field === 'password' ? 'password-guidance create-password-error' : 'password-guidance'} aria-invalid={issue?.field === 'password'} onChange={(event) => {
            setIssue(null)
            setHealth(event.target.value ? masterPasswordHealth(event.target.value) : null)
          }} /></div>
        <p className="access-hint" id="password-guidance">Use at least 14 characters. Four unrelated words work well.</p>
        {health && <div className="access-strength" aria-live="polite"><progress value={health.value} max="100" aria-label="Master password strength" /><span>{health.acceptable ? health.label : 'Use a less predictable passphrase'}</span></div>}
        <label className="access-label" htmlFor="confirm-master-password">Confirm master password</label>
        <div className="access-field"><KeyRound size={18} aria-hidden="true" /><input name="confirm-master-password" id="confirm-master-password" type="password" autoComplete="new-password" placeholder="Re-enter your master password" readOnly={busy} required
          aria-describedby={issue?.field === 'confirmation' ? 'create-password-error' : undefined} aria-invalid={issue?.field === 'confirmation'} onChange={() => setIssue(null)} /></div>
        {sampleCount > 0 && <label className="access-checkbox"><input type="checkbox" checked={keepSamples} disabled={busy} onChange={(event) => setKeepSamples(event.target.checked)} /> Keep {sampleCount} sample {sampleCount === 1 ? 'item' : 'items'}</label>}
        {!canEncrypt && <p className="access-error" role="status"><AlertTriangle size={16} /> Open Hush over HTTPS or use localhost to create a vault.</p>}
        {issue && <p className="access-error" id="create-password-error" role="alert"><AlertTriangle size={16} /> {issue.message}</p>}
        <button type="submit" className="access-primary" disabled={busy || !canEncrypt}>{busy ? 'Encrypting locally…' : 'Create encrypted vault'} <ArrowRight size={19} aria-hidden="true" /></button>
      </form>
      <div className="access-links"><button type="button" onClick={onLink} disabled={busy}><Link2 size={16} aria-hidden="true" /> Link another device</button></div>
      <VaultPrivacyNote>Hush gives you a recovery key to save offline.</VaultPrivacyNote>
    </AccessLayout>
  )
}
