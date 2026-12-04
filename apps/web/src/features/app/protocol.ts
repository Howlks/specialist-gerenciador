// One click on the site: the specialist-agent:// link opens the manager on the computer (the agent registers the link only
// for the user). The site does not know whether the link exists; if the page does not lose focus right after the click, it
// shows the usual path (the manager's local address) and how to install.
import { encodeSetup } from '@specialist-agent/core/codes'
import { type LinkAction, buildLink } from '@specialist-agent/core/link'

/** Link targets: the whole pack becomes combo:<id>; a large list becomes an SA- code (the link stays short). */
export function linkTargets(ids: readonly string[], combo?: string): string[] {
  if (combo) return [`combo:${combo}`]
  return ids.length > 30 ? [encodeSetup(ids)] : [...ids]
}

/**
 * The link of a button. It carries the 3.2.0 action name (`legacy`): an installed 3.2.0 agent rejects the English one without
 * showing anything, and the page still counts the click as opened, so "Não abriu?" would never show. Every newer agent reads
 * both. The switch to the English names is an owner step of docs/specs/planned/english-names.md (P2).
 */
export const oneClickLink = (action: LinkAction, ids: readonly string[], combo?: string) => buildLink(action, linkTargets(ids, combo), { legacy: true })

/** Opens the link. Resolves true when the page loses focus (the system asked or opened the manager). */
export function openThroughProtocol(link: string, { espera = 1500, w = window }: { espera?: number; w?: Window } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    let end = false
    const onLeave = () => finish(true)
    const onView = () => {
      if (w.document.visibilityState === 'hidden') finish(true)
    }
    const timeout = setTimeout(() => finish(false), espera)
    function finish(ok: boolean) {
      if (end) return
      end = true
      clearTimeout(timeout)
      w.removeEventListener('blur', onLeave)
      w.document.removeEventListener('visibilitychange', onView)
      resolve(ok)
    }
    w.addEventListener('blur', onLeave)
    w.document.addEventListener('visibilitychange', onView)
    try {
      w.location.href = link
    } catch {
      finish(false)
    }
  })
}
