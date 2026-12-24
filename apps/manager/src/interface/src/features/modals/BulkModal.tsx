import type { RequestOrigin } from '../../../../shared/types'
import { Spinner } from '../../components/Badges'
import { Button } from '../../components/Button'
import { Modal, ModalBody, ModalFooter, ModalHeader } from '../../components/Modal'
import { nameOf, removeNote } from '../../state/derived'
import { type BulkAction, entriesForRequest } from '../../state/request-actions'
import { useActions, useI18n, useUi } from '../../state/context'
import { CacheWarning } from '../profiles/CacheWarning'
import { PlanItems, type PlanLine } from '../plan/PlanItems'
import u from '../../styles/utils.module.css'

/** Remove or disable what the site requested: lists what changes on this computer and waits for the confirmation. */
export function BulkModal({ action, ids, from }: { action: BulkAction; ids: string[]; from: RequestOrigin }) {
  const i18n = useI18n()
  const { t, tl, tx } = i18n
  const a = useActions()
  const scan = useUi((s) => s.scan)
  const byId = useUi((s) => s.byId)
  const os = useUi((s) => s.os)
  const list =entriesForRequest(scan.entries, ids, action)
  const found = new Set(list.map((e) => e.itemId))
  const missing = ids.filter((id) => !found.has(id)).map((id) => tx(byId[id], 'name') || id)
  const lines: PlanLine[] = list.map((e) => ({
    key: e.key,
    icon: action === 'remove' ? 'trash' : action === 'update' ? 'up' : 'plug',
    tone: action === 'remove' ? 'no' : action === 'disable' ? 'slow' : 'ok',
    name: nameOf(e, scan.entries, byId, i18n),
    note: action === 'remove' ? tl(removeNote(e, os)) : undefined,
  }))
  const n = list.length || ids.length
  const title = action === 'remove' ? t('req.removeTitle', n) : action === 'disable' ? t('req.disableTitle', n) : action === 'enable' ? t('req.enableTitle', n) : t('req.updateTitle', n)
  const go = action === 'remove' ? t('req.removeN', list.length) : action === 'disable' ? t('req.disableN', list.length) : action === 'enable' ? t('req.enableN', list.length) : t('req.updateN', list.length)
  const scanning = !scan.scannedAt
  return (
    <Modal labelledBy="bulk-h" width={520} onClose={a.closeModal}>
      <ModalHeader id="bulk-h" title={title} sub={t(from === 'site' ? 'req.fromSite' : from === 'link' ? 'req.fromLink' : 'req.fromApp')} />
      <ModalBody>
        {scanning ? (
          <p>
            <Spinner /> {t('req.scanning')}
          </p>
        ) : list.length ? (
          <PlanItems items={lines} />
        ) : (
          <p>{t('req.none')}</p>
        )}
        {!scanning && list.length > 0 && missing.length > 0 && <p className={u.muted}>{t('req.notHere', missing.join(', '))}</p>}
        {(action === 'enable' || action === 'disable') && list.length > 0 && <CacheWarning ai="claude" kinds={list.map((e) => e.kind)} />}
        {action === 'disable' && list.length > 0 && <p className={u.muted}>{t('req.disableNote')}</p>}
      </ModalBody>
      <ModalFooter>
        <Button onClick={a.closeModal}>{t('a.cancel')}</Button>
        <Button
          variant={action === 'remove' ? 'solidDanger' : 'pri'}
          disabled={scanning || !list.length}
          onClick={() => void a.confirmBulk(t('toast.queued'))}
        >
          {go}
        </Button>
      </ModalFooter>
    </Modal>
  )
}
