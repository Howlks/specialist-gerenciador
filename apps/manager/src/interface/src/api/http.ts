// The window talks to the local agent through its own address (127.0.0.1): each call is a POST and events arrive via SSE.
// The session goes on its own in the cookie (HttpOnly): the window JavaScript never sees the secret code.
// Changing what is installed also requires the window key, which arrives once in the # of the entry URL. It stays in
// memory and in the storage of this address (other ports and other sites cannot read it), never in a cookie.
import { CALLS, EVENTS, type SaApi, type SaEvent, type SaEvents } from '../../../shared/api'
import type { OpenTarget } from '../../../shared/types'

export type CodigoErro = 'sem-agente' | 'sem-sessao' | 'erro'

const CHAVE = 'sa-janela'
/** The window does not have the key: the change became a pending request and the window shows how to confirm. */
export const EVENTO_SEM_CHAVE = 'sa:sem-chave'

let chaveDaJanela: string | null = null
const lerChave = (): string | null => {
  if (chaveDaJanela) return chaveDaJanela
  try {
    chaveDaJanela = localStorage.getItem(CHAVE)
  } catch {
    chaveDaJanela = null
  }
  return chaveDaJanela
}

/** Exchanges the code that came in the # of the entry URL for the window key (and removes the code from the URL). */
export async function reivindicarJanela(base = ''): Promise<boolean> {
  const m = /(?:^#|&)sa-janela=([\w-]{16,100})/.exec(location.hash)
  if (!m) return !!lerChave()
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const r = await fetch(`${base}/api/janela`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ codigo: m[1] }), credentials: 'same-origin' })
    const j = (await r.json().catch(() => null)) as { janela?: string } | null
    if (!r.ok || !j?.janela) return !!lerChave()
    chaveDaJanela = j.janela
    try {
      localStorage.setItem(CHAVE, j.janela)
    } catch {
      // no storage: the key is valid while the page stays open
    }
    return true
  } catch {
    return !!lerChave()
  }
}

export class ErroAgente extends Error {
  readonly codigo: CodigoErro
  constructor(codigo: CodigoErro, mensagem?: string) {
    super(mensagem || codigo)
    this.codigo = codigo
    this.name = 'ErroAgente'
  }
}

/** How long to wait before reopening the events when the browser gave up on them. */
export const ESPERA_RECONEXAO = 3000

/** The connection to the agent dropped (true) or came back (false): the window shows a warning. */
export const EVENTO_CONEXAO = 'sa:conexao'

/** Copies through the browser; without permission, uses the old way (selection + copy). */
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const area = document.createElement('textarea')
    area.value = texto
    area.setAttribute('readonly', '')
    area.style.position = 'absolute'
    area.style.left = '-9999px'
    document.body.appendChild(area)
    area.select()
    let ok = false
    try {
      ok = document.execCommand('copy')
    } catch {
      ok = false
    }
    area.remove()
    return ok
  }
}

export function criarApiHttp(base = ''): SaApi {
  const ouvintes = new Map<SaEvent, Set<(dados: unknown) => void>>()
  let fonte: EventSource | null = null
  let caiu = false

  async function chamar(nome: string, args: unknown[]) {
    let r: Response
    try {
      const chave = lerChave()
      const headers: Record<string, string> = { 'content-type': 'application/json' }
      if (chave) headers['x-sa-janela'] = chave
      r = await fetch(`${base}/api/chamar/${nome}`, { method: 'POST', headers, body: JSON.stringify(args), credentials: 'same-origin' })
    } catch {
      throw new ErroAgente('sem-agente')
    }
    if (r.status === 401) throw new ErroAgente('sem-sessao')
    const j = (await r.json().catch(() => null)) as { ok?: boolean; valor?: unknown; erro?: string; guardado?: boolean } | null
    // Without the window key, the change does not run: the window warns and offers to open a window that can confirm.
    if (r.status === 403 && j?.erro === 'confirmar') {
      window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: j.guardado === true } }))
      return null
    }
    if (!r.ok || !j?.ok) throw new ErroAgente('erro', j?.erro)
    return j.valor
  }

  /**
   * The browser gave up on the stream. If the session is no longer valid (the secret code changed with the window open), reopening
   * does not help: reloads, and the window shows "Entre pelo atalho". If it is valid, or the agent does not respond, tries again later.
   */
  async function tentarDeNovo() {
    await new Promise((r) => setTimeout(r, ESPERA_RECONEXAO))
    try {
      const r = await fetch(`${base}/api/sessao`, { credentials: 'same-origin' })
      if (r.status === 401) return location.reload()
    } catch {
      // no agent: keeps trying
    }
    conectar()
  }

  function conectar() {
    if (fonte) return
    fonte = new EventSource(`${base}/api/eventos`)
    // Came back after dropping (the agent restarted or updated): reloads to fetch everything again.
    fonte.addEventListener('pronto', () => {
      if (caiu) location.reload()
    })
    fonte.addEventListener('error', () => {
      // 401 (the secret code changed with the window open) or another response that is not the stream: the browser gives up
      // for good (CLOSED). Tries again on its own, otherwise the "pronto" never arrives and the drop warning stays forever.
      if (fonte?.readyState === 2) {
        fonte.close()
        fonte = null
        void tentarDeNovo()
      }
      if (caiu) return
      caiu = true
      window.dispatchEvent(new CustomEvent(EVENTO_CONEXAO, { detail: true }))
    })
    for (const ev of EVENTS) {
      fonte.addEventListener(ev, (e) => {
        let dados: unknown
        try {
          dados = JSON.parse((e as MessageEvent).data)
        } catch {
          return
        }
        ouvintes.get(ev)?.forEach((fn) => fn(dados))
      })
    }
  }

  const chamadas = Object.fromEntries(CALLS.map((nome) => [nome, (...args: unknown[]) => chamar(nome, args)])) as Record<string, (...a: unknown[]) => Promise<unknown>>
  // Copying and opening links belong to the window itself (the browser handles them); folders the agent opens in the system.
  chamadas.copy = (texto) => copiarTexto(String(texto ?? ''))
  chamadas.open = async (alvo) => {
    const t = alvo as OpenTarget
    if ('url' in t) {
      window.open(t.url, '_blank', 'noopener,noreferrer')
      return true
    }
    return chamar('open', [t])
  }

  return {
    ...chamadas,
    async pedirJanela() {
      await fetch(`${base}/api/nova-janela`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}', credentials: 'same-origin' }).catch(() => undefined)
    },
    on<E extends SaEvent>(ev: E, fn: (dados: SaEvents[E]) => void) {
      conectar()
      const lista = ouvintes.get(ev) || new Set()
      lista.add(fn as (d: unknown) => void)
      ouvintes.set(ev, lista)
      return () => {
        lista.delete(fn as (d: unknown) => void)
      }
    },
  } as unknown as SaApi
}
