// A person who confirms everything the preview shows: what a test means when it returns items or applies a profile directly.
import { type ContextController, judged } from '../src/node/context-controller.ts'

type Options<K extends 'unstore' | 'applyProfile' | 'restore'> = Partial<Omit<Exclude<Parameters<ContextController[K]>[K extends 'applyProfile' ? 2 : 1], undefined>, 'simulate' | 'approved'>> & { simulate?: boolean }

export function asShown(ctl: ContextController) {
  return {
    unstore: (targets: readonly string[], o: Options<'unstore'> = {}) => {
      const shown = ctl.unstore(targets, { ...o, simulate: true })
      return o.simulate ? shown : ctl.unstore(targets, { ...o, simulate: false, ...judged(shown) })
    },
    applyProfile: (name: Parameters<ContextController['applyProfile']>[0], ai: Parameters<ContextController['applyProfile']>[1], o: Options<'applyProfile'> = {}) => {
      const shown = ctl.applyProfile(name, ai, { simulate: true })
      return o.simulate ? shown : ctl.applyProfile(name, ai, judged(shown))
    },
    restore: (ai: Parameters<ContextController['restore']>[0], o: Options<'restore'> = {}) => {
      const shown = ctl.restore(ai, { simulate: true })
      return o.simulate || !shown ? shown : ctl.restore(ai, judged(shown))
    },
  }
}
