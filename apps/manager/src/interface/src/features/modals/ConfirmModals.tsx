import { PathText } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { AI_LABEL, nameOf, removeNote } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { agentLabel } from '../usage/AgentList'

/** Confirm before removing: says what happens to each item type. */
export function RemoveModal({ entryKey, mark }: { entryKey: string; mark?: string | undefined }) {
  const i18n = useI18n()
  const { t, tl } = i18n
  const a = useActions()
  const entries = useUi((s) => s.scan.entries)
  const byId = useUi((s) => s.byId)
  const os = useUi((s) => s.os)
  // The one the person asked about, never another that took its key.
  const e = entries.find((x) => x.key === entryKey && (!mark || x.mark === mark))
  if (!e) return null
  return (
    <Modal labelledBy="rm-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="rm-h" title={t('rm.title', nameOf(e, entries, byId, i18n))} sub={tl(removeNote(e, os), AI_LABEL[e.ai || 'claude']) + (e.file ? ' ' + e.file : '') + (e.alsoIn?.length ? ' ' + t('rm.alsoIn', e.alsoIn.map((ai) => AI_LABEL[ai]).join(', ')) : '')} />
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="solidDanger" onClick={() => void a.remove(e.key)}>
          {t('a.remove')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Confirm before moving an agent's file to the trash, with the file's path (usage.md R21). */
export function RemoveAgentModal({ name, id }: { name: string; id?: string }) {
  const { t } = useI18n()
  const a = useActions()
  const src = useUi((s) => s.agentSources[name])
  // id: the line the person clicked (the source or one of `also`); the agent trashes only its own find with that id.
  const path = !id || src?.id === id ? src?.path : src?.also?.find((o) => o.id === id)?.path
  if (!src || !path) return null
  return (
    <Modal labelledBy="rma-h" width={520} onClose={a.closeModal}>
      <ModalHeader id="rma-h" title={t('ua.rmTitle', agentLabel(name, src))} sub={t('ua.rmText')} />
      <ModalBody>
        <PathText>{path}</PathText>
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="solidDanger" icon="trash" onClick={() => void a.removeAgent(name, id)}>
          {t('a.remove')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Confirm before running `claude update` on this computer (claude-code-version.md R10). */
export function ClaudeUpdateModal() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Modal labelledBy="ccu-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="ccu-h" title={t('cc.confirmTitle')} sub={t('cc.confirmText')} />
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" onClick={() => void a.claudeUpdate()}>
          {t('cc.confirmGo')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Windows, after a permission error: confirm before the administrator prompt and the PowerShell window (R12). */
export function ClaudeUpdateAdminModal() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Modal labelledBy="cca-h" width={520} onClose={a.closeModal}>
      <ModalHeader id="cca-h" title={t('cc.adminTitle')} sub={t('cc.adminText')} />
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="pri" onClick={() => void a.claudeUpdateAdmin()}>
          {t('cc.adminGo')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Confirm before deleting the Specialist Agent file on Google Drive. */
export function EraseModal() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Modal labelledBy="erase-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="erase-h" title={t('acc.eraseTitle')} sub={t('acc.eraseText')} />
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="solidDanger" icon="trash" onClick={() => void a.erase()}>
          {t('acc.eraseGo')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
