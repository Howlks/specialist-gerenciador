import { useUi } from '../../state/context'
import { PlanModal } from '../plan/PlanModal'
import { WebModal } from '../web/WebModal'
import { EraseModal, RemoveModal } from './ConfirmModals'

/** A janela de confirmação aberta agora, se houver. */
export function ModalRoot() {
  const modal = useUi((s) => s.modal)
  if (!modal) return null
  if (modal.type === 'plan') return <PlanModal plan={modal.plan} from={modal.from} />
  if (modal.type === 'web') return <WebModal files={modal.files} />
  if (modal.type === 'remove') return <RemoveModal entryKey={modal.key} />
  return <EraseModal />
}
