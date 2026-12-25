// The library protects what comes back only for a caller that says what it judged (core/team-policy.md R23). This is the
// library with that made mandatory, for the tests of each caller: a real return, profile or restore without `approved`, or a
// removal of a connector without its place, fails.
import type * as Library from 'specialist-context'

export async function onlyJudged(original: () => Promise<unknown>) {
  const real = (await original()) as typeof Library
  const need = (method: string, options: { simulate?: boolean; approved?: readonly string[] } | undefined) => {
    if (!options?.simulate && !options?.approved) throw new Error(`${method} without what was judged`)
  }
  return {
    ...real,
    createController: (...args: Parameters<typeof real.createController>) => {
      const ctl = real.createController(...args)
      return {
        ...ctl,
        unstore: (...a: Parameters<typeof ctl.unstore>) => (need('unstore', a[1]), ctl.unstore(...a)),
        applyProfile: (...a: Parameters<typeof ctl.applyProfile>) => (need('applyProfile', a[2]), ctl.applyProfile(...a)),
        restore: (...a: Parameters<typeof ctl.restore>) => (need('restore', a[1]), ctl.restore(...a)),
        removeConnector: (...a: Parameters<typeof ctl.removeConnector>) => {
          if (!a[2]?.lever && !a[2]?.file) throw new Error('removeConnector without the place')
          return ctl.removeConnector(...a)
        },
      }
    },
  }
}
