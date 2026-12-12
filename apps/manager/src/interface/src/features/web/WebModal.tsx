import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { CLAUDE_SKILLS_URL } from '../../lib/claude-web'
import { useActions, useI18n, useUi } from '../../state/context'
import type { WebSendFile } from '../../state/store'
import { GuideSteps, PathToPaste } from './WebGuide'
import { fileName } from './rows'
import s from './Web.module.css'

export { fileName }

/** "Enviar todas" (on-the-web.md R21): the files ready in the folder, the steps and one "Já enviei" per file. */
export function WebModal({ files, folder, copied }: { files: WebSendFile[]; folder: string; copied: boolean }) {
  const { t, fmtSize } = useI18n()
  const a = useActions()
  const web = useUi((st) => st.web)
  const sent = (f: WebSendFile) => web.find((w) => w.key === f.key)?.files.find((x) => x.name === f.name)?.state === 'sent'
  return (
    <Modal labelledBy="web-h" width={560} onClose={a.closeModal}>
      <ModalHeader id="web-h" title={t('web.dlgH')} sub={t('web.dlgSub', files.length)} />
      <ModalBody>
        <GuideSteps many />
        <PathToPaste path={folder} copied={copied} folder />
        <ul className={s.check} aria-label={t('web.dlgH')}>
          {files.map((f) => (
            <li key={f.key + '\n' + f.name}>
              <span>
                <b>{fileName(f.file)}</b>
                <small>{fmtSize(f.size)}</small>
              </span>
              {sent(f) ? (
                <span className={s.done}>
                  <Icon name="check" />
                  {t('web.sentOk')}
                </span>
              ) : (
                <Button small icon="check" aria-label={t('a.named', t('web.markSent'), fileName(f.file))} onClick={() => void a.webMarkSent(f.key, [f.name])}>
                  {t('web.markSent')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </ModalBody>
      <ModalFooter>
        <Button icon="folder" onClick={() => a.open({ path: folder })}>
          {t('web.showFolder')}
        </Button>
        <ExternalLink href={CLAUDE_SKILLS_URL} className={linkButtonClass(undefined, false)}>
          <Icon name="ext" />
          {t('web.openAgain')}
        </ExternalLink>
        <Button variant="pri" onClick={a.closeModal}>
          {t('a.done')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
