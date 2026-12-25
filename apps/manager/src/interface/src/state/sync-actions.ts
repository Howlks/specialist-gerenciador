// Google account and app update: the window only requests; the main process does it.
import type { SaApi } from '../../../shared/api'
import type { AccountState, BackupResult, RestoreResult } from '../../../shared/types'
import { translator } from '../i18n'
import { withNotify as requestIfEnabled } from '../lib/notify'
import type { Store } from './store'

export function createSyncActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  const setAccount = (account: AccountState) => set({ account })
  // Without the window key the call comes back empty (403): the account state stays as it is.
  const run = (p: Promise<AccountState | null>) => p.then((a) => (a ? setAccount(a) : undefined), () => undefined)
  /** Closes the confirmation and asks the agent for the job; the job itself arrives through the `job` event. */
  async function startClaudeUpdate(call: () => Promise<unknown>) {
    set({ modal: null })
    requestIfEnabled(get().settings.notify)
    await call().catch(() => toast(translator(get().lang).t('err.action')))
  }

  /** One step of the restore view (plan or restore): busy while it runs; the answer becomes the plan or the error. */
  async function restoreStep(call: () => Promise<RestoreResult | null>): Promise<RestoreResult | null> {
    const m = get().modal
    if (m?.type !== 'restore' || m.busy) return null
    set({ modal: { ...m, busy: true, error: undefined } })
    const r = await call().catch((): RestoreResult => ({ ok: false, error: 'network' }))
    const now = get().modal
    if (now?.type !== 'restore') return r
    // Without the window key the call comes back empty: the banner already says how to confirm.
    if (!r) set({ modal: { ...now, busy: false } })
    else if (r.ok) set({ modal: { type: 'restore', copies: now.copies, plan: r } })
    else set({ modal: { ...now, busy: false, error: r.error } })
    return r
  }

  return {
    login: () => run(api.accountLogin()),
    cancelLogin: () => run(api.accountCancel()),
    logout: () => run(api.accountLogout()),
    syncNow: () => run(api.accountSync()),
    askErase: () => set({ modal: { type: 'erase' } }),
    async erase() {
      set({ modal: null })
      const account = await api.accountErase()
      if (!account) return
      setAccount(account)
      if (!account.error) toast(translator(get().lang).t('acc.erased'))
    },
    dismissChosen: (itemId: string) => run(api.accountDismiss(itemId)),
    /** "Fazer cópia agora": the agent builds and sends the copy. Without the window key the call comes back empty (null). */
    backupNow: (): Promise<BackupResult | null> => api.backupNow().catch(() => ({ ok: false as const, error: 'network' as const })),
    /** "Restaurar uma cópia": opens the list and asks the agent for every copy in Drive (reading needs no key). */
    async openRestore() {
      set({ modal: { type: 'restore', copies: null } })
      const r = await api.backupList().catch(() => ({ ok: false as const, error: 'network' as const }))
      // Closed meanwhile: stays closed.
      if (get().modal?.type !== 'restore') return
      set({ modal: r.ok ? { type: 'restore', copies: r.copies } : { type: 'restore', copies: [], error: r.error } })
    },
    /** Picks a copy: the agent downloads it and shows what would come in, changing nothing. */
    restorePlan: (id: string) => restoreStep(() => api.backupPlan(id, false)),
    /** The plan of the same copy with the other version of what is here too (R14b). */
    async restoreDifferent() {
      const m = get().modal
      if (m?.type === 'restore' && m.plan && !m.plan.done) await restoreStep(() => api.backupPlan(m.plan!.copy.id, true))
    },
    /** Back from the plan to the list. */
    restoreBack() {
      const m = get().modal
      if (m?.type === 'restore') set({ modal: { type: 'restore', copies: m.copies } })
    },
    /**
     * "Restaurar" on the plan: the agent imports the same copy for real, never replacing anything here. The view then
     * shows the result (what went in, what failed and why, the connectors to fill in again) until the person closes it.
     */
    async restoreGo() {
      const m = get().modal
      if (m?.type !== 'restore' || !m.plan || m.plan.done) return
      await restoreStep(() => api.backupRestore(m.plan!.copy.id, m.plan!.mark, m.plan!.different))
    },
    updateCheck: () => api.updateCheck().then((update) => set({ update })),
    updateDownload: () => api.updateDownload().then((update) => set({ update })),
    updateInstall: () => void api.updateInstall(),
    // "Atualizar o Claude": only after the confirmation, as every change to the computer (claude-code-version.md R10, R12).
    askClaudeUpdate: () => set({ modal: { type: 'claudeUpdate' } }),
    askClaudeUpdateAdmin: () => set({ modal: { type: 'claudeUpdateAdmin' } }),
    claudeUpdate: () => startClaudeUpdate(() => api.claudeUpdate()),
    claudeUpdateAdmin: () => startClaudeUpdate(() => api.claudeUpdateAdmin()),
    /** "Verificar de novo": the agent reads the Claude Code version again. */
    claudeCheck: () =>
      api.claudeCheck().then(
        (scan) => {
          if (!scan) return
          // The same line as the `state` event, once: whichever arrives first shows it.
          const before = get().scan.claudeCode?.result
          const after = scan.claudeCode?.result
          if (after?.kind === 'updated' && after.version && after.at !== before?.at) toast(translator(get().lang).t('cc.updated', after.version))
          set((s) => ({ scan: { ...s.scan, claudeCode: scan.claudeCode ?? null } }))
        },
        () => toast(translator(get().lang).t('err.action')),
      ),
    /** "Desconectar as outras janelas": only this window keeps its key. Without the key (403) nothing changes and the banner shows. */
    async disconnectOthers() {
      const left = await api.revokeWindows().catch(() => undefined)
      if (left === undefined) toast(translator(get().lang).t('err.action'))
      else if (left !== null) toast(translator(get().lang).t('set.windowsOut'))
    },
  }
}
