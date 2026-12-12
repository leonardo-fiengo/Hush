import { Cloud, Download, RefreshCw } from 'lucide-react'

export default function CloudSyncCard({ encrypted, cloud }) {
  return (
    <section className="settings-card wide" id="cloud-sync">
      <div className="settings-card-title"><span><Cloud size={20} /></span><div><h2>Cloud sync</h2><p>Sign in with the same Google account on your phone or another computer. Your master password opens the encrypted vault there.</p></div></div>
      {cloud.state.email && <p className="cloud-sync-account">Google account <strong>{cloud.state.email}</strong></p>}
      <p className="cloud-sync-status" role="status">{cloud.state.message || 'Enable sync to save an encrypted copy to your account.'}</p>
      <div className="cloud-sync-actions">
        <a className="secondary-button" href="/login">{cloud.state.email ? 'Manage Google sign-in' : 'Sign in with Google'}</a>
        {encrypted && <button className="primary-button" type="button" disabled={cloud.state.busy} onClick={cloud.enabled ? cloud.sync : cloud.enable}><RefreshCw size={16} /> {cloud.enabled ? 'Sync now' : 'Enable cloud sync'}</button>}
        {cloud.linked && <button className="secondary-button" type="button" disabled={cloud.state.busy} onClick={cloud.disconnect}>Stop syncing this browser</button>}
        {cloud.state.remoteArchive && <button className="secondary-button" type="button" onClick={cloud.download}><Download size={16} /> Download cloud copy</button>}
      </div>
    </section>
  )
}
