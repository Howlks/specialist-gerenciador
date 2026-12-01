// One click on the site: the specialist-agent:// link opens the manager on the computer (the agent registers the link only
// for the user). The site does not know whether the link exists; if the page does not lose focus right after the click, it
// shows the usual path (the manager's local address) and how to install.
import { encodeSetup } from '@specialist-agent/core/codes'
import { type LinkAction, buildLink } from '@specialist-agent/core/link'

export type { LinkAction as AcaoLink }

/** Link targets: the whole pack becomes combo:<id>; a large list becomes an SA- code (the link stays short). */
export function alvosDoLink(ids: readonly string[], combo?: string): string[] {
  if (combo) return [`combo:${combo}`]
  return ids.length > 30 ? [encodeSetup(ids)] : [...ids]
}

export const linkUmClique = (acao: LinkAction, ids: readonly string[], combo?: string) => buildLink(acao, alvosDoLink(ids, combo))

/** Opens the link. Resolves true when the page loses focus (the system asked or opened the manager). */
export function abrirPeloProtocolo(link: string, { espera = 1500, w = window }: { espera?: number; w?: Window } = {}): Promise<boolean> {
  return new Promise((resolve) => {
    let fim = false
    const aoSair = () => terminar(true)
    const aoVer = () => {
      if (w.document.visibilityState === 'hidden') terminar(true)
    }
    const relogio = setTimeout(() => terminar(false), espera)
    function terminar(ok: boolean) {
      if (fim) return
      fim = true
      clearTimeout(relogio)
      w.removeEventListener('blur', aoSair)
      w.document.removeEventListener('visibilitychange', aoVer)
      resolve(ok)
    }
    w.addEventListener('blur', aoSair)
    w.document.addEventListener('visibilitychange', aoVer)
    try {
      w.location.href = link
    } catch {
      terminar(false)
    }
  })
}
