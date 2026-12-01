import { Button } from '../../components/Button'
import { Modal, ModalFooter, ModalHeader } from '../../components/Modal'
import { nameOf, removeNote } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'

/** Confirmar antes de remover: diz o que acontece com cada tipo de item. */
export function RemoveModal({ entryKey }: { entryKey: string }) {
  const i18n = useI18n()
  const { t, tl } = i18n
  const a = useActions()
  const entries = useUi((s) => s.scan.entries)
  const byId = useUi((s) => s.byId)
  const os = useUi((s) => s.os)
  const e = entries.find((x) => x.key === entryKey)
  if (!e) return null
  return (
    <Modal labelledBy="rm-h" width={480} onClose={a.closeModal}>
      <ModalHeader id="rm-h" title={t('rm.title', nameOf(e, entries, byId, i18n))} sub={tl(removeNote(e, os))} />
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant="solidDanger" onClick={() => void a.remove(e.key)}>
          {t('a.remove')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

/** Confirmar antes de apagar o arquivo do Specialist Agent no Google Drive. */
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
