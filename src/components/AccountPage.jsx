import { ArrowRight, LockKeyhole, LogIn, ShieldCheck, UserRoundPlus } from 'lucide-react'
import AccessLayout, { VaultPrivacyNote } from './AccessLayout.jsx'
import LandingGoogleAccount from './LandingGoogleAccount.jsx'

const registerArt = {
  icon: ShieldCheck,
  title: 'Set up your vault',
  description: 'After signing in, Hush generates a master password for you to save or replace before you create your vault.',
}

const loginArt = {
  icon: LockKeyhole,
  title: 'Your vault stays locked',
  description: 'Sign in with the same Google account on each device, then enter your master password to open your synced vault.',
}

export default function AccountPage({ register }) {
  return (
    <AccessLayout icon={register ? UserRoundPlus : LogIn}
      title={register ? 'Create your account' : 'Welcome back'}
      description={register ? 'Get started with your Google account.' : 'Log in to your Hush account.'}
      art={register ? registerArt : loginArt}
      home="/"
      headerAction={<div className="access-header-nav"><span>{register ? 'Already have an account?' : 'New to Hush?'}</span><a className="access-header-action" href={register ? '/login' : '/register'}>{register ? 'Log in' : 'Create account'}</a></div>}>
      <LandingGoogleAccount callbackPath={register ? '/vault/?setup=google' : '/vault/?sync=account'} />
      <div className="access-divider">or use Hush locally</div>
      <a className="access-primary" href="/vault/">{register ? 'Set up a local vault' : 'Open your vault'} <ArrowRight size={19} aria-hidden="true" /></a>
      <VaultPrivacyNote>Your master password unlocks your vault separately.</VaultPrivacyNote>
    </AccessLayout>
  )
}
