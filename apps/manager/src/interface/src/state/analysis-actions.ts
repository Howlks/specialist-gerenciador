// The analysis of what is outside the catalog (manager/analyze-in-the-window.md): the question, then one call. The result
// lives in the memory of the tab, by target, until it reloads.
import type { SaApi } from '../../../shared/api'
import type { Entry } from '../../../shared/types'
import type { AnalysisState, AnalysisTarget, Store } from './store'

/** Where the result of the address field is kept; an entry uses its key, which always has a source before the name. */
export const ADDRESS = 'address'

/** What says the entry is still the one analyzed. */
export const entryMark = (e: Pick<Entry, 'version' | 'commit'>) => `${e.version ?? ''} ${e.commit ?? ''}`

export function createAnalysisActions(store: Store, api: SaApi) {
  const { get, set } = store
  const keep = (id: string, state: AnalysisState | undefined) =>
    set((s) => {
      const { [id]: _old, ...rest } = s.analyses
      return { analyses: state ? { ...rest, [id]: state } : rest }
    })

  return {
    openAnalyzeAddress: () => set({ drawer: { analyze: true } }),
    askAnalysis: (target: AnalysisTarget) => set({ modal: { type: 'analyze', target } }),
    /** The confirmation: with `network`, what the question listed leaves this computer. */
    async analyze(network: boolean) {
      const m = get().modal
      if (m?.type !== 'analyze') return
      const { target } = m
      const id = 'key' in target ? target.key : ADDRESS
      const e = 'key' in target ? get().scan.entries.find((x) => x.key === target.key) : undefined
      const before = get().analyses[id]
      set({ modal: null })
      keep(id, { busy: true })
      try {
        const result = await api.analyze('key' in target ? { key: target.key } : { url: target.url }, network)
        // Without the window key the call comes back empty: the banner already says how to confirm.
        keep(id, result ? { result, ...(e ? { mark: entryMark(e) } : {}) } : before)
      } catch {
        keep(id, { result: { ok: false, error: 'failed' } })
      }
    },
    /** Stops what runs, from here or from another window; the call that asked for it gets the answer. */
    async stopAnalysis(id: string) {
      const state = get().analyses[id]
      if (!state || state.stopping) return
      if (state.busy) keep(id, { ...state, stopping: true })
      const stopped = await api.stopAnalysis().catch(() => null)
      const now = get().analyses[id]
      if (now?.busy) {
        if (stopped === null) keep(id, { busy: true })
      } else if (now === state && stopped !== null) keep(id, undefined)
    },
  }
}
