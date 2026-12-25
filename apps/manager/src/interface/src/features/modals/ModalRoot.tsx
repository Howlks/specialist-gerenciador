import { useUi } from '../../state/context'
import { PlanModal } from '../plan/PlanModal'
import { WebModal } from '../web/WebModal'
import { RollbackModal } from '../versions/Versions'
import { SecurityReportModal } from '../installed/SecurityReport'
import { SettingModal } from '../installed/HooksPanel'
import { TipModal } from '../tips/TipModal'
import { ProfileDeleteModal, ProfileModal } from '../profiles/ProfileModal'
import { UnifyModal } from '../rules/RulesScreen'
import { RuleModal } from '../rules/RuleModal'
import { RestoreModal } from '../account/LibraryBackup'
import { GitModal } from '../settings/GitBackup'
import { AnalyzeModal } from '../analysis/Analysis'
import { BulkModal } from './BulkModal'
import { ClaudeUpdateAdminModal, ClaudeUpdateModal, EraseModal, RemoveAgentModal, RemoveModal } from './ConfirmModals'

/** The confirmation window open now, if any. */
export function ModalRoot() {
  const modal = useUi((s) => s.modal)
  if (!modal) return null
  if (modal.type === 'plan') return <PlanModal plan={modal.plan} from={modal.from} ai={modal.ai} limits={modal.limits} busy={modal.busy} />
  if (modal.type === 'web') return <WebModal files={modal.files} folder={modal.folder} copied={modal.copied} />
  if (modal.type === 'remove') return <RemoveModal entryKey={modal.key} mark={modal.mark} />
  if (modal.type === 'tip') return <TipModal tip={modal.tip} />
  if (modal.type === 'rollback') return <RollbackModal entryKey={modal.key} />
  if (modal.type === 'bulk') return <BulkModal action={modal.action} ids={modal.ids} from={modal.from} />
  if (modal.type === 'removeAgent') return <RemoveAgentModal name={modal.name} id={modal.id} />
  if (modal.type === 'claudeUpdate') return <ClaudeUpdateModal />
  if (modal.type === 'claudeUpdateAdmin') return <ClaudeUpdateAdminModal />
  if (modal.type === 'securityReport') return <SecurityReportModal report={modal.report} failed={modal.failed} saving={modal.saving} />
  if (modal.type === 'profile') return <ProfileModal request={modal.target} change={modal.change} failed={modal.failed} busy={modal.busy} />
  if (modal.type === 'profileDelete') return <ProfileDeleteModal id={modal.id} error={modal.error} />
  if (modal.type === 'unify') return <UnifyModal file={modal.file} text={modal.text} busy={modal.busy} error={modal.error} />
  if (modal.type === 'rule') return <RuleModal task={modal.task} />
  if (modal.type === 'restore') return <RestoreModal />
  if (modal.type === 'git') return <GitModal />
  if (modal.type === 'analyze') return <AnalyzeModal />
  if (modal.type === 'settingOff') return <SettingModal entry={modal.entry} on={false} />
  if (modal.type === 'settingOn') return <SettingModal entry={modal.entry} on />
  return <EraseModal />
}
