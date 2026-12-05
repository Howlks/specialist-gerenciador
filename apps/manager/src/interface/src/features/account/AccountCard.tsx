import { Spinner } from '../../components/Badges'
import { ActionsRow, Banner, Card } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Icon } from '../../components/Icon'
import { useActions, useI18n, useUi } from '../../state/context'
import { LibraryBackup } from './LibraryBackup'
import s from './Account.module.css'

function SignedOut() {
  const { t } = useI18n()
  const a = useActions()
  const busy = useUi((st) => st.account.busy)
  if (busy === 'login')
    return (
      <div className={s.wait}>
        <Spinner />
        <span>{t('acc.signingIn')}</span>
        <Button small onClick={() => void a.cancelLogin()}>
          {t('acc.cancel')}
        </Button>
      </div>
    )
  return (
    <ActionsRow>
      <Button variant="pri" icon="user" onClick={() => void a.login()}>
        {t('acc.signIn')}
      </Button>
    </ActionsRow>
  )
}

function SignedIn() {
  const { t, rel } = useI18n()
  const a = useActions()
  const account = useUi((st) => st.account)
  const user = account.user!
  const busy = account.busy
  return (
    <>
      <div className={s.who}>
        {user.picture ? <img className={s.avatar} src={user.picture} alt={t('acc.photo', user.name)} referrerPolicy="no-referrer" /> : <span className={s.avatar}><Icon name="user" /></span>}
        <div className={s.name}>
          <b>{user.name}</b>
          <small>{user.email}</small>
        </div>
        <span className={s.synced}>{account.lastSync ? t('acc.synced', rel(account.lastSync)) : t('acc.never')}</span>
      </div>
      <ActionsRow>
        <Button small disabled={!!busy} onClick={() => void a.syncNow()}>
          {busy === 'sync' ? <Spinner /> : null}
          {busy === 'sync' ? t('acc.syncing') : t('acc.syncNow')}
        </Button>
        <Button small disabled={!!busy} onClick={() => void a.logout()}>
          {t('acc.signOut')}
        </Button>
        <Button small variant="danger" icon="trash" disabled={!!busy} onClick={a.askErase}>
          {t('acc.erase')}
        </Button>
      </ActionsRow>
      <LibraryBackup />
    </>
  )
}

/** Google account: sign in, sync, sign out and delete the Drive data. Hidden when the build has no sign-in. */
export function AccountCard() {
  const { t, tl } = useI18n()
  const account = useUi((st) => st.account)
  if (!account.configured) return null
  return (
    <Card className={s.card}>
      <h2 className={s.title}>
        <Icon name="user" />
        {t('acc.title')}
      </h2>
      <p className={s.sub}>{t('acc.sub')}</p>
      {account.error && (
        <Banner tone="warn" icon="alert">
          {tl('acc.err.' + account.error)}
        </Banner>
      )}
      {account.user ? <SignedIn /> : <SignedOut />}
    </Card>
  )
}
