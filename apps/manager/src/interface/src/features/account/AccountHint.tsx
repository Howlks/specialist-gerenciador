import { Spinner } from '../../components/Badges'
import { Banner } from '../../components/Blocks'
import { Button, IconButton } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'

/**
 * The Google sign-in in reach on the Installed screen (google-account.md R20): one line while the account is configured
 * and nobody is signed in. Its button is the card's sign-in; closing it saves `accountHintClosed`.
 */
export function AccountHint() {
  const { t } = useI18n()
  const a = useActions()
  const account = useUi((s) => s.account)
  const closed = useUi((s) => !!s.settings.accountHintClosed)
  if (!account.configured || account.user || closed) return null
  const busy = account.busy === 'login'
  return (
    <Banner
      tone="info"
      icon="user"
      action={
        <>
          <Button variant="pri" small disabled={busy} onClick={() => void a.login()}>
            {busy ? <Spinner /> : null}
            {t('acc.signIn')}
          </Button>
          <IconButton icon="x" label={t('acc.hintClose')} onClick={() => void a.saveSettings({ accountHintClosed: true })} />
        </>
      }
    >
      {t('acc.hint')}
    </Banner>
  )
}
