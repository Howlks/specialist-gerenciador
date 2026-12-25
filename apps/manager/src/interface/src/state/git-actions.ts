// The backup in the person's own Git repository (manager/git-backup-screen.md): the plan, then the send or the pull of
// that same plan. The agent runs git; the window only shows and asks.
import type { SaApi } from '../../../shared/api'
import type { GitBackupFailure } from '../../../shared/types'
import { translator } from '../i18n'
import type { Store } from './store'

export function createGitActions(store: Store, api: SaApi) {
  const { get, set } = store
  /** The last step started: the answer of a view closed meanwhile is dropped. */
  let step = 0

  async function loadGitBackup() {
    try {
      set({ gitBackup: await api.gitBackup(), gitBackupError: false })
    } catch {
      set({ gitBackupError: true })
    }
  }

  async function run(mode: 'push' | 'pull', url: string | null, go: boolean, different = false) {
    const mine = ++step
    const before = get().modal
    const shown = go && before?.type === 'git' ? before.answer : undefined
    if (go && !(shown?.ok && shown.state === 'plan')) return
    set({ modal: { type: 'git', mode, url, busy: go ? 'go' : 'plan', ...(shown ? { answer: shown } : {}) } })
    const plan = shown?.ok && shown.state === 'plan' ? shown.plan : null
    const call = () => (mode === 'push' ? api.gitPush(url, plan && 'sent' in plan ? plan.sent : null) : api.gitPull(url, plan && 'mark' in plan ? plan.mark : null, plan && 'mark' in plan ? plan.different : different))
    const answer = await call().catch((): GitBackupFailure => ({ ok: false, error: 'git', detail: translator(get().lang).t('err.action') }))
    // What was sent or brought shows in the section even with the view closed.
    void loadGitBackup()
    if (mine !== step || get().modal?.type !== 'git') return
    // Without the window key the call comes back empty: the banner already says how to confirm.
    set({ modal: answer ? { type: 'git', mode, url, answer } : null })
  }

  return {
    loadGitBackup,
    /** Asks for the plan. \`url\` null: the repository kept. */
    gitPlan: (mode: 'push' | 'pull', url: string | null) => run(mode, url, false),
    /** The plan of the same pull with the other version of what is here too: it shows what comes before anything does. */
    async gitDifferent() {
      const m = get().modal
      if (m?.type === 'git' && m.mode === 'pull' && !m.busy) await run('pull', m.url, false, true)
    },
    /** The confirmation: only the plan on screen goes. */
    async gitGo() {
      const m = get().modal
      if (m?.type === 'git' && !m.busy) await run(m.mode, m.url, true)
    },
  }
}
