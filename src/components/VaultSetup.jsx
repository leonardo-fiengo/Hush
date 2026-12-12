import { useEffect, useState } from 'react'
import { AlertTriangle, ArrowRight, Copy, KeyRound, Link2, LockKeyhole, ShieldCheck } from 'lucide-react'
import AccessLayout, { VaultPrivacyNote } from './AccessLayout.jsx'
import { masterPasswordHealth } from '../lib/passwordRisk.js'
import { generatePassword } from '../lib/passwordGenerator.js'

const art = {
  icon: ShieldCheck,
  title: 'One private vault',
  description: 'Keep passwords, API keys, access codes, and private values together on this device.',
}

export default function VaultSetup({ onExplore, onCreate, onCopy, onLink, busy, sampleCount, home, cloudAccount, googleRegistration }) {
  const [keepSamples, setKeepSamples] = useState(true)
  const [issue, setIssue] = useState(null)
  const [health, setHealth] = useState(null)
  const [suggestion, setSuggestion] = useState(null)
  const [savedSuggestion, setSavedSuggestion] = useState(false)
  const [useOwnPassword, setUseOwnPassword] = useState(false)
  const canEncrypt = window.isSecureContext && Boolean(globalThis.crypto?.subtle)
  const generated = useOwnPassword ? null : suggestion

  useEffect(() => {
    if (!googleRegistration || !canEncrypt) return undefined
    const controller = new AbortController()
    void fetch('/api/auth/session', { cache: 'no-store', signal: controller.signal }).then(async (response) => {
      if (!response.ok || !(await response.json())?.user?.email || controller.signal.aborted) return
      setSuggestion(generatePassword({ length: 32 }))
    }).catch(() => {})
    return () => controller.abort()
  }, [canEncrypt, googleRegistration])

  async function submit(event) {
    event.preventDefault()
    if (busy || !canEncrypt) return
    const fields = event.currentTarget.elements
    const passwordInput = fields.namedItem('new-master-password')
    const confirmationInput = fields.namedItem('confirm-master-password')
    const password = generated || passwordInput.value
    if (generated && !savedSuggestion) return
    const result = masterPasswordHealth(password)
    if (!result.acceptable) {
      setIssue({ field: 'password', message: password.length >= 14
        ? 'This password is too predictable. Try four or more unrelated words.'
        : 'Enter a master password with at least 14 characters.' })
      passwordInput?.focus()
      return
    }
    if (!generated && password !== confirmationInput.value) {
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
        {generated ? <>
          <label className="access-label" htmlFor="generated-master-password">Generated master password</label>
          <div className="access-field">
            <KeyRound size={18} aria-hidden="true" />
            <input id="generated-master-password" className="access-generated-password" value={generated} readOnly autoComplete="off" spellCheck={false} aria-describedby="generated-password-hint" />
            <button type="button" className="access-field-action" aria-label="Copy master password" disabled={busy} onClick={() => onCopy('Master password', generated)}><Copy size={17} /></button>
          </div>
          <p className="access-hint" id="generated-password-hint">Save this somewhere you can access outside Hush. You can change it later in Settings.</p>
          <label className="access-checkbox"><input type="checkbox" checked={savedSuggestion} disabled={busy} onChange={(event) => setSavedSuggestion(event.target.checked)} /> I saved my master password</label>
          <div className="access-links"><button type="button" disabled={busy} onClick={() => setUseOwnPassword(true)}>Use my own master password</button></div>
        </> : <>
        <label className="access-label" htmlFor="new-master-password">Master password</label>
        <div className="access-field"><KeyRound size={18} aria-hidden="true" /><input name="new-master-password" id="new-master-password" type="password" autoComplete="new-password" placeholder="Create a master password" readOnly={busy} required
          aria-describedby={issue?.field === 'password' ? 'password-guidance create-password-error' : 'password-guidance'} aria-invalid={issue?.field === 'password'} onChange={(event) => {
            setIssue(null)
            setUseOwnPassword(true)
            setHealth(event.target.value ? masterPasswordHealth(event.target.value) : null)
          }} /></div>
        <p className="access-hint" id="password-guidance">Use at least 14 characters. Four unrelated words work well.</p>
        {health && <div className="access-strength" aria-live="polite"><progress value={health.value} max="100" aria-label="Master password strength" /><span>{health.acceptable ? health.label : 'Use a less predictable passphrase'}</span></div>}
        <label className="access-label" htmlFor="confirm-master-password">Confirm master password</label>
        <div className="access-field"><KeyRound size={18} aria-hidden="true" /><input name="confirm-master-password" id="confirm-master-password" type="password" autoComplete="new-password" placeholder="Re-enter your master password" readOnly={busy} required
          aria-describedby={issue?.field === 'confirmation' ? 'create-password-error' : undefined} aria-invalid={issue?.field === 'confirmation'} onChange={() => setIssue(null)} /></div>
        </>}
        {sampleCount > 0 && <label className="access-checkbox"><input type="checkbox" checked={keepSamples} disabled={busy} onChange={(event) => setKeepSamples(event.target.checked)} /> Keep {sampleCount} sample {sampleCount === 1 ? 'item' : 'items'}</label>}
        {!canEncrypt && <p className="access-error" role="status"><AlertTriangle size={16} /> Open Hush over HTTPS or use localhost to create a vault.</p>}
        {issue && <p className="access-error" id="create-password-error" role="alert"><AlertTriangle size={16} /> {issue.message}</p>}
        <button type="submit" className="access-primary" disabled={busy || !canEncrypt || Boolean(generated && !savedSuggestion)}>{busy ? 'Encrypting locally…' : 'Create encrypted vault'} <ArrowRight size={19} aria-hidden="true" /></button>
      </form>
      {onLink && <div className="access-links"><button type="button" onClick={onLink} disabled={busy}><Link2 size={16} aria-hidden="true" /> Link another device</button></div>}
      {home && !cloudAccount && <div className="access-links"><a href="/login">Sign in to open a synced vault</a></div>}
      {cloudAccount && <VaultPrivacyNote>Hush saves an encrypted copy to your Google-linked Hush account.</VaultPrivacyNote>}
      <VaultPrivacyNote>Hush gives you a recovery key to save offline.</VaultPrivacyNote>
    </AccessLayout>
  )
}
