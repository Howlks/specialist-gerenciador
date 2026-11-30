// Conta Google de mentira na demonstração: entra, sincroniza e mostra itens escolhidos no site.
import type { SaCalls } from '../../../../shared/api'
import type { AccountState, Entry } from '../../../../shared/types'

const CHOSEN = ['context7', 'impeccable', 'comfyui']
const USER = { nome: 'Você', email: 'voce@exemplo.com' }

export function createDemoAccount(emit: (a: AccountState) => void, entries: () => Entry[], signedIn: boolean) {
  let dismissed = new Set<string>()
  let state: AccountState = { configured: true, user: signedIn ? USER : null, busy: null, lastSync: signedIn ? new Date(Date.now() - 4 * 60e3).toISOString() : null, error: null, chosen: [] }
  let loginTimer: ReturnType<typeof setTimeout> | null = null

  const chosen = () => {
    const have = new Set(entries().map((e) => e.itemId))
    return state.user ? CHOSEN.filter((id) => !have.has(id) && !dismissed.has(id)) : []
  }
  const set = (patch: Partial<AccountState>) => {
    state = { ...state, ...patch }
    state = { ...state, chosen: chosen() }
    emit(state)
    return state
  }
  set({})

  const calls: Pick<SaCalls, 'accountLogin' | 'accountCancel' | 'accountLogout' | 'accountSync' | 'accountFocus' | 'accountErase' | 'accountDismiss'> = {
    accountLogin: async () => {
      loginTimer = setTimeout(() => set({ busy: null, user: USER, lastSync: new Date().toISOString(), error: null }), 1200)
      return set({ busy: 'login', error: null })
    },
    accountCancel: async () => {
      if (loginTimer) clearTimeout(loginTimer)
      return set({ busy: null, error: 'cancelado' })
    },
    accountLogout: async () => set({ user: null, lastSync: null, error: null }),
    accountSync: async () => {
      setTimeout(() => set({ busy: null, lastSync: new Date().toISOString() }), 800)
      return set({ busy: 'sync' })
    },
    accountFocus: async () => state,
    accountErase: async () => {
      dismissed = new Set(CHOSEN)
      return set({ lastSync: new Date().toISOString() })
    },
    accountDismiss: async (id) => {
      dismissed.add(id)
      return set({})
    },
  }
  return { get: () => state, refresh: () => set({}), calls }
}
