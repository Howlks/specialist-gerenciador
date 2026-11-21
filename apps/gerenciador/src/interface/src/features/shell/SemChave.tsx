import { Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { useActions, useI18n, useUi } from '../../state/context'

/** Janela sem a chave (aberta por fora do atalho e do terminal): avisa e abre uma que pode confirmar. */
export function SemChave() {
  const { t } = useI18n()
  const a = useActions()
  const need = useUi((s) => s.needWindow)
  const saved = useUi((s) => s.needSaved)
  if (!need) return null
  return (
    <Banner
      tone="warn"
      icon="shield"
      alert
      action={
        <Button small variant="pri" onClick={() => void a.askNewWindow()}>
          {t('win.open')}
        </Button>
      }
    >
      {t(saved ? 'win.need' : 'win.needRedo')}
    </Banner>
  )
}
