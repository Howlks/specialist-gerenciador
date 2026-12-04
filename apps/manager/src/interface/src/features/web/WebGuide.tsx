// What the user does in Claude.ai after "Enviar": the steps for their system and the path to paste in the file window.
import { Button } from '../../components/Button'
import { PathText } from '../../components/Blocks'
import { useActions, useI18n, useUi } from '../../state/context'
import s from './Web.module.css'

/** Mac: Cmd+Shift+G opens "Go to folder" in the file window; Windows and Linux paste the path straight in. */
export function GuideSteps({ many }: { many?: boolean }) {
  const { t } = useI18n()
  const mac = useUi((st) => st.os) === 'mac'
  const steps = [t('web.g1'), many ? t(mac ? 'web.g2macMany' : 'web.g2winMany') : t(mac ? 'web.g2mac' : 'web.g2win'), t(many ? 'web.g3Many' : 'web.g3')]
  return (
    <ol className={s.steps}>
      {steps.map((x) => (
        <li key={x}>{x}</li>
      ))}
    </ol>
  )
}

/** The path to paste in the file window: copied already, or copied again with a click when the browser refused the first copy. */
export function PathToPaste({ path, copied, folder }: { path: string; copied: boolean; folder?: boolean }) {
  const { t } = useI18n()
  const a = useActions()
  return (
    <div className={s.path}>
      <small>{copied ? t(folder ? 'web.copiedFolder' : 'web.copied') : t('web.copyFail')}</small>
      <div>
        <PathText>{path}</PathText>
        <Button small icon="copy" onClick={() => void a.copy(path)}>
          {t('web.copyPath')}
        </Button>
      </div>
    </div>
  )
}
