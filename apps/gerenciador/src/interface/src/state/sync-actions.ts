// Conta Google e atualização do app: a janela só pede; quem faz é o processo principal.
import type { SaApi } from '../../../shared/api'
import type { AccountState } from '../../../shared/types'
import { translator } from '../i18n'
import type { Store } from './store'

export function createSyncActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  const setAccount = (account: AccountState) => set({ account })
  // Sem a chave da janela a chamada volta vazia (403): o estado da conta fica como está.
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
  }
}
