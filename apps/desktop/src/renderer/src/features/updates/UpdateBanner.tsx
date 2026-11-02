import type { AppUpdateState } from '../../../../shared/types'
import { Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'

/** Frase da situação da atualização do app (vazia quando não há nada a dizer). */
export function useUpdateLine() {
  const { t } = useI18n()
  return (u: AppUpdateState): string => {
    const v = u.version || ''
    if (u.status === 'ready') return t('upd.ready', v)
    if (u.status === 'available') return t('upd.available', v)
    if (u.status === 'downloading') return t('upd.downloading', v, u.percent)
    if (u.status === 'latest') return t('upd.latest')
    if (u.status === 'error') return t('upd.error')
    return ''
  }
}

/** Aviso de versão nova do app: "pronta, reiniciar" (Windows e Linux) ou "disponível, baixar" (Mac). */
export function UpdateBanner() {
  const { t } = useI18n()
  const a = useActions()
  const update = useUi((s) => s.update)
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
          <Button variant="pri" small onClick={() => void (update.manual ? a.updateInstall() : a.updateDownload())}>
            {t('upd.download')}
          </Button>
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
  return null
}
