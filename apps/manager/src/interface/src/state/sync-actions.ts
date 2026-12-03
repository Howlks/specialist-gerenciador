// Google account and app update: the window only requests; the main process does it.
import type { SaApi } from '../../../shared/api'
import type { AccountState } from '../../../shared/types'
import { translator } from '../i18n'
import type { Store } from './store'

export function createSyncActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  const setAccount = (account: AccountState) => set({ account })
  // Without the window key the call comes back empty (403): the account state stays as it is.
  const run = (p: Promise<AccountState | null>) => p.then((a) => (a ? setAccount(a) : undefined), () => undefined)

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
    /** "Desconectar as outras janelas": only this window keeps its key. Without the key (403) nothing changes and the banner shows. */
    async disconnectOthers() {
      const left = await api.revokeWindows().catch(() => undefined)
      if (left === undefined) toast(translator(get().lang).t('err.action'))
      else if (left !== null) toast(translator(get().lang).t('set.windowsOut'))
    },
  }
}
