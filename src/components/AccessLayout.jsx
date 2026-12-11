import { KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react'
import './access.css'

export default function AccessLayout({ icon: Icon, title, description, art, home, headerAction, children }) {
  const ArtIcon = art.icon
  const brand = <><img src="/hush-app-icon.svg" alt="" /><span>hush<span>.</span></span></>

  return (
    <main className="access-page" aria-labelledby="access-title">
      <div className="access-content">
        <header className="access-header">
          {home ? <a className="access-brand" href={home} aria-label="Hush home">{brand}</a> : <span className="access-brand">{brand}</span>}
          {headerAction}
        </header>
        <section className="access-stage">
          <div className="access-intro">
            <span className="access-icon"><Icon size={22} aria-hidden="true" /></span>
            <h1 id="access-title">{title}</h1>
            <p>{description}</p>
          </div>
          {children}
        </section>
        <footer className="access-footer"><ShieldCheck size={17} aria-hidden="true" /> Vault encryption happens on this device.</footer>
      </div>
      <aside className="access-art">
        <div className="access-illustration" aria-hidden="true">
          <div className="access-illustration-card"><ArtIcon strokeWidth={1.35} /></div>
          <div className="access-decoration access-decoration-key"><span><KeyRound size={20} /></span><div><strong>Master password</strong><small>••••••••••••</small></div></div>
          <div className="access-decoration access-decoration-vault"><span><ShieldCheck size={20} /></span><div><strong>Private vault</strong><small>Local encryption</small></div></div>
        </div>
        <div className="access-art-copy"><h2>{art.title}</h2><p>{art.description}</p></div>
      </aside>
    </main>
  )
}

export function VaultPrivacyNote({ children }) {
  return <p className="access-note"><LockKeyhole size={17} aria-hidden="true" /> {children}</p>
}
