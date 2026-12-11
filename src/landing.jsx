import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronRight, Code2, Download,
  FileKey2, Fingerprint, Grip, KeyRound, LockKeyhole, Search, ShieldCheck,
} from 'lucide-react'
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import '@fontsource/manrope/latin-800.css'
import LandingGoogleAccount from './components/LandingGoogleAccount.jsx'
import AccountPage from './components/AccountPage.jsx'
import './landing.css'

const previewItems = [
  { name: 'Figma', meta: 'Design workspace', kind: 'Password', icon: KeyRound, color: 'violet' },
  { name: 'Weather API', meta: 'Sandbox', kind: 'API key', icon: Code2, color: 'blue' },
  { name: 'Garage keypad', meta: 'Home', kind: 'Code', icon: Grip, color: 'peach' },
  { name: 'Library membership', meta: 'Personal', kind: 'Private value', icon: Fingerprint, color: 'green' },
]

const steps = [
  { label: 'Find a secret', icon: Search, title: 'Find what you saved.', description: 'Search by name, account, website, or tag. Filter by type to bring logins, API keys, or access codes into view.', preview: 'Figma · Design workspace' },
  { label: 'Fill a login', icon: KeyRound, title: 'Sign in on a matching site.', description: 'The Hush extension offers saved logins on matching HTTPS pages. Your other secret types stay available in the vault.', preview: 'Figma · figma.com' },
  { label: 'Review risk', icon: ShieldCheck, title: 'Check the passwords you reuse.', description: 'Hush checks saved passwords for reuse and predictable patterns on your device.', preview: 'Password security · Reuse check' },
  { label: 'Import logins', icon: Download, title: 'Bring your saved logins with you.', description: 'Choose a CSV from your browser, review the columns and duplicates, and save the selected logins to your encrypted vault.', preview: 'Browser export · Import review' },
]

const questions = [
  ['Does signing in with Google open my vault?', 'Google verifies your identity. Your master password unlocks the vault on your device. Hush does not send vault secrets to Google or store them in Google Drive.'],
  ['Where are my secrets stored?', 'Your encrypted vault is saved in this browser or in the Hush extension. You can download an encrypted .hush backup or link another device directly.'],
  ['What can the browser extension see?', 'The extension detects login fields on HTTPS pages and finds matching logins. A website receives a credential when Hush fills it. The extension requests no browsing-history permission.'],
  ['What happens if I forget my master password?', 'Use your saved recovery key and the encrypted vault to choose a new password. If you set up email recovery in advance, the emailed code works in the browser or extension profile you enrolled.'],
]

function Logo({ small = false }) {
  return <span className={small ? 'landing-logo landing-logo-small' : 'landing-logo'}><img src="/hush-app-icon.svg" alt="" /><span>hush<span>.</span></span></span>
}

function VaultPreview() {
  const [selected, setSelected] = useState(0)
  const item = previewItems[selected]
  return (
    <section className="landing-preview" aria-label="Interactive sample vault">
      <header className="landing-preview-header"><Logo small /><span>Sample vault</span></header>
      <div className="landing-preview-content">
        <div className="landing-preview-list">
          <div className="landing-preview-label"><span>All secrets</span><span>{previewItems.length}</span></div>
          {previewItems.map(({ name, meta, icon: Icon, color }, index) => (
            <button type="button" className="landing-preview-row" aria-pressed={selected === index} key={name} onClick={() => setSelected(index)}>
              <span className={'landing-preview-avatar ' + color}><Icon size={16} aria-hidden="true" /></span>
              <span><strong>{name}</strong><small>{meta}</small></span><ChevronRight size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
        <div className="landing-preview-detail" role="status">
          <p className="landing-preview-kind"><LockKeyhole size={13} /> {item.kind}</p>
          <h2>{item.name}</h2>
          <p className="landing-preview-meta">{item.meta}</p>
          <div className="landing-preview-mask"><span>{item.kind}</span><b aria-label="Value hidden">••••••••••</b></div>
          <p className="landing-preview-note"><ShieldCheck size={14} /> Encrypted vault</p>
        </div>
      </div>
    </section>
  )
}

function Walkthrough() {
  const [index, setIndex] = useState(0)
  const step = steps[index]
  const Icon = step.icon
  const move = (offset) => setIndex((current) => (current + offset + steps.length) % steps.length)
  return (
    <section className="landing-section landing-wrap" id="walkthrough">
      <h2>From saved secret to signed in.</h2>
      <p className="landing-section-intro">See how the vault and browser extension work together.</p>
      <div className="landing-walk">
        <div className="landing-walk-controls" aria-label="Walkthrough steps">
          {steps.map(({ label, icon: StepIcon }, stepIndex) => (
            <button type="button" key={label} aria-pressed={index === stepIndex} onClick={() => setIndex(stepIndex)}><StepIcon size={18} /> {label}<ChevronRight size={16} /></button>
          ))}
        </div>
        <div className="landing-walk-stage">
          <div aria-live="polite">
            <div className="landing-walk-sample"><Icon size={19} /> {step.preview}<Check size={17} /></div>
            <h3>{step.title}</h3>
            <p>{step.description}</p>
          </div>
          <div className="landing-walk-footer">
            <span>{index + 1} of {steps.length}</span>
            <button type="button" onClick={() => move(-1)} aria-label="Previous step"><ArrowLeft size={17} /></button>
            <button type="button" onClick={() => move(1)} aria-label="Next step"><ArrowRight size={17} /></button>
          </div>
        </div>
      </div>
    </section>
  )
}

function Landing() {
  return (
    <div className="landing" id="top">
      <a className="landing-skip" href="#content">Skip to content</a>
      <header className="landing-top">
        <div className="landing-wrap landing-top-inner">
          <a href="/" aria-label="Hush home"><Logo /></a>
          <nav aria-label="Main navigation"><a href="#walkthrough">How it works</a><a href="#security">Security</a><a href="#faq">FAQ</a></nav>
          <div className="landing-top-actions"><a className="landing-login" href="/login">Log in</a><a className="landing-pill landing-ghost" href="/vault/">Open vault <ArrowUpRight size={15} /></a></div>
        </div>
      </header>
      <main id="content">
        <section className="landing-hero">
          <div className="landing-wrap landing-hero-inner">
            <div className="landing-hero-copy">
              <p className="landing-local"><ShieldCheck size={17} /> Local-first encryption</p>
              <h1>Your secrets.<br /><em>One private vault.</em></h1>
              <p className="landing-summary">Keep passwords, API keys, access codes, and private values in one encrypted vault that opens on your device.</p>
              <div className="landing-actions">
                <a className="landing-pill landing-primary" href="/register">Get started <ArrowRight size={17} /></a>
                <a className="landing-pill landing-ghost" href="#walkthrough">Try the demo <ArrowDown size={16} /></a>
              </div>
              <LandingGoogleAccount />
            </div>
            <VaultPreview />
          </div>
        </section>
        <Walkthrough />
        <section className="landing-security" id="security">
          <div className="landing-section landing-wrap">
            <h2>What stays on your device</h2>
            <p className="landing-section-intro">Hush encrypts the vault before saving it and decrypts it on your device when you unlock.</p>
            <div className="landing-card-grid">
              <article><KeyRound size={23} /><h3>Master password</h3><p>You enter it to unlock. Hush keeps it off the server.</p></article>
              <article><Fingerprint size={23} /><h3>Local key derivation</h3><p>Argon2id derives a key from your master password to open the vault.</p></article>
              <article><LockKeyhole size={23} /><h3>Authenticated encryption</h3><p>AES-256-GCM encrypts your secrets and checks their integrity.</p></article>
            </div>
          </div>
        </section>
        <section className="landing-section landing-wrap">
          <h2>If you lose access</h2>
          <div className="landing-card-grid landing-recovery">
            <article><Download size={23} /><h3>Restore an encrypted backup</h3><p>Download a .hush backup in Settings. Restore it using the master password it was saved with.</p></article>
            <article><FileKey2 size={23} /><h3>Use your recovery key</h3><p>Set a new master password using your saved recovery key and encrypted vault.</p></article>
          </div>
        </section>
        <section className="landing-section landing-faq landing-wrap" id="faq">
          <h2>Privacy questions</h2>
          {questions.map(([question, answer]) => <details key={question}><summary>{question}<ChevronRight size={19} /></summary><p>{answer}</p></details>)}
        </section>
      </main>
      <footer className="landing-footer"><div className="landing-wrap"><a href="/" aria-label="Hush home"><Logo small /></a><a href="#top">Back to top ↑</a></div></footer>
    </div>
  )
}

const query = new URLSearchParams(location.search)
const page = location.pathname.replace(/\/$/u, '')
if (!page && query.get('migrate') === '1' && /^[a-p]{32}$/u.test(query.get('extension') || '')) {
  location.replace('/vault/' + location.search)
} else {
  const accountPage = page === '/login' || page === '/register'
  if (accountPage) document.title = page === '/register' ? 'Create a Hush account' : 'Log in to Hush'
  createRoot(document.getElementById('root')).render(accountPage ? <AccountPage register={page === '/register'} /> : <Landing />)
}
