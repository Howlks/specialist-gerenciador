import type { AppUpdateState } from '../../../../shared/types'
import { Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { siteUrl } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'

/** Sentence for the state of the app update (empty when there is nothing to say). */
export function useUpdateLine() {
  const { t } = useI18n()
  return (u: AppUpdateState): string => {
    const v = u.version || ''
    if (u.status === 'ready') return u.failure === 'queue' ? t('upd.busy') : t('upd.ready', v)
    if (u.status === 'available') return t('upd.available', v)
    if (u.status === 'downloading') return t('upd.downloading', v, u.percent)
    if (u.status === 'latest') return u.failure === 'bad' ? t('upd.bad', v) : t('upd.latest')
    if (u.status === 'error') {
      if (u.failure === 'signature') return t('upd.badSignature', v)
      if (u.failure === 'signature-unchecked') return t('upd.signatureUnchecked', v)
      if (u.failure === 'no-answer') return t('upd.noAnswer')
      return u.failure === 'check' ? t('upd.errorCheck') : t('upd.error')
    }
    return ''
  }
}

/** New agent version warning: "pronta, reiniciar", "disponível, baixar" or a download that failed. Outside the install, "como atualizar". */
export function UpdateBanner() {
  const { t } = useI18n()
  const a = useActions()
  const update = useUi((s) => s.update)
  const catalog = useUi((s) => s.catalog)
  const line = useUpdateLine()(update)
  if (update.status === 'ready')
    return (
      <Banner
        tone="copper"
        icon="up"
        action={
          <Button variant="pri" small onClick={a.updateInstall}>
            {t('upd.restart')}
          </Button>
        }
      >
        {line}
      </Banner>
    )
  if (update.status === 'available')
    return (
      <Banner
        tone="copper"
        icon="up"
        action={
          update.manual ? (
            <Button variant="pri" small onClick={() => a.open({ url: siteUrl(catalog) + '/#instalar' })}>
              {t('upd.how')}
            </Button>
          ) : (
            <Button variant="pri" small onClick={() => void a.updateDownload()}>
              {t('upd.download')}
            </Button>
          )
        }
      >
        {line}
      </Banner>
    )
  if (update.status === 'downloading')
    return (
      <Banner tone="info" icon="info">
        {line}
      </Banner>
    )
  // A signature that does not match, or that could not be checked, is never silent: nothing was installed, and the user knows why.
  // The same for a download that got no answer; a check that got none names no version and stays in Settings.
  if (update.status === 'error' && (update.failure === 'signature' || update.failure === 'signature-unchecked' || (update.failure === 'no-answer' && update.version)))
    return (
      <Banner tone="warn" icon="alert">
        {line}
      </Banner>
    )
  return null
}
