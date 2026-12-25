// "Lixeira do app" in Settings: the size of what the app kept from removals and of the orphan .zip files of the web screen,
// and "Esvaziar", which deletes it for good only after a confirmation (files-on-disk.md R15).
import { useEffect, useState } from 'react'
import type { OwnTrashInfo } from '../../../../shared/types'
import { Button } from '../../components/Button'
import { Modal, ModalFooter, ModalHeader } from '../../components/Modal'
import { useActions, useApi, useI18n } from '../../state/context'
import { SettingRow } from './SettingRow'

export function OwnTrashRow() {
  const api = useApi()
  const a = useActions()
  const { t, fmtSize } = useI18n()
  const [info, setInfo] = useState<OwnTrashInfo | null>(null)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    api.trashInfo().then(
      (i) => live && setInfo(i),
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [api])

  // This box is not the store's modal, which the Esc of the app closes.
  useEffect(() => {
    if (!asking) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setAsking(false)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [asking])

  async function empty() {
    setAsking(false)
    setBusy(true)
    try {
      const left = await api.emptyTrash()
      // Without the window key the call comes back empty (403): nothing was deleted, and the banner says why.
      if (left) {
        setInfo(left)
        a.toast(t(left.items ? 'set.trashLeft' : 'set.trashDone'))
      }
    } catch {
      a.toast(t('err.action'))
    } finally {
      setBusy(false)
    }
  }

  const sub = !info ? t('set.trashSub') : info.items ? t('set.trashSize', fmtSize(info.bytes), info.items) : t('set.trashEmpty')
  return (
    <>
      <SettingRow title={t('set.trash')} sub={sub}>
        <Button small variant="danger" icon="trash" disabled={!info?.items || busy} onClick={() => setAsking(true)}>
          {busy ? t('set.trashBusy') : t('set.trashGo')}
        </Button>
      </SettingRow>
      {asking && info && (
        <Modal labelledBy="trash-h" width={480} onClose={() => setAsking(false)}>
          <ModalHeader id="trash-h" title={t('set.trashTitle')} sub={t('set.trashText', fmtSize(info.bytes))} />
          <ModalFooter>
            <Button onClick={() => setAsking(false)}>{t('a.cancel')}</Button>
            <Button variant="solidDanger" icon="trash" onClick={() => void empty()}>
              {t('set.trashGo')}
            </Button>
          </ModalFooter>
        </Modal>
      )}
    </>
  )
}
