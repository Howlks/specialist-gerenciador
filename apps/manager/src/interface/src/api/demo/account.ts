// Fake Google account in the demo: signs in, syncs and shows items chosen on the site.
import type { SaCalls } from '../../../../shared/api'
import type { AccountState, BackupCopy, Entry, RestoreResult } from '../../../../shared/types'

const CHOSEN = ['context7', 'impeccable', 'comfyui']
const USER = { name: 'Você', email: 'voce@exemplo.com' }

// Library backups in the demo Drive: one from this computer and one from another.
const COPIES: BackupCopy[] = [
  { id: 'c2', computer: 'Notebook', at: new Date(Date.now() - 26 * 3600e3).toISOString(), size: 48_300, here: false },
  { id: 'c1', computer: 'Este PC', at: new Date(Date.now() - 3 * 86400e3).toISOString(), size: 41_900, here: true },
]

const demoPlan = (id: string, done: boolean, different: boolean): RestoreResult => {
  const copy = COPIES.find((c) => c.id === id) ?? COPIES[0]!
  return {
    ok: true,
    done,
    different,
    copy,
    items: [
      { id: 'claude:skill:remotion-video', ai: 'claude', status: 'imported', fields: [] },
      { id: 'claude:mcp:github', ai: 'claude', status: 'imported', fields: ['env.GITHUB_TOKEN'] },
      { id: 'claude:skill:video-cuts', ai: 'claude', status: 'imported', fields: [] },
      { id: 'claude:skill:frontend-ui', ai: 'claude', status: 'exists', fields: [] },
      { id: 'claude:skill:review-notes', ai: 'claude', status: different ? 'imported' : 'different', fields: [] },
      { id: 'codex:skill:codex-data', ai: 'codex', status: 'aiMissing', fields: [] },
    ],
    risk: ['video-cuts'],
    connectors: [{ id: 'claude:mcp:github', ai: 'claude', runs: 'npx -y @modelcontextprotocol/server-github', fill: ['env.GITHUB_TOKEN'] }],
    mark: 'd'.repeat(64),
    profiles: 'kept',
    router: [],
  }
}

export function createDemoAccount(emit: (a: AccountState) => void, entries: () => Entry[], signedIn: boolean) {
  let dismissed = new Set<string>()
  let state: AccountState = { configured: true, user: signedIn ? USER : null, busy: null, lastSync: signedIn ? new Date(Date.now() - 4 * 60e3).toISOString() : null, error: null, chosen: [], ended: false }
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

  const calls: Pick<SaCalls, 'accountLogin' | 'accountCancel' | 'accountLogout' | 'accountSync' | 'accountFocus' | 'accountErase' | 'accountDismiss' | 'backupList' | 'backupNow' | 'backupPlan' | 'backupRestore'> = {
    accountLogin: async () => {
      loginTimer = setTimeout(() => set({ busy: null, user: USER, lastSync: new Date().toISOString(), error: null, ended: false }), 1200)
      return set({ busy: 'login', error: null })
    },
    accountCancel: async () => {
      if (loginTimer) clearTimeout(loginTimer)
      return set({ busy: null, error: 'canceled' })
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
    // The card only shows signed in: the demo answers as if it were.
    backupList: async () => ({ ok: true, copies: COPIES }),
    backupNow: async () => ({
      ok: true, copy: { ...COPIES[1]!, at: new Date().toISOString() }, items: 6, leftOut: [{ id: 'claude:skill:deploy-keys', ai: 'claude', reason: 'secretFile' }], stripped: [{ id: 'claude:mcp:github', ai: 'claude', fields: ['env.GITHUB_TOKEN'] }], profilesPrivate: 0, pruned: 0,
    }),
    backupPlan: async (id, different) => demoPlan(id, false, different),
    backupRestore: async (id, _mark, different) => demoPlan(id, true, different),
  }
  return { get: () => state, refresh: () => set({}), calls }
}
