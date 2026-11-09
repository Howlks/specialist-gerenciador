// Um clique no site: o link specialist-agent:// abre o gerenciador no computador (o agente registra o link só
// para o usuário). O site não sabe se o link existe; se a página não perder o foco logo depois do clique, ele
// mostra o caminho de sempre (o endereço local do gerenciador) e como instalar.
import { encodeSetup } from '@specialist-agent/core/codes'
import { type AcaoLink, montarLink } from '@specialist-agent/core/link'

export type { AcaoLink }

/** Alvos do link: o pack inteiro vira combo:<id>; uma lista grande vira um código SA- (o link fica curto). */
export function alvosDoLink(ids: readonly string[], combo?: string): string[] {
  if (combo) return [`combo:${combo}`]
  return ids.length > 30 ? [encodeSetup(ids)] : [...ids]
}

export const linkUmClique = (acao: AcaoLink, ids: readonly string[], combo?: string) => montarLink(acao, alvosDoLink(ids, combo))

/** Abre o link. Resolve true quando a página perde o foco (o sistema perguntou ou abriu o gerenciador). */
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
