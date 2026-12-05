// Google account and app update: the window only requests; the main process does it.
import type { SaApi } from '../../../shared/api'
import type { AccountState } from '../../../shared/types'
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
