// "Regras e sobreposição" (manager/rules-and-overlap.md): the reads and the CLAUDE.md of a project.
import type { SaApi } from '../../../shared/api'
import type { UnifyResult } from '../../../shared/types'
import { emptyFilter } from '@specialist-agent/core/filters'
import { translator } from '../i18n'
import type { RuleTask, Store } from './store'

export function createRulesActions(store: Store, api: SaApi, toast: (text: string) => void) {
  const { get, set } = store
  /** The last read asked for: an older answer that comes later is dropped. */
  let asked = 0

  /** Without an argument, reads again what is on screen. */
  async function loadRules(project: string | null = get().rules?.project ?? null) {
    const mine = ++asked
    try {
      const rules = await api.rules(project)
      if (mine === asked) set({ rules, rulesError: false })
    } catch {
      if (mine === asked) set({ rulesError: true })
    }
  }

  async function loadOverlap() {
    if (get().overlapReading) return
    set({ overlapReading: true })
    try {
      set({ overlap: await api.overlap(), overlapError: false })
    } catch {
      set({ overlapError: true })
    } finally {
      set({ overlapReading: false })
    }
  }

  return {
    loadRules,
    loadOverlap,
    askUnify: (project: string, file: string, text: string) => set({ modal: { type: 'unify', project, file, text } }),
    askRule: (task: RuleTask) => set({ modal: { type: 'rule', task } }),
    /** Discover with only the rules of the catalog. */
    showCatalogRules: () => set((s) => ({ view: 'discover', drawer: null, filters: { ...s.filters, discover: { ...emptyFilter(), f: { kind: ['rule'] }, newProjects: true } } })),
    async confirmUnify() {
      const m = get().modal
      if (m?.type !== 'unify' || m.busy) return
      set({ modal: { ...m, busy: true, error: undefined } })
      const r = await api.unifyRules(m.project).catch((): UnifyResult => ({ ok: false, error: 'write', detail: translator(get().lang).t('err.action') }))
      const now = get().modal
      const open = now?.type === 'unify' && now.project === m.project
      // Without the window key the call comes back empty: the banner already says how to confirm.
      if (!r || !r.ok) {
        if (open) set({ modal: { ...m, busy: false, ...(r ? { error: r } : {}) } })
        return
      }
      if (open) set({ modal: null })
      toast(translator(get().lang).t('rl.um.done', r.file))
      void loadRules()
    },
  }
}
