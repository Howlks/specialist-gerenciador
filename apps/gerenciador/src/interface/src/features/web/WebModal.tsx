import type { WebFile } from '../../../../shared/types'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { PlanItems } from '../plan/PlanItems'
import { useActions, useI18n } from '../../state/context'
import { webStepsClass } from './WebScreen'

/** Real name of the .zip in the folder (on a collision it gets the item in parentheses). */
export const nomeDoArquivo = (caminho: string) => caminho.split(/[\\/]/).pop() || caminho

/** After generating the .zip: where the file is and the steps to send it to Claude.ai. */
export function WebModal({ files }: { files: WebFile[] }) {
  const { t, tl, fmtSize } = useI18n()
  const a = useActions()
  const first = files[0]
  return (
    <Modal labelledBy="web-h" width={520} onClose={a.closeModal}>
      <ModalHeader id="web-h" title={t('web.dlgH')} sub={t('web.dlgSub', files.length)} />
      <ModalBody>
        <PlanItems items={files.map((f) => ({ key: f.file, icon: 'check', tone: 'ok', name: nomeDoArquivo(f.file), note: fmtSize(f.size) }))} />
        <ol className={webStepsClass}>
          {[2, 3].map((n) => (
            <li key={n}>{tl('web.step' + n)}</li>
          ))}
        </ol>
      </ModalBody>
      <ModalFooter>
        {first && (
          <Button icon="folder" onClick={() => a.open({ reveal: first.file })}>
            {t('web.show')}
          </Button>
        )}
        <ExternalLink href="https://claude.ai" className={linkButtonClass(undefined, false)}>
          <Icon name="ext" />
          {t('web.openClaude')}
        </ExternalLink>
        <Button variant="pri" onClick={a.closeModal}>
          {t('a.done')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
