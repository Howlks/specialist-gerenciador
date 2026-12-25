// The confirmation of a tip (manager/system-tips.md R14): the entry, the reason and what happens. Only the button acts.
import type { SystemTip } from '@specialist-agent/core/system-tips'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { cacheKind, removeNote } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import { CacheWarning } from '../profiles/CacheWarning'
import { useTipText } from './parts'

export function TipModal({ tip }: { tip: SystemTip }) {
  const { t, tl, fmtNum } = useI18n()
  const a = useActions()
  const os = useUi((s) => s.os)
  const e = useUi((s) => s.scan.entries.find((x) => x.key === tip.target))
  const { name, why } = useTipText()(tip)
  if (!e) return null
  const remove = tip.action === 'remove'
  return (
    <Modal labelledBy="tip-h" width={500} onClose={a.closeModal}>
      <ModalHeader id="tip-h" title={t(remove ? 'rm.title' : 'st.disableTitle', name)} sub={why} />
      <ModalBody>
        <p>
          {remove ? tl(removeNote(e, os)) : t('st.disableNote')} {tip.saves > 0 && t('st.savesEach', fmtNum(tip.saves))}
        </p>
        {!remove && <CacheWarning ai="claude" kinds={[cacheKind(e)]} savings={tip.saves} />}
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button variant={remove ? 'solidDanger' : 'pri'} onClick={() => void a.confirmTip()}>
          {t(remove ? 'a.remove' : 'st.disable')}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
