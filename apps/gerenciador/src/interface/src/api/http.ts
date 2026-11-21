// A janela fala com o agente local pelo próprio endereço (127.0.0.1): cada chamada é um POST e os eventos chegam por SSE.
// A sessão vai sozinha no cookie (HttpOnly): o JavaScript da janela nunca vê o código secreto.
// Mudar o que está instalado pede também a chave da janela, que chega uma vez no # da URL de entrada. Ela fica na
// memória e no armazenamento deste endereço (outras portas e outros sites não leem), nunca num cookie.
import { CALLS, EVENTS, type SaApi, type SaEvent, type SaEvents } from '../../../shared/api'
import type { OpenTarget } from '../../../shared/types'

export type CodigoErro = 'sem-agente' | 'sem-sessao' | 'erro'

const CHAVE = 'sa-janela'
/** A janela não tem a chave: a mudança virou pedido pendente e a janela mostra como confirmar. */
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

/** Troca o código que veio no # da URL de entrada pela chave da janela (e tira o código da URL). */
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
      // sem armazenamento: a chave vale enquanto a página estiver aberta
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

/** Quanto esperar para reabrir os eventos quando o navegador desistiu deles. */
export const ESPERA_RECONEXAO = 3000

/** A conexão com o agente caiu (true) ou voltou (false): a janela mostra um aviso. */
export const EVENTO_CONEXAO = 'sa:conexao'

/** Copia pelo navegador; sem permissão, usa o jeito antigo (seleção + copiar). */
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
    // Sem a chave da janela, a mudança não roda: a janela avisa e oferece abrir uma janela que pode confirmar.
    if (r.status === 403 && j?.erro === 'confirmar') {
      window.dispatchEvent(new CustomEvent(EVENTO_SEM_CHAVE, { detail: { guardado: j.guardado === true } }))
      return null
    }
    if (!r.ok || !j?.ok) throw new ErroAgente('erro', j?.erro)
    return j.valor
  }

  /**
   * O navegador desistiu do fluxo. Se a sessão não vale mais (o código secreto mudou com a janela aberta), reabrir não
   * adianta: recarrega, e a janela mostra "Entre pelo atalho". Se vale, ou o agente não responde, tenta de novo depois.
   */
  async function tentarDeNovo() {
    await new Promise((r) => setTimeout(r, ESPERA_RECONEXAO))
    try {
      const r = await fetch(`${base}/api/sessao`, { credentials: 'same-origin' })
      if (r.status === 401) return location.reload()
    } catch {
      // sem agente: segue tentando
    }
    conectar()
  }

  function conectar() {
    if (fonte) return
    fonte = new EventSource(`${base}/api/eventos`)
    // Voltou depois de cair (o agente reiniciou ou atualizou): recarrega para pegar tudo de novo.
    fonte.addEventListener('pronto', () => {
      if (caiu) location.reload()
    })
    fonte.addEventListener('error', () => {
      // 401 (o código secreto mudou com a janela aberta) ou outra resposta que não é o fluxo: o navegador desiste de
      // vez (CLOSED). Tenta de novo sozinho, senão o "pronto" nunca chega e o aviso de queda fica para sempre.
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
  // Copiar e abrir links são da própria janela (o navegador cuida); pastas o agente abre no sistema.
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
